// Pipeline completo: proveedores → validación → leads → score → informe.

import { collectSignals } from "./providers/index.js";
import { groupIntoLeads } from "./leads.js";
import { scoreLead } from "./scoring.js";
import { DEFAULT_CONFIG } from "./config.js";

export async function runPipeline({ providers, query = {}, programs, config = DEFAULT_CONFIG, now = Date.now(), budget } = {}) {
  if (!programs?.length) throw new Error("runPipeline necesita programs (lenders.json o SEED_PROGRAMS)");
  const { accepted, rejected, warnings } = await collectSignals(providers, query, { budget, now });
  const leads = groupIntoLeads(accepted);
  const items = leads
    .map((lead) => ({ lead, score: scoreLead(lead, { programs, config, now }) }))
    .sort((a, b) => b.score.total - a.score.total || b.score.completeness - a.score.completeness);
  return { items, rejected, warnings, stats: { signals_accepted: accepted.length, signals_rejected: rejected.length, leads: leads.length } };
}

/** Informe legible (markdown) con el desglose de cada lead. */
export function formatReport({ items, rejected, stats }) {
  const out = [];
  out.push(`# Delta Signal Engine — informe`, "");
  out.push(`Señales aceptadas: ${stats.signals_accepted} · rechazadas: ${stats.signals_rejected} · leads: ${stats.leads}`, "");
  out.push("| # | Entidad | Score | Tier | Intención | Criterios | Completitud |", "|---|---|---|---|---|---|---|");
  items.forEach(({ score: s }, i) => out.push(`| ${i + 1} | ${s.entity.name ?? s.lead_id} | ${s.total} | ${s.tier_label} | ${s.intent_status} | ${s.criteria_status} | ${Math.round(s.completeness * 100)}% |`));
  for (const { score: s } of items) {
    out.push("", `## ${s.entity.name ?? s.lead_id} — ${s.total}/100 (${s.tier_label})`);
    for (const f of s.factors) out.push(`- **${f.label}** ${f.points}/${f.max}: ${f.reason}`);
    for (const c of s.caps) out.push(`- **Tope** ${c.cap}: ${c.reason}`);
    for (const g of s.gates) out.push(`- **Excluido**: ${g.reason}`);
    for (const fl of s.flags) out.push(`- **Alerta**: ${fl}`);
    if (s.missing_data.length) out.push(`- Datos faltantes: ${s.missing_data.join(", ")}`);
    out.push("- Evidencia:");
    for (const e of s.evidence) out.push(`  - ${e.label} (${e.intent_status}) — "${e.quote}" — ${e.url}`);
  }
  if (rejected.length) {
    out.push("", "## Señales rechazadas");
    for (const r of rejected) out.push(`- ${r.provider}: ${r.reason}${r.errors ? " — " + r.errors.join("; ") : ""}`);
  }
  return out.join("\n");
}
