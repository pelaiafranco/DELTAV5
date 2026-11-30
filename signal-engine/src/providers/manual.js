// Proveedor "manual": señales ya normalizadas que carga un analista (JSON) o que exporta
// otro sistema. Sirve hoy, antes de que haya un proveedor externo contratado.
// Si la señal trae source.raw_text y no trae type, se clasifica con classifier.js.

import { defineProvider } from "./index.js";
import { classifyText } from "../classifier.js";

export function manualProvider(signals, { name = "manual" } = {}) {
  return defineProvider({
    name,
    kind: "signals",
    async fetchRaw() {
      return signals;
    },
    normalize(raw) {
      const s = structuredClone(raw);
      s.source = { provider: name, ...s.source };
      if (!s.type && s.source.raw_text) {
        const c = classifyText(s.source.raw_text);
        if (c.rejected || !c.candidates.length) return null;
        const top = c.candidates[0];
        s.type = top.type;
        s.evidence = s.evidence || {};
        s.evidence.matched_pattern = top.match;
        if (!s.evidence.quote) s.evidence.quote = sentenceAround(s.source.raw_text, top.match);
      }
      return s;
    },
  });
}

// Devuelve la oración literal que contiene el match (la cita sigue siendo texto de la fuente).
function sentenceAround(text, match) {
  const i = text.indexOf(match);
  if (i < 0) return match;
  const start = Math.max(text.lastIndexOf(".", i) + 1, text.lastIndexOf("\n", i) + 1, 0);
  const endDot = text.indexOf(".", i + match.length);
  const end = endDot < 0 ? text.length : endDot + 1;
  return text.slice(start, end).trim();
}
