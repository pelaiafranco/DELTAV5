// Delta AI Signal Engine — taxonomía de señales.
//
// Cada tipo de señal define:
//   intentClass: "direct"   → la entidad (o alguien en su nombre) pide financiamiento explícitamente.
//                "inferred" → un hecho verificable sugiere una necesidad de capital, pero nadie la pidió.
//   strength:    fuerza base de la intención (0–1) antes de corroboración.
//   products:    productos de Delta que la señal sugiere (sirve para el match de criterios).
//   timing:      cómo se mide la oportunidad en el tiempo (ver scoring.js → factor timing).
//   leadKind:    "borrower" (operación propia) o "partner" (broker / canal de referidos).
//   patterns:    frases (EN/ES) que el clasificador reconoce. Son explicables: el match queda en el desglose.

export const PRODUCTS = [
  "hard_money",
  "bridge",
  "construction",
  "fix_and_flip",
  "acquisition",
  "refinance",
  "commercial",
  "land",
  "multifamily",
  "dscr",
  "preferred_equity",
];

const P = (...list) => list;

export const SIGNAL_TYPES = {
  // ───────────── Intención directa ─────────────
  seeking_hard_money: {
    label: "Busca hard money lender",
    intentClass: "direct",
    strength: 1.0,
    products: P("hard_money", "bridge"),
    timing: { mode: "age", halfLifeDays: 21 },
    leadKind: "borrower",
    patterns: [/\bhard[\s-]?money\s+(lender|loan|financing)/i, /\bprestamista\s+hard\s+money/i],
  },
  seeking_private_financing: {
    label: "Busca financiamiento privado",
    intentClass: "direct",
    strength: 1.0,
    products: P("hard_money", "bridge"),
    timing: { mode: "age", halfLifeDays: 21 },
    leadKind: "borrower",
    patterns: [/\bprivate\s+(money\s+)?(lender|lending|financing|loan|capital)/i, /\bfinanciamiento\s+privado/i],
  },
  seeking_construction_financing: {
    label: "Busca financiamiento de construcción",
    intentClass: "direct",
    strength: 1.0,
    products: P("construction"),
    timing: { mode: "age", halfLifeDays: 30 },
    leadKind: "borrower",
    patterns: [
      /\bconstruction\s+(loan|lender|financing|funding)/i,
      /\bground[\s-]?up\s+(loan|financing|construction\s+loan)/i,
      /\bfinanciamiento\s+(de|para\s+(la\s+)?)construcci[oó]n/i,
    ],
  },
  seeking_bridge_loan: {
    label: "Busca bridge loan",
    intentClass: "direct",
    strength: 1.0,
    products: P("bridge"),
    timing: { mode: "age", halfLifeDays: 21 },
    leadKind: "borrower",
    patterns: [/\bbridge\s+(loan|lender|financing)/i, /\bpr[eé]stamo\s+puente/i],
  },
  seeking_refinance: {
    label: "Necesita refinanciar",
    intentClass: "direct",
    strength: 0.95,
    products: P("refinance", "bridge"),
    timing: { mode: "age", halfLifeDays: 30 },
    leadKind: "borrower",
    patterns: [/\b(need|needs|looking)\s+(to\s+)?refinanc/i, /\brefi(nance)?\s+(lender|loan|out\s+of)/i, /\bcash[\s-]?out\s+refi/i, /\brefinanciar/i],
  },
  seeking_development_financing: {
    label: "Busca financiamiento de desarrollo",
    intentClass: "direct",
    strength: 1.0,
    products: P("construction", "land"),
    timing: { mode: "age", halfLifeDays: 30 },
    leadKind: "borrower",
    patterns: [/\b(real\s+estate\s+)?development\s+(loan|financing|funding|capital)/i, /\bfinanciamiento\s+(para|de)\s+desarrollo/i],
  },
  seeking_fix_and_flip: {
    label: "Busca lender fix & flip",
    intentClass: "direct",
    strength: 1.0,
    products: P("fix_and_flip"),
    timing: { mode: "age", halfLifeDays: 14 },
    leadKind: "borrower",
    patterns: [/\bfix[\s-]?(and|&|n)[\s-]?flip\s+(lender|loan|financing|funding)/i, /\brehab\s+(loan|lender|financing)/i],
  },
  seeking_acquisition_funding: {
    label: "Busca fondos para adquisición",
    intentClass: "direct",
    strength: 0.95,
    products: P("acquisition", "bridge"),
    timing: { mode: "age", halfLifeDays: 21 },
    leadKind: "borrower",
    patterns: [/\b(funding|financing|loan)\s+(for|to\s+close)\s+(an?\s+|the\s+|my\s+|our\s+)?(acquisition|purchase)/i, /\bacquisition\s+(loan|financing)/i],
  },
  seeking_cre_financing: {
    label: "Busca financiamiento comercial (CRE)",
    intentClass: "direct",
    strength: 0.95,
    products: P("commercial"),
    timing: { mode: "age", halfLifeDays: 30 },
    leadKind: "borrower",
    patterns: [/\bcommercial\s+(real\s+estate\s+)?(loan|lender|financing|mortgage)/i, /\bCRE\s+(loan|lender|financing)/i],
  },
  seeking_land_financing: {
    label: "Busca financiamiento de terreno",
    intentClass: "direct",
    strength: 0.95,
    products: P("land"),
    timing: { mode: "age", halfLifeDays: 30 },
    leadKind: "borrower",
    patterns: [/\bland\s+(acquisition\s+)?(loan|lender|financing)/i, /\bfinanciamiento\s+(de|para)\s+(un\s+)?terreno/i],
  },
  seeking_preferred_equity: {
    label: "Busca preferred equity",
    intentClass: "direct",
    strength: 0.85,
    products: P("preferred_equity"),
    timing: { mode: "age", halfLifeDays: 30 },
    leadKind: "borrower",
    patterns: [/\bpref(erred)?\s+equity/i, /\bmezz(anine)?\s+(debt|loan|financing)/i],
  },
  seeking_lending_partner: {
    label: "Busca lending partner",
    intentClass: "direct",
    strength: 0.85,
    products: P("hard_money", "bridge"),
    timing: { mode: "age", halfLifeDays: 30 },
    leadKind: "borrower",
    patterns: [/\blending\s+partner/i, /\bcapital\s+partner\s+for\s+(a|my|our)\s+(deal|project)/i],
  },

  // ───────────── Intención inferida ─────────────
  acquisition_announced: {
    label: "Nueva adquisición inmobiliaria",
    intentClass: "inferred",
    strength: 0.45,
    products: P("acquisition", "bridge", "refinance"),
    timing: { mode: "age", halfLifeDays: 45 },
    leadKind: "borrower",
    patterns: [/\b(acquired|closed\s+on|purchased|under\s+contract\s+(for|on))\b/i, /\badquiri[oó]\b/i],
  },
  project_announced: {
    label: "Desarrollador anuncia proyecto",
    intentClass: "inferred",
    strength: 0.5,
    products: P("construction", "land"),
    timing: { mode: "age", halfLifeDays: 60 },
    leadKind: "borrower",
    patterns: [/\b(plans?|proposes?|unveils?|announces?)\b.{0,60}\b(development|tower|project|townhomes?|units)\b/i],
  },
  project_approved: {
    label: "Proyecto recientemente aprobado",
    intentClass: "inferred",
    strength: 0.6,
    products: P("construction"),
    timing: { mode: "age", halfLifeDays: 60 },
    leadKind: "borrower",
    patterns: [/\b(approved|approval|site\s+plan|rezoning|variance)\b/i],
  },
  building_permit: {
    label: "Permiso de construcción",
    intentClass: "inferred",
    strength: 0.6,
    products: P("construction", "fix_and_flip"),
    timing: { mode: "age", halfLifeDays: 60 },
    leadKind: "borrower",
    patterns: [/\b(building|construction|demolition)\s+permit/i, /\bpermiso\s+de\s+construcci[oó]n/i],
  },
  land_acquisition: {
    label: "Adquisición de terreno",
    intentClass: "inferred",
    strength: 0.55,
    products: P("land", "construction"),
    timing: { mode: "age", halfLifeDays: 60 },
    leadKind: "borrower",
    patterns: [/\b(land|lot|parcel|acres?)\b.{0,40}\b(acquired|purchased|bought|sold)\b/i, /\b(acquired|purchased|bought)\b.{0,40}\b(land|lot|parcel|acres?)\b/i],
  },
  developer_expansion: {
    label: "Expansión de desarrollador",
    intentClass: "inferred",
    strength: 0.35,
    products: P("construction", "acquisition"),
    timing: { mode: "age", halfLifeDays: 90 },
    leadKind: "borrower",
    patterns: [/\b(expand(s|ing)?|expansion|enters?\s+(the\s+)?\w+\s+market)\b/i],
  },
  new_multifamily_project: {
    label: "Nuevo proyecto multifamily",
    intentClass: "inferred",
    strength: 0.55,
    products: P("multifamily", "construction"),
    timing: { mode: "age", halfLifeDays: 60 },
    leadKind: "borrower",
    patterns: [/\b(multifamily|multi-family|apartment\s+(complex|building|project)|\d+[\s-]unit)\b/i],
  },
  capital_need_disclosed: {
    label: "Proyecto con necesidad de capital",
    intentClass: "inferred",
    strength: 0.7,
    products: P("bridge", "construction", "preferred_equity"),
    timing: { mode: "age", halfLifeDays: 45 },
    leadKind: "borrower",
    patterns: [/\b(capital\s+stack|funding\s+gap|raising\s+capital|seeking\s+investors|capital\s+raise)\b/i],
  },
  loan_maturity: {
    label: "Vencimiento de préstamo",
    intentClass: "inferred",
    strength: 0.65,
    products: P("refinance", "bridge"),
    timing: { mode: "event_window" }, // se mide contra la fecha de vencimiento (event_date)
    leadKind: "borrower",
    patterns: [/\b(loan|mortgage|note)\s+(matur(es|ity|ing)|due)\b/i, /\bvencimiento\s+del\s+pr[eé]stamo/i],
  },
  potential_refinance: {
    label: "Refinanciación potencial",
    intentClass: "inferred",
    strength: 0.45,
    products: P("refinance"),
    timing: { mode: "age", halfLifeDays: 60 },
    leadKind: "borrower",
    patterns: [/\b(rate\s+reset|balloon|lis\s+pendens|notice\s+of\s+default|recapitaliz)/i],
  },
  transaction_announced: {
    label: "Operación inmobiliaria anunciada",
    intentClass: "inferred",
    strength: 0.4,
    products: P("acquisition", "bridge"),
    timing: { mode: "age", halfLifeDays: 45 },
    leadKind: "borrower",
    patterns: [/\b(deal|transaction|sale)\s+(announced|closed|pending)\b/i],
  },
  broker_seeking_lenders: {
    label: "Broker busca nuevos lenders",
    intentClass: "direct", // la necesidad (lenders) es explícita; el préstamo es del cliente del broker
    strength: 0.75,
    products: P("hard_money", "bridge", "construction", "fix_and_flip"),
    timing: { mode: "age", halfLifeDays: 30 },
    leadKind: "partner",
    patterns: [/\b(broker|brokers)\b.{0,60}\b(looking\s+for|seeking|need)\b.{0,30}\blenders?\b/i, /\b(my|our)\s+(client|borrower)\s+(needs|is\s+looking\s+for)\b/i],
  },
  // ── Fuentes que ya usa el artifact "Delta Bridge Origination" (registros públicos de condado) ──
  official_records_mortgage: {
    label: "Hipoteca registrada (Official Records)",
    intentClass: "inferred",
    strength: 0.35,
    products: P("refinance", "bridge"),
    timing: { mode: "age", halfLifeDays: 90 },
    leadKind: "borrower",
    patterns: [/\bmortgage\s+(recorded|deed)\b/i],
  },
  lis_pendens: {
    label: "Lis Pendens",
    intentClass: "inferred",
    strength: 0.6,
    products: P("refinance", "bridge"),
    timing: { mode: "age", halfLifeDays: 45 },
    leadKind: "borrower",
    patterns: [/\blis\s+pendens\b/i],
  },
  cash_deed_to_llc: {
    label: "Compra cash a nombre de LLC",
    intentClass: "inferred",
    strength: 0.5,
    products: P("refinance", "bridge"), // cash-out refi post-compra (seasoning 6 meses en la matriz)
    timing: { mode: "age", halfLifeDays: 90 },
    leadKind: "borrower",
    patterns: [/\b(warranty|special\s+warranty)\s+deed\b.{0,60}\bLLC\b/i],
  },
  condo_termination_sirs: {
    label: "Terminación de condominio / assessment SIRS",
    intentClass: "inferred",
    strength: 0.55,
    products: P("bridge", "construction", "acquisition"),
    timing: { mode: "age", halfLifeDays: 90 },
    leadKind: "borrower",
    patterns: [/\b(condo(minium)?\s+termination|SIRS|structural\s+integrity\s+reserve|special\s+assessment)\b/i],
  },
  inbound_request: {
    label: "Consulta inbound",
    intentClass: "direct",
    strength: 1.0,
    products: P("hard_money", "bridge"),
    timing: { mode: "age", halfLifeDays: 14 },
    leadKind: "borrower",
    patterns: [],
  },
  broker_referral: {
    label: "Referido de broker",
    intentClass: "direct",
    strength: 0.9,
    products: P("hard_money", "bridge", "construction", "fix_and_flip"),
    timing: { mode: "age", halfLifeDays: 21 },
    leadKind: "borrower",
    patterns: [],
  },
  investor_seeking_portfolio_capital: {
    label: "Inversor busca capital para ampliar portfolio",
    intentClass: "direct",
    strength: 0.8,
    products: P("dscr", "bridge", "acquisition"),
    timing: { mode: "age", halfLifeDays: 30 },
    leadKind: "borrower",
    patterns: [/\b(scale|grow|expand)\s+(my|our)\s+(portfolio|rentals?)\b.{0,60}\b(capital|financing|lender|loan)/i, /\bportfolio\s+loan/i],
  },
};

export function getSignalType(id) {
  const t = SIGNAL_TYPES[id];
  if (!t) throw new Error(`Tipo de señal desconocido: ${id}`);
  return t;
}

export function isDirect(typeId) {
  return getSignalType(typeId).intentClass === "direct";
}
