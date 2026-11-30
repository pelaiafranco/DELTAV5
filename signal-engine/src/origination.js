// Salida hacia el artifact "Delta Bridge Origination" (claude.ai/artifact/Hiqs7rtVz79eQroy9zyAmX),
// que ya es el CRM/UI de originación (colecciones leads, signals, channels, initiatives, runs, loans).
// Este motor no lo reemplaza: calcula el score explicable y produce los documentos que el
// agente semanal escribe en la colección `signals`. Los campos que el artifact ya muestra
// (address, party, detail, sourceUrl, type, county, recordedDate, score, status) se respetan;
// el desglose va en campos adicionales que el artifact hoy ignora sin romperse.

import { SIGNAL_TYPES } from "./taxonomy.js";

// Tipo del motor → etiqueta de fuente que usa el artifact (lista `sources` del artifact).
export const ORIGINATION_SOURCE = {
  official_records_mortgage: "Official Records: Mortgage",
  lis_pendens: "Lis Pendens",
  building_permit: "Building Permit",
  project_approved: "Site Plan / Rezoning",
  condo_termination_sirs: "Condo Termination / SIRS Assessment",
  cash_deed_to_llc: "Cash Deed to LLC",
  loan_maturity: "Maturing Loan",
  inbound_request: "Inbound",
  broker_referral: "Broker referral",
  broker_seeking_lenders: "Broker referral",
};

export const originationDocId = (leadId) => `se-${leadId.replace(/[^a-z0-9]+/gi, "-").slice(0, 80)}`;

/** Documento para la colección `signals` del artifact. */
export function toOriginationSignal(score, lead) {
  const top = lead.signals.find((s) => s.id === score.factors[0].inputs.signal_id) ?? lead.signals[0];
  return {
    // Campos que el artifact ya usa
    address: lead.location.address ?? "",
    party: score.entity.name ?? score.entity.domain ?? "",
    detail: `${score.tier_label} · intención ${score.intent_status} · criterios ${score.criteria_status} — ${top.evidence.quote}`,
    sourceUrl: top.source.url,
    type: ORIGINATION_SOURCE[top.type] ?? SIGNAL_TYPES[top.type].label,
    county: lead.location.county ?? "",
    recordedDate: (top.source.published_at ?? top.event_date ?? "").slice(0, 10),
    score: Math.round(score.total),
    // Desglose auditable (nuevo)
    tier: score.tier,
    intentStatus: score.intent_status,
    criteriaStatus: score.criteria_status,
    scoreBreakdown: score.factors.map((f) => ({ key: f.key, label: f.label, points: f.points, max: f.max, reason: f.reason })),
    caps: score.caps.map((c) => c.reason),
    flags: score.flags,
    prohibitedUses: score.prohibited_uses,
    missingData: score.missing_data,
    completeness: score.completeness,
    evidence: score.evidence.map((e) => ({ label: e.label, intentStatus: e.intent_status, url: e.url, quote: e.quote, publishedAt: e.published_at })),
    scoringVersion: score.scoring_version,
    configHash: score.config_hash,
    scoredAt: score.scored_at,
  };
}

/**
 * Operaciones de escritura para la colección `signals`.
 * Un doc nuevo se crea con status "Nueva". Uno existente se actualiza SIN tocar status ni
 * leadId (no se pisa una señal ya convertida o descartada por el equipo).
 * @param {Array<{score, lead}>} items
 * @param {Set<string>} existingIds  ids que ya están en la colección
 */
export function originationWrites(items, existingIds = new Set(), { minTotal = 40 } = {}) {
  const ops = [];
  for (const { score, lead } of items) {
    if (score.tier === "excluded" || score.total < minTotal) continue;
    const id = originationDocId(score.lead_id);
    const data = toOriginationSignal(score, lead);
    if (existingIds.has(id)) ops.push({ action: "update", collection: "signals", doc_id: id, data });
    else ops.push({ action: "set", collection: "signals", doc_id: id, data: { ...data, status: "Nueva", createdAt: score.scored_at } });
  }
  return ops;
}
