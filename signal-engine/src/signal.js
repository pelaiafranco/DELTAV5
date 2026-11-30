// Esquema y validación de señales.
//
// Regla central: una señal sin fuente verificable o sin evidencia textual NO entra al motor.
// Ningún dato del deal se acepta sin procedencia (provenance). El motor nunca completa
// nombres, montos ni contactos: lo que no está en la fuente queda null y figura como faltante.

import { SIGNAL_TYPES } from "./taxonomy.js";

export const ENTITY_KINDS = [
  "developer",
  "investor",
  "builder",
  "general_contractor",
  "mortgage_broker",
  "commercial_mortgage_broker",
  "private_lending_broker",
  "investment_company",
  "property_owner",
  "sponsor",
  "fund",
  "referral_partner",
  "lender", // se usa para descartar competidores / autopromoción
  "unknown",
];

// Quién escribió la evidencia respecto de la entidad.
//  self        → la propia entidad (post, formulario, email) → intención confirmada si el tipo es directo
//  agent       → alguien en su nombre (broker por un cliente) → confirmada, con leve descuento
//  third_party → prensa, registro público, base de datos → nunca "confirmada" por sí sola
export const AUTHOR_RELATIONS = ["self", "agent", "third_party"];

export const PROVENANCE = ["stated", "derived", "provider", "public_record"];

export const DEAL_FIELDS = [
  "product",
  "transaction", // purchase | rate_term_refi | cash_out_refi
  "loan_amount",
  "project_cost",
  "purchase_price",
  "as_is_value",
  "arv",
  "rehab_budget",
  "ltv",
  "ltc",
  "ltarv",
  "fico",
  "experience_exits",
  "property_type", // sfr | 2_4 | condo | multifamily | mixed_use | land | commercial | ...
  "units",
  "owner_occupied",
  "foreign_national",
  "borrower_type", // llc | corporation | individual
];

const isHttpUrl = (u) => {
  try {
    const x = new URL(u);
    return x.protocol === "http:" || x.protocol === "https:";
  } catch {
    return false;
  }
};

const isIsoDate = (d) => typeof d === "string" && !Number.isNaN(Date.parse(d));

/**
 * Valida una señal normalizada.
 * @returns {{ ok: boolean, errors: string[], warnings: string[] }}
 */
export function validateSignal(s) {
  const errors = [];
  const warnings = [];

  if (!s || typeof s !== "object") return { ok: false, errors: ["La señal no es un objeto"], warnings };
  if (!s.type || !SIGNAL_TYPES[s.type]) errors.push(`type inválido: ${s.type}`);
  if (!AUTHOR_RELATIONS.includes(s.author_relation)) errors.push(`author_relation inválido: ${s.author_relation}`);

  // Fuente verificable
  const src = s.source || {};
  if (!isHttpUrl(src.url)) errors.push("source.url debe ser una URL http(s) verificable");
  if (!src.provider) errors.push("source.provider es obligatorio");
  if (!isIsoDate(src.retrieved_at)) errors.push("source.retrieved_at debe ser una fecha ISO");
  if (src.published_at != null && !isIsoDate(src.published_at)) errors.push("source.published_at no es una fecha ISO");
  if (src.published_at == null && s.event_date == null) warnings.push("Sin published_at ni event_date: el timing no se puede medir");

  // Evidencia textual (cita literal de la fuente)
  const ev = s.evidence || {};
  if (typeof ev.quote !== "string" || ev.quote.trim().length < 15) {
    errors.push("evidence.quote debe ser una cita literal de la fuente (mín. 15 caracteres)");
  } else if (typeof src.raw_text === "string" && !normalizeWs(src.raw_text).includes(normalizeWs(ev.quote))) {
    errors.push("evidence.quote no aparece en source.raw_text: la cita no es literal");
  }

  // Entidad
  const ent = s.entity || {};
  if (!ent.name && !ent.profile_url && !ent.domain) {
    errors.push("entity necesita al menos name, domain o profile_url tomados de la fuente");
  }
  if (ent.kind && !ENTITY_KINDS.includes(ent.kind)) errors.push(`entity.kind inválido: ${ent.kind}`);
  if (ent.profile_url != null && !isHttpUrl(ent.profile_url)) errors.push("entity.profile_url no es una URL válida");

  // Procedencia de cada dato del deal
  const deal = s.deal || {};
  const prov = s.provenance || {};
  for (const [k, v] of Object.entries(deal)) {
    if (!DEAL_FIELDS.includes(k)) {
      warnings.push(`deal.${k} no es un campo reconocido (se ignora en el scoring)`);
      continue;
    }
    if (v == null) continue;
    const p = prov[`deal.${k}`];
    if (!p) errors.push(`deal.${k} no tiene procedencia (provenance["deal.${k}"])`);
    else if (!PROVENANCE.includes(p.kind)) errors.push(`provenance["deal.${k}"].kind inválido: ${p.kind}`);
    else if (p.kind === "derived" && !p.formula) errors.push(`deal.${k} es derivado pero no declara la fórmula`);
  }

  // Contacto: solo lo que publica la fuente o un proveedor de enriquecimiento autorizado
  const c = s.contact || {};
  for (const k of ["email", "phone", "person"]) {
    if (c[k] != null && !prov[`contact.${k}`]) errors.push(`contact.${k} no tiene procedencia (provenance["contact.${k}"])`);
  }

  // Licencia de uso del dato (la define el adaptador del proveedor)
  if (s.license != null) {
    if (!Array.isArray(s.license.prohibited_uses)) errors.push("license.prohibited_uses debe ser un array");
    if (!s.license.basis) errors.push("license.basis es obligatorio cuando hay license");
  }

  // Ubicación
  const loc = s.location || {};
  if (loc.state != null && !/^[A-Z]{2}$/.test(loc.state)) errors.push("location.state debe ser el código USPS de 2 letras");

  return { ok: errors.length === 0, errors, warnings };
}

/**
 * confirmed → tipo directo escrito por la entidad o su agente (pidió capital).
 * reported  → tipo directo, pero lo cuenta un tercero (prensa). NO es confirmada.
 * inferred  → hecho que sugiere necesidad de capital; nadie la pidió.
 */
export function intentStatus(signal) {
  const t = SIGNAL_TYPES[signal.type];
  if (t.intentClass === "direct") return signal.author_relation === "third_party" ? "reported" : "confirmed";
  return "inferred";
}

function normalizeWs(s) {
  return s.replace(/\s+/g, " ").trim().toLowerCase();
}
