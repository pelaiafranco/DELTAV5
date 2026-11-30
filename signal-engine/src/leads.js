// Agrupa señales validadas en leads (una entidad = un lead) y consolida los datos del deal
// sin inventar: cada campo consolidado conserva de qué señal salió.

import { SIGNAL_TYPES } from "./taxonomy.js";
import { DEAL_FIELDS } from "./signal.js";

export function entityKey(entity = {}) {
  if (entity.domain) return `d:${entity.domain.toLowerCase().replace(/^www\./, "")}`;
  if (entity.name) return `n:${entity.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(llc|inc|corp|co|ltd|group|the)\b/g, "").trim()}`;
  if (entity.profile_url) return `u:${entity.profile_url.toLowerCase().replace(/\/+$/, "")}`;
  return null;
}

const ts = (s) => Date.parse(s.source?.published_at ?? s.event_date ?? s.source?.retrieved_at ?? 0) || 0;

export function groupIntoLeads(signals) {
  const map = new Map();
  for (const s of signals) {
    const key = entityKey(s.entity);
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(s);
  }
  return [...map.entries()].map(([key, list]) => buildLead(key, list));
}

export function buildLead(key, signals) {
  const sorted = [...signals].sort((a, b) => ts(b) - ts(a)); // más reciente primero

  // Entidad: nombre de la señal más reciente que lo tenga; kind más específico.
  const entity = {};
  for (const s of sorted) for (const [k, v] of Object.entries(s.entity || {})) if (entity[k] == null && v != null && !(k === "kind" && v === "unknown")) entity[k] = v;
  entity.kind ??= "unknown";

  // Deal: cada campo desde la señal más reciente que lo declara, con su procedencia.
  const deal = {};
  const dealSources = {};
  for (const f of DEAL_FIELDS) {
    for (const s of sorted) {
      const v = s.deal?.[f];
      if (v != null) {
        deal[f] = v;
        dealSources[f] = { signal_id: s.id, ...s.provenance?.[`deal.${f}`] };
        break;
      }
    }
  }

  const location = {};
  for (const s of sorted) for (const [k, v] of Object.entries(s.location || {})) if (location[k] == null && v != null) location[k] = v;

  const contact = {};
  const contactSources = {};
  for (const s of sorted) {
    for (const [k, v] of Object.entries(s.contact || {})) {
      if (contact[k] == null && v != null) {
        contact[k] = v;
        if (s.provenance?.[`contact.${k}`]) contactSources[k] = { signal_id: s.id, ...s.provenance[`contact.${k}`] };
      }
    }
  }

  const leadKind = signals.some((s) => SIGNAL_TYPES[s.type].leadKind === "borrower") ? "borrower" : "partner";
  const products = [...new Set(signals.flatMap((s) => SIGNAL_TYPES[s.type].products))];

  return { lead_id: key, entity, lead_kind: leadKind, signals: sorted, deal, deal_sources: dealSources, location, contact, contact_sources: contactSources, implied_products: products };
}
