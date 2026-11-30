// Lead Scoring Engine 0–100, explicable y auditable.
//
// score = Σ factores (intención, criterios, geografía, timing, tamaño, contacto)
//         luego gates (exclusiones duras) y topes (caps) con su motivo.
// Cada factor devuelve: points, max, reason (texto en español), inputs (datos usados con su
// señal de origen) y missing (qué dato faltó). Un dato faltante nunca suma como si existiera:
// recibe un valor neutral bajo y figura en missing_data.

import { SIGNAL_TYPES } from "./taxonomy.js";
import { intentStatus } from "./signal.js";
import { evaluateCriteria } from "./criteria/match.js";
import { DEFAULT_CONFIG, SCORING_VERSION, configHash } from "./config.js";

const DAY = 86_400_000;
const round1 = (x) => Math.round(x * 10) / 10;
const hostOf = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
};

// ───────────── Factores ─────────────

export function scoreIntent(lead, cfg) {
  const max = cfg.weights.intent;
  const c = cfg.intent;
  let best = null;
  for (const s of lead.signals) {
    const t = SIGNAL_TYPES[s.type];
    const status = intentStatus(s);
    let share = t.strength * (t.intentClass === "direct" ? c.relation[s.author_relation] : 1);
    if (t.intentClass === "inferred") share = Math.min(share, c.inferredCap);
    if (!best || share > best.share) best = { s, t, status, share };
  }
  const domains = new Set(lead.signals.map((s) => hostOf(s.source.url)).filter(Boolean));
  const extra = Math.max(0, domains.size - 1);
  const bonus = Math.min(extra * c.corroborationStep, c.corroborationMax);
  const cap = best.status === "inferred" ? c.inferredCap : 1;
  const share = Math.min(best.share + bonus, cap);
  const statusTxt = { confirmed: "confirmada", reported: "reportada por un tercero (no confirmada)", inferred: "inferida" }[best.status];
  return {
    key: "intent",
    label: "Intención real de financiamiento",
    points: round1(max * share),
    max,
    intent_status: best.status,
    reason: `${best.t.label}: intención ${statusTxt}` + (extra ? `; corroborada por ${extra} fuente(s) independiente(s) (+${Math.round(bonus * 100)}%)` : "") + (best.status === "inferred" && share >= cap ? `; tope de señal inferida ${Math.round(cap * 100)}%` : ""),
    inputs: { signal_id: best.s.id, type: best.s.type, author_relation: best.s.author_relation, quote: best.s.evidence.quote, url: best.s.source.url, independent_sources: domains.size },
    missing: [],
  };
}

export function scoreCriteria(lead, cfg, programs) {
  const max = cfg.weights.criteria;
  const c = cfg.criteria;
  const ev = evaluateCriteria(programs, lead.deal, lead.implied_products, lead.location);
  const numericKnown = ["loan_amount", "ltv", "ltc", "ltarv", "fico"].some((k) => lead.deal[k] != null);
  const missing = ["product", "loan_amount", "ltv", "ltc", "ltarv", "fico", "experience_exits", "property_type"].filter((k) => lead.deal[k] == null).map((k) => `deal.${k}`);
  let share;
  let reason;
  const top = ev.matches.filter((m) => m.status === ev.best).slice(0, 3);
  if (ev.best === "califica") {
    const direct = top.find((m) => m.relationship === "direct");
    const active = direct || top.find((m) => m.relationship === "active");
    share = active ? c.califica_active : c.califica;
    const m = active || top[0];
    reason =
      `Califica en ${m.lender} (${m.program})` +
      (direct ? ", box directo de Delta" : active ? ", lender con relación activa" : "") +
      (m.validated ? "" : " — programa sin validar con el lender") +
      (m.provisional ? " — matriz provisoria, pendiente de decisiones de Franco" : "");
  } else if (ev.best === "revisar") {
    share = numericKnown ? c.revisar : c.revisar_preliminar;
    reason = `Revisar: ${top.map((m) => `${m.lender}`).join(", ")} — ${top[0].reason}` + (numericKnown ? "" : " (match preliminar: no hay números del deal)");
  } else if (ev.best === "sin_datos") {
    share = c.sin_datos;
    reason = "Sin credit box cargado para evaluar";
  } else {
    share = c.no_califica;
    const nm = ev.nearestMiss;
    reason = nm ? `No califica en ningún programa; el más cercano es ${nm.lender} (${nm.program}): ${nm.reason}` : "No califica en ningún programa";
  }
  return {
    key: "criteria",
    label: "Compatibilidad con lending criteria",
    points: round1(max * share),
    max,
    reason,
    criteria_status: ev.best,
    inputs: { programs_evaluated: programs.length, top_matches: top.map(({ lender, program, status, reason: r, relationship, validated, checks }) => ({ lender, program, status, reason: r, relationship, validated, checks })) },
    missing,
  };
}

export function scoreGeography(lead, cfg, programs) {
  const max = cfg.weights.geography;
  const g = cfg.geography;
  const st = lead.location.state;
  if (!st) return { key: "geography", label: "Ubicación geográfica", points: 0, max, reason: "Ubicación desconocida", inputs: {}, missing: ["location.state"] };
  if (g.mode === "national") return { key: "geography", label: "Ubicación geográfica", points: max, max, reason: `${st}: modo nacional, la ubicación no filtra`, inputs: { state: st }, missing: [] };
  if (g.primaryStates.includes(st)) {
    return { key: "geography", label: "Ubicación geográfica", points: max, max, reason: `${st} es mercado primario de Delta` + (lead.location.county ? ` (condado ${lead.location.county})` : ""), inputs: { ...lead.location }, missing: lead.location.county ? [] : ["location.county"] };
  }
  if (g.mode === "florida_plus") {
    const covered = programs.some((p) => p.validated && p.relationship !== "direct" && (!p.states || p.states.includes(st)));
    const pts = covered ? round1(max * g.secondaryShare) : 0;
    return { key: "geography", label: "Ubicación geográfica", points: pts, max, reason: covered ? `${st}: fuera de Florida, con al menos un lender partner documentado que opera ahí` : `${st}: ningún lender partner documentado opera ahí`, inputs: { state: st }, missing: [] };
  }
  return { key: "geography", label: "Ubicación geográfica", points: 0, max, reason: `${st}: fuera del footprint (Delta presta solo en Florida)`, inputs: { state: st }, missing: [] };
}

export function scoreTiming(lead, cfg, now) {
  const max = cfg.weights.timing;
  let best = null;
  for (const s of lead.signals) {
    const t = SIGNAL_TYPES[s.type];
    let share = null;
    let why = null;
    if (t.timing.mode === "event_window") {
      if (!s.event_date) continue;
      const months = (Date.parse(s.event_date) - now) / (30.44 * DAY);
      const w = cfg.timing.maturityWindows.find((w) => months >= w.fromMonths && months < w.toMonths);
      share = w ? w.share : cfg.timing.maturityDefaultShare;
      why = `${t.label} en ${round1(months)} meses (${s.event_date.slice(0, 10)})`;
    } else {
      const d = s.source.published_at ?? s.event_date;
      if (!d) continue;
      const days = Math.max(0, (now - Date.parse(d)) / DAY);
      share = Math.pow(0.5, days / t.timing.halfLifeDays);
      why = `${t.label} publicada hace ${Math.round(days)} días (vida media ${t.timing.halfLifeDays} días)`;
    }
    if (!best || share > best.share) best = { share, why, s };
  }
  if (!best) return { key: "timing", label: "Antigüedad / timing de la señal", points: 0, max, reason: "Sin fecha de publicación ni de evento", inputs: {}, missing: ["source.published_at"] };
  return { key: "timing", label: "Antigüedad / timing de la señal", points: round1(max * best.share), max, reason: best.why, inputs: { signal_id: best.s.id }, missing: [] };
}

export function scoreSize(lead, cfg) {
  const max = cfg.weights.size;
  const z = cfg.size;
  let amount = lead.deal.loan_amount;
  let estimated = null;
  if (amount == null && lead.deal.project_cost != null) {
    amount = lead.deal.project_cost * z.estimateFromProjectCost;
    estimated = `project_cost × ${z.estimateFromProjectCost}`;
  } else if (amount == null && lead.deal.purchase_price != null) {
    amount = lead.deal.purchase_price * z.estimateFromPurchasePrice;
    estimated = `purchase_price × ${z.estimateFromPurchasePrice}`;
  }
  if (amount == null) return { key: "size", label: "Tamaño potencial de la operación", points: round1(max * z.unknownShare), max, reason: "Monto desconocido (valor neutral bajo)", inputs: {}, missing: ["deal.loan_amount"] };
  const band = z.bands.find((b) => amount >= b.min && amount < b.max);
  const fmt = `$${Math.round(amount).toLocaleString("en-US")}`;
  return {
    key: "size",
    label: "Tamaño potencial de la operación",
    points: round1(max * band.share),
    max,
    reason: `${estimated ? "Loan estimado" : "Loan amount"} ${fmt} → banda $${band.min.toLocaleString("en-US")}–${band.max === Infinity ? "∞" : "$" + band.max.toLocaleString("en-US")}` + (estimated ? ` (estimado: ${estimated}, no usado para criterios)` : ""),
    inputs: { amount, estimated_from: estimated, source: lead.deal_sources.loan_amount ?? lead.deal_sources.project_cost ?? lead.deal_sources.purchase_price },
    missing: estimated ? ["deal.loan_amount"] : [],
  };
}

export function scoreContact(lead, cfg) {
  const max = cfg.weights.contact;
  const c = cfg.contact;
  const k = lead.contact;
  let share;
  let reason;
  if ((k.email && k.email_verified) || (k.phone && k.phone_verified)) [share, reason] = [c.verified_channel, "Canal de contacto verificado"];
  else if (k.email || k.phone) [share, reason] = [c.unverified_channel, "Email o teléfono publicado, sin verificar"];
  else if (k.person && (lead.entity.profile_url || k.profile_url)) [share, reason] = [c.named_person_profile, "Persona identificada con perfil público"];
  else if (lead.entity.name || lead.entity.profile_url || lead.entity.domain) [share, reason] = [c.company_or_profile, "Solo empresa o perfil, sin persona de contacto"];
  else [share, reason] = [c.anonymous, "Autor anónimo"];
  return { key: "contact", label: "Posibilidad de contacto comercial", points: round1(max * share), max, reason, inputs: { channels: Object.keys(k).filter((x) => k[x] && !x.endsWith("_verified")), sources: lead.contact_sources }, missing: k.email || k.phone ? [] : ["contact.email|phone"] };
}

// ───────────── Score total ─────────────

/**
 * @param {object} lead       salida de leads.buildLead / groupIntoLeads
 * @param {object} opts       { programs, config, now }
 */
export function scoreLead(lead, { programs = [], config = DEFAULT_CONFIG, now = Date.now() } = {}) {
  const nowMs = typeof now === "number" ? now : Date.parse(now);
  const factors = [
    scoreIntent(lead, config),
    scoreCriteria(lead, config, programs),
    scoreGeography(lead, config, programs),
    scoreTiming(lead, config, nowMs),
    scoreSize(lead, config),
    scoreContact(lead, config),
  ];
  let total = round1(factors.reduce((a, f) => a + f.points, 0));
  const raw = total;
  const caps = [];
  const gates = [];

  if (config.gates.excludeOwnerOccupied && lead.deal.owner_occupied === true) {
    gates.push({ id: "owner_occupied", reason: "Vivienda ocupada por el dueño: préstamo de consumo, fuera de business-purpose lending" });
  }
  const st = lead.location.state;
  const g = config.geography;
  if (!st && total > g.unknownLocationCap) {
    caps.push({ id: "unknown_location", cap: g.unknownLocationCap, reason: "Sin ubicación verificada no puede ser High Priority" });
    total = g.unknownLocationCap;
  }
  if (st && g.mode === "florida_only" && !g.primaryStates.includes(st) && total > g.outOfFootprintCap) {
    caps.push({ id: "out_of_footprint", cap: g.outOfFootprintCap, reason: `${st} fuera de Florida: máximo Monitoring` });
    total = g.outOfFootprintCap;
  }
  if (gates.length) total = 0;

  const tier = gates.length ? { id: "excluded", label: "Excluded" } : config.tiers.find((t) => total >= t.min);

  // Licencias de uso de la evidencia (p. ej. Monid ToS 3.3(e): no usar para decisión de crédito).
  // Viajan con el lead hasta el CRM; el score es de priorización comercial, no de crédito.
  const prohibitedUses = [...new Set(lead.signals.flatMap((s) => s.license?.prohibited_uses ?? []))];
  const flags = [];
  if (prohibitedUses.includes("credit_decision")) flags.push("NO_CREDIT_DECISION: la evidencia de este lead no puede usarse en underwriting ni aprobación");
  if (lead.deal.borrower_type === "individual") flags.push("Borrower persona física: Delta presta a LLC/corp");
  const missing = [...new Set(factors.flatMap((f) => f.missing))];
  const knownMax = factors.filter((f) => !f.missing.length).reduce((a, f) => a + f.max, 0);

  return {
    lead_id: lead.lead_id,
    entity: lead.entity,
    lead_kind: lead.lead_kind,
    total,
    raw_total: raw,
    tier: tier.id,
    tier_label: tier.label,
    intent_status: factors[0].intent_status,
    criteria_status: factors[1].criteria_status,
    factors,
    caps,
    gates,
    flags,
    prohibited_uses: prohibitedUses,
    missing_data: missing,
    completeness: round1(knownMax / 100),
    evidence: lead.signals.map((s) => ({ signal_id: s.id, type: s.type, label: SIGNAL_TYPES[s.type].label, intent_status: intentStatus(s), url: s.source.url, provider: s.source.provider, published_at: s.source.published_at ?? null, quote: s.evidence.quote })),
    scoring_version: SCORING_VERSION,
    config_hash: configHash(config),
    criteria_source: programs[0]?.source ?? null,
    scored_at: new Date(nowMs).toISOString(),
  };
}

export function rankLeads(leads, opts) {
  return leads.map((l) => scoreLead(l, opts)).sort((a, b) => b.total - a.total || b.completeness - a.completeness);
}
