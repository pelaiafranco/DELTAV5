// Integración con Deal Command (main.jsx).
//
// Deal Command guarda todo en localStorage y su "Importar" REEMPLAZA todos los datos. Por eso
// no se genera un archivo solo con leads: mergeIntoBackup() toma el backup exportado por el
// usuario, conserva intactos todos sus deals y facturas, y agrega los leads nuevos al final
// en la etapa "Lead / Prospecto". Si un lead ya existe (mismo id), no se toca.

export const LEAD_STAGE = "Lead / Prospecto";

export function dealIdFor(score) {
  return `sig-${score.lead_id.replace(/[^a-z0-9]+/gi, "-").slice(0, 60)}`;
}

/** Convierte un score en un deal con la forma de Deal Command, sin inventar montos ni fees. */
export function toDealCommandDeal(score, lead, now = new Date().toISOString()) {
  const f = Object.fromEntries(score.factors.map((x) => [x.key, x]));
  const lines = [
    `Delta Signal Score ${score.total}/100 · ${score.tier_label} · intención ${score.intent_status} · criterios ${score.criteria_status}`,
    ...score.factors.map((x) => `- ${x.label}: ${x.points}/${x.max} — ${x.reason}`),
    ...(score.caps.length ? [`Topes: ${score.caps.map((c) => c.reason).join("; ")}`] : []),
    ...(score.flags?.length ? [`Alertas: ${score.flags.join("; ")}`] : []),
    ...(score.missing_data.length ? [`Datos faltantes: ${score.missing_data.join(", ")}`] : []),
    "Evidencia:",
    ...score.evidence.map((e) => `- [${e.label}] "${e.quote}" — ${e.url}`),
    `scoring ${score.scoring_version} · config ${score.config_hash} · ${score.scored_at}`,
  ];
  return {
    id: dealIdFor(score),
    name: score.entity.name || score.entity.domain || score.entity.profile_url,
    stage: LEAD_STAGE,
    amount: 0, // fee esperado: no se estima desde una señal
    loanAmount: lead?.deal?.loan_amount ?? 0, // solo si la fuente lo declara
    contact: lead?.contact?.person || score.entity.name || "",
    property: lead?.location?.address || "",
    closingDate: "",
    notes: lines.join("\n"),
    createdAt: now,
    updatedAt: now,
    signalScore: { total: score.total, tier: score.tier, scoring_version: score.scoring_version, config_hash: score.config_hash, factors: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.points])) },
  };
}

/**
 * @param {{invoices:object[], deals:object[]}} backup  JSON exportado por Deal Command
 * @param {Array<{score:object, lead:object}>} items
 * @param {{ minTier?: string[] }} opts  por defecto solo High Priority y Qualified
 */
export function mergeIntoBackup(backup, items, { minTier = ["high_priority", "qualified"], now } = {}) {
  if (!backup || !Array.isArray(backup.invoices) || !Array.isArray(backup.deals)) {
    throw new Error("Backup inválido: debe tener invoices y deals (usá ↓ Exportar en Deal Command)");
  }
  const existing = new Set(backup.deals.map((d) => d.id));
  const added = [];
  const skipped = [];
  for (const { score, lead } of items) {
    if (!minTier.includes(score.tier)) {
      skipped.push({ lead_id: score.lead_id, reason: `tier ${score.tier}` });
      continue;
    }
    const deal = toDealCommandDeal(score, lead, now);
    if (existing.has(deal.id)) {
      skipped.push({ lead_id: score.lead_id, reason: "ya existe en Deal Command" });
      continue;
    }
    added.push(deal);
  }
  return { backup: { ...backup, deals: [...backup.deals, ...added], exportedAt: now ?? new Date().toISOString() }, added, skipped };
}
