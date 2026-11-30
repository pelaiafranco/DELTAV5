// Clasificador por reglas, explicable. No usa IA generativa: cada resultado indica qué frase
// del texto lo disparó. Un LLM puede sumarse después como segundo clasificador, pero su
// salida tiene que pasar por la misma validación (cita literal + fuente).

import { SIGNAL_TYPES } from "./taxonomy.js";

// Lenguaje de búsqueda: sin esto, un tipo "direct" no se considera intención
// ("construction loan rates are rising" no es alguien pidiendo un préstamo).
const SEEKING_CUES = [
  /\b(looking\s+for|seeking|in\s+search\s+of|searching\s+for|need(s|ed|ing)?|want(s|ed)?\s+to\s+(find|get)|anyone\s+(know|recommend)|recommend(ations?)?\s+(for|on)|who\s+(does|offers|lends)|any\s+(good\s+)?lenders?|can\s+anyone|referral\s+for|iso\b)/i,
  /\b(busco|buscamos|necesito|necesitamos|alguien\s+(conoce|recomienda)|recomiendan)\b/i,
];

// Autopromoción de lenders/brokers: no son borrowers. Se descartan.
const LENDER_PROMO = [
  /\b(we|our\s+team)\s+(lend|fund|finance|offer|provide|close)\b.{0,40}\b(loans?|financing|capital)\b/i,
  /\b(rates?\s+(starting|as\s+low)\s+(at|as)|apply\s+(now|today)|get\s+pre[\s-]?approved|close\s+in\s+\d+\s+days)\b/i,
  /\bour\s+(loan\s+)?programs?\b/i,
  /\b(ofrecemos|financiamos|prestamos)\b.{0,40}\b(pr[eé]stamos|financiamiento)\b/i,
];

const NEGATION = /\b(not|no\s+longer|don'?t|do\s+not|never)\s+(looking|seeking|need)/i;

/**
 * @param {string} text  texto literal de la fuente
 * @returns {{ rejected: null | { reason: string, match: string },
 *             candidates: Array<{ type: string, intentClass: string, strength: number, match: string, seekingCue: string|null }> }}
 */
export function classifyText(text) {
  if (typeof text !== "string" || !text.trim()) return { rejected: { reason: "empty_text", match: "" }, candidates: [] };

  for (const re of LENDER_PROMO) {
    const m = text.match(re);
    if (m) return { rejected: { reason: "lender_promotion", match: m[0] }, candidates: [] };
  }
  const neg = text.match(NEGATION);
  if (neg) return { rejected: { reason: "negated_intent", match: neg[0] }, candidates: [] };

  const seeking = findFirst(SEEKING_CUES, text);
  const candidates = [];
  for (const [type, def] of Object.entries(SIGNAL_TYPES)) {
    const m = findFirst(def.patterns, text);
    if (!m) continue;
    if (def.intentClass === "direct" && !seeking) continue; // sin pedido explícito no hay intención directa
    candidates.push({ type, intentClass: def.intentClass, strength: def.strength, match: m, seekingCue: seeking });
  }
  candidates.sort((a, b) => (a.intentClass === b.intentClass ? b.strength - a.strength : a.intentClass === "direct" ? -1 : 1));
  return { rejected: null, candidates };
}

function findFirst(patterns, text) {
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[0];
  }
  return null;
}
