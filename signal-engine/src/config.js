// Configuración versionada del scoring. Cada score guarda `scoring_version` y `config_hash`,
// así cualquier puntaje histórico se puede reproducir y auditar.
// Cambiar un número acá = nueva versión (subir SCORING_VERSION).

export const SCORING_VERSION = "1.1.0"; // 1.1.0: decisiones de Franco del 30/11/2026 (geografía, mínimo $500K)

export const DEFAULT_CONFIG = Object.freeze({
  // Ponderaciones de Franco (punto de partida, suman 100).
  weights: { intent: 35, criteria: 25, geography: 15, timing: 10, size: 10, contact: 5 },

  tiers: [
    { min: 80, id: "high_priority", label: "High Priority" },
    { min: 60, id: "qualified", label: "Qualified for Further Research" },
    { min: 40, id: "monitoring", label: "Monitoring" },
    { min: 0, id: "low_priority", label: "Low Priority" },
  ],

  intent: {
    // Multiplicador según quién escribió la evidencia de un tipo "direct".
    relation: { self: 1.0, agent: 0.9, third_party: 0.7 },
    // Una señal inferida nunca vale más que este % del factor (≈26 de 35).
    inferredCap: 0.75,
    // Corroboración: +10% por cada fuente independiente adicional (dominio distinto), máx. +20%.
    corroborationStep: 0.1,
    corroborationMax: 0.2,
  },

  criteria: {
    // Puntos sobre 25 según el mejor match contra los programas de lenders.
    califica_active: 1.0, // califica en un lender con relación activa (Alto, RCN, Roc)
    califica: 0.88,
    revisar: 0.56,
    revisar_preliminar: 0.36, // solo se conoce el producto, ningún número del deal
    sin_datos: 0.24,
    no_califica: 0,
  },

  geography: {
    // "florida_only": Delta presta solo en Florida (skill delta-lender-programs).
    // "florida_plus": otros estados donde opera al menos un lender partner DOCUMENTADO (validated) suman secondaryShare.
    // "national":     la ubicación no filtra (solo pesa en el match de criterios).
    mode: "florida_plus", // decisión de Franco 30/11/2026
    primaryStates: ["FL"],
    secondaryShare: 0.53, // ≈8 de 15
    outOfFootprintCap: 59, // en florida_only, fuera de FL no pasa de Monitoring
    unknownLocationCap: 79, // sin ubicación no puede ser High Priority
  },

  timing: {
    // Ventana de vencimientos (meses hasta event_date) → share del factor.
    // Ventana de urgencia del ICP: 0–6 meses (icp.json → urgency_window_months).
    maturityWindows: [
      { fromMonths: 0, toMonths: 6, share: 1.0 },
      { fromMonths: 6, toMonths: 12, share: 0.7 },
      { fromMonths: 12, toMonths: 24, share: 0.4 },
      { fromMonths: -3, toMonths: 0, share: 0.5 }, // vencido hace poco: posible rescue
    ],
    maturityDefaultShare: 0.1,
  },

  size: {
    // Bandas sobre loan amount (USD): mínimo directo $500K (decisión de Franco 30/11/2026), $30M máximo típico.
    // Debajo de $500K el deal solo se coloca vía lender, por eso suma menos.
    bands: [
      { min: 0, max: 75_000, share: 0.1 },
      { min: 75_000, max: 500_000, share: 0.5 },
      { min: 500_000, max: 5_000_000, share: 1.0 },
      { min: 5_000_000, max: 30_000_000, share: 0.8 },
      { min: 30_000_000, max: Infinity, share: 0.3 },
    ],
    unknownShare: 0.3,
    // Estimación SOLO para la banda de tamaño (nunca para criterios): loan ≈ costo × factor.
    estimateFromProjectCost: 0.75,
    estimateFromPurchasePrice: 0.8,
  },

  contact: {
    verified_channel: 1.0, // email o teléfono verificado
    unverified_channel: 0.8,
    named_person_profile: 0.6,
    company_or_profile: 0.4,
    anonymous: 0.2,
    none: 0,
  },

  gates: {
    // Delta hace business-purpose lending: owner-occupied (vivienda propia) es préstamo de consumo.
    excludeOwnerOccupied: true,
  },
});

export function mergeConfig(overrides = {}) {
  const out = structuredClone(DEFAULT_CONFIG);
  for (const [k, v] of Object.entries(overrides)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) ? { ...out[k], ...v } : v;
  }
  const sum = Object.values(out.weights).reduce((a, b) => a + b, 0);
  if (sum !== 100) throw new Error(`Las ponderaciones deben sumar 100 (suman ${sum})`);
  return out;
}

// FNV-1a 32-bit sobre el JSON de la config: identifica la config exacta usada en un score.
export function configHash(config) {
  const s = JSON.stringify(config, (_k, v) => (v === Infinity ? "Infinity" : v));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
