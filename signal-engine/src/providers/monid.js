// Adaptador Monid (placeholder).
//
// Estado: NO implementado. La evaluación de Monid (API, autenticación, precios, términos de uso
// de datos) la está haciendo otra línea de trabajo del proyecto. Este archivo fija el contrato
// para que, cuando se confirme la API, solo haya que completar fetchRaw/normalize.
//
// Reglas que el adaptador real tiene que respetar:
//  - Nunca habilitar recargas automáticas; cada llamada descuenta de ctx.budget.
//  - Conservar la URL original del post/perfil en source.url y la cita literal en evidence.quote.
//  - Mapear los campos de Monid a signal.js marcando provenance.kind = "provider".
//  - No guardar datos personales que los términos de Monid no permitan almacenar.

import { defineProvider, ProviderNotConfiguredError } from "./index.js";

// Licencia que el adaptador real tiene que poner en cada señal (diseño en
// /mnt/project-files/signal-providers/provider-adapter.ts). Monid ToS 3.3(e) prohíbe usar
// resultados como factor de elegibilidad de crédito: sirven para originar, no para decidir.
export const MONID_LICENSE = Object.freeze({
  basis: "third_party_scraper",
  prohibited_uses: ["credit_decision"],
  terms_ref: "https://monid.ai/legal/terms §3.3(e)",
});

export function monidProvider(config = {}) {
  return defineProvider({
    name: "monid",
    kind: "signals",
    async fetchRaw(_query, ctx = {}) {
      if (!config.apiKey) throw new ProviderNotConfiguredError("monid", "falta apiKey (pendiente de la evaluación de Monid)");
      if (ctx.budget) ctx.budget.spend("monid", config.creditsPerQuery ?? 1);
      throw new ProviderNotConfiguredError("monid", "la API todavía no está verificada; no se hacen llamadas");
    },
    normalize() {
      return null;
    },
  });
}
