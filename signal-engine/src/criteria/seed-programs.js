// Criterios PROVISORIOS (stub) para desarrollo y tests.
//
// Fuente: índice de la skill "delta-lender-programs" al 24/11/2026 (resumen de lenders.json).
// No es la fuente de verdad: la fuente es lenders.json (proyecto "LENDERS PROGRAMS SKILL",
// doc lender-programs/lenders.json). Cuando esté disponible se carga con lenders-json.js y este
// seed deja de usarse. Solo se cargaron límites que el índice publica; el resto queda null
// ("a confirmar"), y un programa sin leverage publicado nunca pasa de "revisar".

const SRC = "delta-lender-programs skill index (24/11/2026)";
const base = { states: null, excluded_counties: [], excluded_property_types: [], max_ltv: null, max_ltc: null, max_ltarv: null, min_fico: null, min_experience_exits: null, validated: false, source: SRC, as_of: "2026-11-24" };
const prog = (o) => ({ ...base, relationship: "a_confirmar", ...o });

export const SEED_PROGRAMS = [
  // ── Documentados (Dropbox) ──
  prog({ lender: "Arion Fund", program: "Balance Sheet 2026", products: ["bridge", "fix_and_flip", "multifamily", "construction"], loan_min: 1_500_000, loan_max: 10_000_000, max_ltv: 0.8, max_ltc: 0.85, max_ltarv: 0.7, min_fico: 680, states: ["NY", "NJ", "FL", "CT", "PA", "VA", "SC", "NC", "GA", "CO", "TX"], excluded_property_types: ["land", "commercial"], validated: true }),
  prog({ lender: "Hera Lending", program: "RTL (bridge / F&F)", products: ["bridge", "fix_and_flip", "dscr"], loan_min: 125_000, loan_max: 5_000_000, min_fico: 680, excluded_property_types: ["land", "commercial", "mixed_use"], validated: true }),
  prog({ lender: "Hera Lending", program: "GUC", products: ["construction"], loan_min: 150_000, loan_max: 5_000_000, max_ltc: 0.85, max_ltarv: 0.7, min_fico: 680, excluded_property_types: ["land", "commercial", "mixed_use", "multifamily"], validated: true }),
  prog({ lender: "Roc Capital", program: "Fix & Flip (FL Level 2)", relationship: "active", products: ["fix_and_flip", "bridge"], loan_min: 50_000, loan_max: 3_000_000, max_ltarv: 0.65, min_fico: 680, excluded_counties: ["Lee", "Charlotte", "Sarasota", "Collier"], excluded_property_types: ["condo"], validated: true }),
  prog({ lender: "Roc Capital", program: "Ground-Up (FL Level 2)", relationship: "active", products: ["construction"], loan_min: 50_000, loan_max: 3_000_000, max_ltc: 0.8, max_ltarv: 0.65, min_fico: 700, excluded_counties: ["Lee", "Charlotte", "Sarasota", "Collier"], validated: true }),
  prog({ lender: "Alto Capital", program: "RTL V7", relationship: "active", products: ["bridge", "construction", "fix_and_flip"], loan_min: null, loan_max: null, min_fico: 660, validated: true }),
  prog({ lender: "RCN Capital", program: "Correspondent", relationship: "active", products: ["bridge", "construction", "dscr", "fix_and_flip", "multifamily"], loan_min: 70_000, loan_max: 75_000_000, validated: true }),
  prog({ lender: "Bravo Capital", program: "Construction / Lease-up", products: ["construction", "bridge", "multifamily", "preferred_equity"], loan_min: 10_000_000, loan_max: null, max_ltc: 0.8, validated: true }),

  // ── Sitio web público (sin validar con el lender) ──
  prog({ lender: "Churchill Real Estate", program: "RTL", products: ["bridge", "construction", "dscr", "fix_and_flip", "multifamily"], loan_min: null, loan_max: 5_000_000, min_fico: 680 }),
  prog({ lender: "Builders Capital", program: "Web", products: ["bridge", "construction"], loan_min: null, loan_max: 5_000_000 }),
  prog({ lender: "LEND", program: "Web", products: ["bridge", "construction", "dscr", "fix_and_flip"], loan_min: 75_000, loan_max: 5_000_000 }),
  prog({ lender: "Arixa Capital", program: "Web", products: ["bridge", "construction", "multifamily"], loan_min: 250_000, loan_max: 80_000_000 }),
  prog({ lender: "BridgeInvest", program: "Web", products: ["bridge", "construction"], loan_min: 20_000_000, loan_max: 150_000_000 }),
  prog({ lender: "Forman Capital", program: "Web", products: ["bridge", "commercial", "construction"], loan_min: 10_000_000, loan_max: 100_000_000 }),
  prog({ lender: "Trez Capital", program: "Web", products: ["bridge", "commercial", "construction"], loan_min: 10_000_000, loan_max: 100_000_000 }),
  prog({ lender: "Altamar Financial Group", program: "Web", products: ["bridge"], loan_min: 100_000, loan_max: null }),
  prog({ lender: "Layla Capital", program: "Web", products: ["bridge"], loan_min: 1_000_000, loan_max: 15_000_000 }),
  prog({ lender: "Lima One Capital", program: "Web", products: ["bridge", "construction", "dscr", "fix_and_flip", "multifamily"], loan_min: 85_000, loan_max: 10_000_000 }),
  prog({ lender: "Flatiron Realty Capital", program: "Web", products: ["bridge", "construction", "dscr", "fix_and_flip", "land"], loan_min: 1_000_000, loan_max: 20_000_000 }),
  prog({ lender: "Benworth Capital", program: "Web", products: ["bridge", "construction"], loan_min: 50_000, loan_max: 25_000_000, states: ["FL"] }),
  prog({ lender: "Temple View Capital", program: "Web", products: ["bridge", "construction", "dscr", "fix_and_flip"], loan_min: 55_000, loan_max: 7_500_000 }),
  prog({ lender: "Capital Funding", program: "Web", products: ["bridge", "commercial", "construction", "dscr", "fix_and_flip", "multifamily"], loan_min: 200_000, loan_max: 100_000_000 }),
  prog({ lender: "Matchpoint Lending", program: "Web", products: ["bridge", "commercial", "construction", "land", "multifamily"], loan_min: 1_000_000, loan_max: 100_000_000, states: ["FL"] }),
  prog({ lender: "New Wave Loans", program: "Web", products: ["commercial", "construction", "fix_and_flip"], loan_min: 200_000, loan_max: 50_000_000, states: ["FL"] }),
  prog({ lender: "LendingOne", program: "Web", products: ["construction", "dscr", "fix_and_flip"], loan_min: 85_000, loan_max: 40_000_000 }),
  prog({ lender: "AltaLoans", program: "Web", products: ["bridge", "construction", "dscr", "fix_and_flip"], loan_min: null, loan_max: 5_000_000 }),
  prog({ lender: "Center Street Lending", program: "Web", products: ["bridge", "construction", "dscr", "fix_and_flip"], loan_min: 75_000, loan_max: 10_000_000 }),
  prog({ lender: "West Forest Capital", program: "Web", products: ["bridge", "dscr", "fix_and_flip"], loan_min: 100_000, loan_max: 10_000_000 }),
  prog({ lender: "Toorak Capital Partners", program: "Web", products: ["construction", "dscr", "fix_and_flip", "multifamily"], loan_min: null, loan_max: 10_000_000 }),
  prog({ lender: "Eastview Investment Partners", program: "Capital partner", products: ["construction", "dscr", "fix_and_flip"], loan_min: null, loan_max: null, no_credit_box: true }),
];
