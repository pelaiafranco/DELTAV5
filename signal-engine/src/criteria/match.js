// Match de un deal contra programas de lenders, con la misma lógica de estados que usa
// Delta en la skill de lender programs:
//   califica     → cumple todos los límites publicados
//   revisar      → cae en zona caso a caso, falta un dato clave o el programa no publica leverage
//   no_califica  → rompe un límite duro (se indica cuál)
//   sin_datos    → no hay credit box para ese lender
//
// Esquema interno de programa (lo producen los adaptadores de criteria/):
// { lender, program, products[], relationship: "active"|"none"|"a_confirmar",
//   loan_min, loan_max, max_ltv, max_ltc, max_ltarv, min_fico, min_experience_exits,
//   states: string[]|null, excluded_counties: string[], excluded_property_types: string[],
//   validated: boolean, source: string, as_of: string }

// Producto pedido → productos de programa que lo cubren.
export const PRODUCT_ALIASES = {
  hard_money: ["bridge", "fix_and_flip"],
  bridge: ["bridge"],
  construction: ["construction"],
  fix_and_flip: ["fix_and_flip"],
  acquisition: ["bridge", "fix_and_flip", "commercial", "multifamily"],
  refinance: ["bridge", "dscr", "commercial", "multifamily"],
  commercial: ["commercial"],
  land: ["land"],
  multifamily: ["multifamily", "bridge"],
  dscr: ["dscr"],
  preferred_equity: ["preferred_equity"],
};

const LIMIT_CHECKS = [
  // [param del deal, límite del programa, comparación, etiqueta]
  ["loan_amount", "loan_min", "gte", "Loan amount ≥ mínimo"],
  ["loan_amount", "loan_max", "lte", "Loan amount ≤ máximo"],
  ["ltv", "max_ltv", "lte", "LTV / LTAIV"],
  ["ltc", "max_ltc", "lte", "LTC"],
  ["ltarv", "max_ltarv", "lte", "LTARV"],
  ["fico", "min_fico", "gte", "FICO"],
  ["experience_exits", "min_experience_exits", "gte", "Experiencia (salidas últimos 3 años)"],
];

// Parámetros sin los cuales un "califica" no es posible (el match queda preliminar).
const KEY_PARAMS = ["loan_amount", "fico"];

/**
 * @param {object} program
 * @param {object} deal       campos de signal.deal (nulls permitidos)
 * @param {string[]} products productos candidatos (deal.product o los que sugiere el tipo de señal)
 * @param {object} location   { state, county }
 */
export function evaluateProgram(program, deal = {}, products = [], location = {}) {
  const checks = [];
  let hardFail = null;
  let unknown = false;

  // Producto
  const wanted = deal.product ? [deal.product] : products;
  const covered = wanted.filter((p) => (PRODUCT_ALIASES[p] || [p]).some((x) => program.products.includes(x)));
  if (!wanted.length) {
    checks.push({ param: "Producto", limit: program.products.join(", "), value: null, result: "unknown" });
    unknown = true;
  } else if (!covered.length) {
    checks.push({ param: "Producto", limit: program.products.join(", "), value: wanted.join(", "), result: "exceeds" });
    hardFail ??= `producto ${wanted.join("/")} no ofrecido`;
  } else {
    checks.push({ param: "Producto", limit: program.products.join(", "), value: covered.join(", "), result: deal.product ? "within" : "inferred" });
    if (!deal.product) unknown = true;
  }

  // Geografía del programa
  if (program.states) {
    if (!location.state) {
      checks.push({ param: "Estado", limit: program.states.join(", "), value: null, result: "unknown" });
      unknown = true;
    } else if (!program.states.includes(location.state)) {
      checks.push({ param: "Estado", limit: program.states.join(", "), value: location.state, result: "exceeds" });
      hardFail ??= `no opera en ${location.state}`;
    } else checks.push({ param: "Estado", limit: program.states.join(", "), value: location.state, result: "within" });
  }
  if (program.excluded_counties?.length && location.county) {
    const hit = program.excluded_counties.some((c) => c.toLowerCase() === location.county.toLowerCase());
    checks.push({ param: "Condado", limit: `excluye ${program.excluded_counties.join(", ")}`, value: location.county, result: hit ? "exceeds" : "within" });
    if (hit) hardFail ??= `excluye el condado ${location.county}`;
  }
  if (program.excluded_property_types?.length && deal.property_type) {
    const hit = program.excluded_property_types.includes(deal.property_type);
    checks.push({ param: "Tipo de propiedad", limit: `excluye ${program.excluded_property_types.join(", ")}`, value: deal.property_type, result: hit ? "exceeds" : "within" });
    if (hit) hardFail ??= `no toma ${deal.property_type}`;
  }

  // Transacción (p. ej. cash-out tiene su propio LTV en la matriz de Delta)
  if (program.transactions && deal.transaction) {
    const ok = program.transactions.includes(deal.transaction);
    checks.push({ param: "Transacción", limit: program.transactions.join(", "), value: deal.transaction, result: ok ? "within" : "exceeds" });
    if (!ok) hardFail ??= `transacción ${deal.transaction} no cubierta por este programa`;
  }
  // Elegibilidad del borrower
  if (program.excludes_owner_occupied && deal.owner_occupied === true) {
    checks.push({ param: "Ocupación", limit: "non-owner-occupied", value: "owner-occupied", result: "exceeds" });
    hardFail ??= "owner-occupied";
  }
  let softIssue = null;
  if (program.requires_entity_borrower) {
    if (deal.borrower_type === "individual") {
      checks.push({ param: "Borrower", limit: "LLC / corp", value: "persona física", result: "case_by_case" });
      softIssue ??= "el borrower tiene que operar con LLC/corp";
    } else if (deal.borrower_type) checks.push({ param: "Borrower", limit: "LLC / corp", value: deal.borrower_type, result: "within" });
  }
  if (program.soft_loan_min != null && deal.loan_amount != null && deal.loan_amount < program.soft_loan_min) {
    checks.push({ param: "Loan amount (alerta de mínimo)", limit: program.soft_loan_min, value: deal.loan_amount, result: "case_by_case" });
    softIssue ??= `loan por debajo del mínimo de referencia ($${program.soft_loan_min.toLocaleString("en-US")})`;
  }

  // Límites numéricos
  let publishedLeverage = false;
  for (const [param, limitKey, cmp, label] of LIMIT_CHECKS) {
    const limit = program[limitKey];
    const value = deal[param];
    if (["max_ltv", "max_ltc", "max_ltarv"].includes(limitKey) && limit != null) publishedLeverage = true;
    if (limit == null) continue;
    if (value == null) {
      checks.push({ param: label, limit, value: null, result: "unknown" });
      if (KEY_PARAMS.includes(param) || limitKey.startsWith("max_")) unknown = true;
      continue;
    }
    const ok = cmp === "lte" ? value <= limit : value >= limit;
    checks.push({ param: label, limit, value, result: ok ? "within" : "exceeds" });
    if (!ok) hardFail ??= `${label}: ${fmt(value, limitKey)} vs límite ${fmt(limit, limitKey)}`;
  }
  for (const k of KEY_PARAMS) if (deal[k] == null) unknown = true;

  let status;
  let reason;
  if (program.no_credit_box) {
    status = "sin_datos";
    reason = "sin credit box publicado";
  } else if (hardFail) {
    status = "no_califica";
    reason = hardFail;
  } else if (softIssue) {
    status = "revisar";
    reason = softIssue;
  } else if (unknown) {
    status = "revisar";
    reason = "faltan datos del deal para confirmar el match";
  } else if (!publishedLeverage) {
    status = "revisar";
    reason = "el programa no publica límites de leverage";
  } else {
    status = "califica";
    reason = "cumple todos los límites publicados";
  }
  return { lender: program.lender, program: program.program, relationship: program.relationship, validated: program.validated, provisional: !!program.provisional, status, reason, checks };
}

const STATUS_RANK = { califica: 3, revisar: 2, sin_datos: 1, no_califica: 0 };
// direct = Delta presta con su propio box; active = lender con relación (Alto, RCN, Roc).
const REL_RANK = { direct: 3, active: 2, a_confirmar: 1, none: 0 };

/** Evalúa todos los programas y devuelve el mejor estado + ranking. */
export function evaluateCriteria(programs, deal, products, location) {
  if (!programs?.length) return { best: "sin_datos", matches: [], nearestMiss: null };
  const matches = programs
    .map((p) => evaluateProgram(p, deal, products, location))
    .sort((a, b) => STATUS_RANK[b.status] - STATUS_RANK[a.status] || REL_RANK[b.relationship] - REL_RANK[a.relationship] || (b.validated ? 1 : 0) - (a.validated ? 1 : 0));
  const best = matches[0].status;
  const nearestMiss = best === "no_califica" ? matches[0] : null;
  return { best, matches, nearestMiss };
}

function fmt(v, limitKey) {
  if (typeof v !== "number") return String(v);
  if (limitKey.startsWith("max_")) return `${Math.round(v * 1000) / 10}%`;
  if (limitKey.startsWith("loan_")) return `$${v.toLocaleString("en-US")}`;
  return String(v);
}
