// Capa de proveedores, agnóstica del vendor.
//
// Un proveedor de señales (Monid, Apollo, scraping autorizado, carga manual, registros públicos)
// implementa:
//   name:      string único
//   kind:      "signals"      → produce señales individuales (persona/empresa con necesidad)
//              "market_intel" → tendencias de mercado (p. ej. Whop Trends). NUNCA genera leads.
//   fetchRaw(query, ctx) → Promise<raw[]>   (ctx.budget limita créditos; nunca recargas)
//   normalize(raw, ctx)  → Signal | null    (esquema de signal.js; null = descartado)
//
// collectSignals() corre los proveedores, normaliza, valida y separa aceptadas de rechazadas
// con el motivo. Ninguna señal sin fuente verificable pasa.

import { validateSignal } from "../signal.js";

export class ProviderNotConfiguredError extends Error {
  constructor(provider, detail) {
    super(`Proveedor ${provider} no configurado: ${detail}`);
    this.name = "ProviderNotConfiguredError";
    this.provider = provider;
  }
}

export class BudgetExceededError extends Error {
  constructor(provider, needed, remaining) {
    super(`Proveedor ${provider}: la consulta requiere ${needed} créditos y quedan ${remaining}`);
    this.name = "BudgetExceededError";
  }
}

export function defineProvider(p) {
  for (const k of ["name", "kind", "fetchRaw", "normalize"]) {
    if (!p[k]) throw new Error(`Proveedor inválido: falta ${k}`);
  }
  if (!["signals", "market_intel"].includes(p.kind)) throw new Error(`kind inválido: ${p.kind}`);
  return Object.freeze({ ...p });
}

/** Presupuesto de créditos por corrida. Solo descuenta; no existe operación de recarga. */
export function createBudget(limits = {}) {
  const remaining = { ...limits };
  return {
    remaining: (name) => remaining[name] ?? 0,
    spend(name, n) {
      const left = remaining[name] ?? 0;
      if (n > left) throw new BudgetExceededError(name, n, left);
      remaining[name] = left - n;
    },
  };
}

/**
 * @returns {Promise<{ accepted: object[], rejected: Array<{provider:string, reason:string, errors?:string[], raw?:any}>, warnings: Array<{id:string, warnings:string[]}> }>}
 */
export async function collectSignals(providers, query, ctx = {}) {
  const accepted = [];
  const rejected = [];
  const warnings = [];
  for (const p of providers) {
    if (p.kind !== "signals") {
      rejected.push({ provider: p.name, reason: "market_intel_provider_cannot_emit_signals" });
      continue;
    }
    let raws;
    try {
      raws = await p.fetchRaw(query, ctx);
    } catch (e) {
      rejected.push({ provider: p.name, reason: e.name || "fetch_error", errors: [e.message] });
      continue;
    }
    for (const raw of raws) {
      const s = p.normalize(raw, ctx);
      if (!s) {
        rejected.push({ provider: p.name, reason: "normalize_discarded", raw });
        continue;
      }
      const v = validateSignal(s);
      if (!v.ok) {
        rejected.push({ provider: p.name, reason: "validation_failed", errors: v.errors, raw });
        continue;
      }
      if (v.warnings.length) warnings.push({ id: s.id, warnings: v.warnings });
      accepted.push(s);
    }
  }
  return { accepted, rejected, warnings };
}
