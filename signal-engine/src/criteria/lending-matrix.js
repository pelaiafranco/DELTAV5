// Adaptador de la matriz de Delta (box directo + vía Alto) consolidada por la auditoría:
// /mnt/project-files/delta-audit/lending-matrix.json (artifact CS1itfuSMTxdhoDjPMAxGx).
//
// La primera versión era PROVISORIA (13 discrepancias). Franco las resolvió el 30/11/2026:
// criteria-data/lending-matrix.2026-11-30-approved.json. `provisional` se deriva del `status`.

export function programsFromLendingMatrix(m) {
  if (!m?.direct) throw new Error("lending-matrix.json inválido: falta 'direct'");
  const d = m.direct;
  const states = m.eligibility?.geography_direct ?? ["FL"];
  const common = {
    lender: "Delta Bridge (directo)",
    relationship: "direct",
    states,
    excluded_counties: [],
    excluded_property_types: [],
    loan_min: d.min_loan_usd ?? null, // límite duro aprobado (debajo puede colocarse vía lender)
    soft_loan_min: d.min_loan_usd == null ? d.min_loan_usd_alert ?? null : null, // solo en la matriz provisoria
    loan_max: d.max_loan_usd_typical ?? null,
    max_ltv: null,
    max_ltc: null,
    max_ltarv: null,
    min_fico: null,
    min_experience_exits: null,
    requires_entity_borrower: /LLC|corp/i.test(m.eligibility?.borrower ?? ""),
    excludes_owner_occupied: /non-owner/i.test(m.eligibility?.occupancy ?? ""),
    validated: true,
    provisional: /^\s*PROVISIONAL/i.test(m.status ?? ""),
    source: `lending-matrix.json (${m.as_of})`,
    as_of: m.as_of,
  };
  const out = [
    { ...common, program: "Bridge purchase / R&T refi", products: ["bridge", "hard_money"], transactions: ["purchase", "rate_term_refi"], max_ltv: d.max_ltv?.bridge_purchase_refi ?? null },
    { ...common, program: "Cash-out refi", products: ["bridge", "hard_money"], transactions: ["cash_out_refi"], max_ltv: d.max_ltv?.cash_out ?? null },
    { ...common, program: "Fix & flip", products: ["fix_and_flip"], max_ltarv: d.max_ltv?.fix_flip_arv ?? null },
    { ...common, program: "Land", products: ["land"], max_ltv: d.max_ltv?.land ?? null },
    { ...common, program: "Construction", products: ["construction"], max_ltc: d.construction?.max_ltc ?? null, max_ltarv: d.construction?.max_as_complete ?? null },
  ];
  if (m.via_alto?.construction) {
    out.push({ ...common, lender: "Alto Capital", program: "Construction (vía Alto, matriz Delta)", relationship: "active", loan_min: null, soft_loan_min: null, loan_max: null, products: ["construction"], max_ltc: m.via_alto.construction.max_ltc ?? null, max_ltarv: m.via_alto.construction.max_ltarv ?? null });
  }
  return out;
}
