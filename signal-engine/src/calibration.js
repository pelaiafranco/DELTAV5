// Calibración con resultados comerciales reales.
//
// Lee los deals de Deal Command que nacieron de una señal (tienen signalScore) y mide la
// conversión por tier y por factor. NO cambia pesos solo: produce un informe con sugerencias
// que Franco aprueba, y el cambio se hace en config.js con una nueva SCORING_VERSION.

const ADVANCED = new Set(["En Negociación", "Due Diligence", "Aprobado / Por Cerrar", "Cerrado / Funded"]);
const FUNDED = "Cerrado / Funded";

export function calibrationReport(deals, { minSample = 20 } = {}) {
  const scored = deals.filter((d) => d.signalScore);
  const byTier = {};
  for (const d of scored) {
    const t = (byTier[d.signalScore.tier] ??= { n: 0, advanced: 0, funded: 0 });
    t.n++;
    if (ADVANCED.has(d.stage)) t.advanced++;
    if (d.stage === FUNDED) t.funded++;
  }
  for (const t of Object.values(byTier)) {
    t.advance_rate = t.n ? t.advanced / t.n : null;
    t.funded_rate = t.n ? t.funded / t.n : null;
  }

  // Poder predictivo de cada factor: diferencia de puntaje medio entre deals que avanzaron y los que no.
  const factorLift = {};
  const keys = new Set(scored.flatMap((d) => Object.keys(d.signalScore.factors || {})));
  for (const k of keys) {
    const adv = scored.filter((d) => ADVANCED.has(d.stage)).map((d) => d.signalScore.factors[k] ?? 0);
    const rest = scored.filter((d) => !ADVANCED.has(d.stage)).map((d) => d.signalScore.factors[k] ?? 0);
    const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
    factorLift[k] = { mean_advanced: mean(adv), mean_not_advanced: mean(rest), lift: adv.length && rest.length ? mean(adv) - mean(rest) : null };
  }

  const enough = scored.length >= minSample;
  const notes = [];
  if (!enough) notes.push(`Solo ${scored.length} leads con resultado (mínimo ${minSample}): no hay base para cambiar pesos todavía.`);
  else {
    const hp = byTier.high_priority;
    const q = byTier.qualified;
    if (hp && q && hp.advance_rate != null && q.advance_rate != null && hp.advance_rate <= q.advance_rate) {
      notes.push("High Priority no convierte mejor que Qualified: el corte de 80 o los pesos no discriminan.");
    }
    for (const [k, v] of Object.entries(factorLift)) if (v.lift != null && v.lift <= 0) notes.push(`El factor ${k} no separa deals que avanzan de los que no: candidato a bajar peso.`);
  }
  return { sample: scored.length, enough_data: enough, by_tier: byTier, factor_lift: factorLift, notes };
}
