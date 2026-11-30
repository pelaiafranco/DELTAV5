// Adaptador de lenders.json (la fuente de verdad de los programas de Delta).
//
// IMPORTANTE: el esquema exacto de lenders.json todavía no se verificó en este repo (lo está
// recuperando la auditoría de Deal Command). El mapeo es defensivo: reconoce los nombres de
// campos que describe la skill (programs[].match con LTV/LTAIV, LTC, LTARV, FICO, loan min/max,
// experiencia) y registra en `unmapped` todo lo que no reconoce, para auditar el mapeo antes
// de usarlo en producción. Nada se completa por defecto: lo que falta queda null.

const pick = (obj, keys) => {
  for (const k of keys) if (obj?.[k] != null) return obj[k];
  return null;
};

const pct = (v) => {
  if (v == null) return null;
  const n = typeof v === "string" ? parseFloat(v) : v;
  if (Number.isNaN(n)) return null;
  return n > 1.5 ? n / 100 : n; // acepta 85 o 0.85
};

const money = (v) => {
  if (v == null) return null;
  const n = typeof v === "string" ? parseFloat(v.replace(/[$,\s]/g, "")) : v;
  return Number.isNaN(n) ? null : n;
};

const PRODUCT_MAP = {
  bridge: "bridge",
  construction: "construction",
  "ground-up": "construction",
  "ground up": "construction",
  guc: "construction",
  "fix & flip": "fix_and_flip",
  "fix and flip": "fix_and_flip",
  "fix & flip light": "fix_and_flip",
  "fix & flip heavy": "fix_and_flip",
  "heavy rehab": "fix_and_flip",
  rtl: "fix_and_flip",
  dscr: "dscr",
  multifamily: "multifamily",
  "hud 223(f)": "multifamily",
  commercial: "commercial",
  land: "land",
  mezzanine: "preferred_equity",
  "preferred equity": "preferred_equity",
};

const REL_MAP = (r) => {
  if (!r) return "a_confirmar";
  const s = String(r).toLowerCase();
  if (/(correspondent|table\s*fund|onboard|signed|activ)/.test(s)) return "active";
  if (/(none|ninguna|no\s+relationship)/.test(s)) return "none";
  return "a_confirmar";
};

/**
 * @param {object|object[]} json  contenido de lenders.json
 * @returns {{ programs: object[], unmapped: Array<{lender:string, program:string, keys:string[]}>, updated: string|null }}
 */
export function programsFromLendersJson(json) {
  const lenders = Array.isArray(json) ? json : json?.lenders || [];
  const updated = Array.isArray(json) ? null : json?.updated ?? null;
  const programs = [];
  const unmapped = [];
  const known = new Set(["ltv", "ltaiv", "max_ltv", "ltc", "max_ltc", "ltarv", "arltv", "max_ltarv", "fico", "min_fico", "loan_min", "min_loan", "loan_max", "max_loan", "experience", "min_experience", "states", "excluded_counties", "excluded_property_types"]);

  for (const L of lenders) {
    const lenderName = pick(L, ["name", "lender"]) ?? "(sin nombre)";
    const list = L.programs?.length ? L.programs : [L];
    for (const P of list) {
      const m = P.match || P;
      const productRaw = [].concat(pick(P, ["product", "products", "type"]) ?? L.products ?? []);
      const products = [...new Set(productRaw.map((x) => PRODUCT_MAP[String(x).toLowerCase().trim()]).filter(Boolean))];
      const fl = P.florida || m.florida || {}; // límites específicos de Florida si el lender los publica
      const get = (keys) => pick(fl, keys) ?? pick(m, keys);
      programs.push({
        lender: lenderName,
        program: pick(P, ["program", "name", "version"]) ?? "General",
        products,
        relationship: REL_MAP(pick(L, ["relationship", "relationship_with_delta", "relacion"])),
        loan_min: money(get(["loan_min", "min_loan"])),
        loan_max: money(get(["loan_max", "max_loan"])),
        max_ltv: pct(get(["ltaiv", "ltv", "max_ltv"])),
        max_ltc: pct(get(["ltc", "max_ltc"])),
        max_ltarv: pct(get(["ltarv", "arltv", "max_ltarv"])),
        min_fico: money(get(["fico", "min_fico"])),
        min_experience_exits: money(get(["experience", "min_experience"])),
        states: get(["states"]) ?? null,
        excluded_counties: get(["excluded_counties"]) ?? [],
        excluded_property_types: get(["excluded_property_types"]) ?? [],
        validated: !/web|sin validar/i.test(String(pick(P, ["source_type", "status"]) ?? pick(L, ["source_type"]) ?? "")),
        source: "lenders.json",
        as_of: updated,
      });
      const extra = Object.keys(m).filter((k) => !known.has(k) && typeof m[k] !== "object");
      if (extra.length) unmapped.push({ lender: lenderName, program: P.program ?? P.name ?? "General", keys: extra });
    }
  }
  return { programs, unmapped, updated };
}
