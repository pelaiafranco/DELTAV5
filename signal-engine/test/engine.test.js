import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  classifyText,
  validateSignal,
  intentStatus,
  manualProvider,
  monidProvider,
  defineProvider,
  collectSignals,
  createBudget,
  runPipeline,
  formatReport,
  SEED_PROGRAMS,
  evaluateProgram,
  programsFromLendersJson,
  buildLead,
  scoreLead,
  mergeConfig,
  configHash,
  DEFAULT_CONFIG,
  mergeIntoBackup,
  calibrationReport,
} from "../src/index.js";

const NOW = Date.parse("2026-11-30T00:00:00Z");
const sample = JSON.parse(readFileSync(new URL("../examples/signals.sample.json", import.meta.url), "utf8")).signals;
const clone = (x) => structuredClone(x);

// ───── Clasificador ─────
test("clasifica intención directa solo con lenguaje de búsqueda", () => {
  const r = classifyText("Looking for a hard money lender for a duplex in Tampa");
  assert.equal(r.rejected, null);
  assert.equal(r.candidates[0].type, "seeking_hard_money");
  assert.equal(r.candidates[0].intentClass, "direct");
  const n = classifyText("Construction loan rates are rising across Florida this quarter");
  assert.ok(!n.candidates.some((c) => c.intentClass === "direct"));
});

test("descarta autopromoción de lenders y negaciones", () => {
  assert.equal(classifyText("We fund bridge loans in 7 days, rates starting at 9%").rejected.reason, "lender_promotion");
  assert.equal(classifyText("We are not looking for a bridge loan anymore").rejected.reason, "negated_intent");
});

test("clasifica en español", () => {
  assert.equal(classifyText("Busco préstamo puente para comprar un local").candidates[0].type, "seeking_bridge_loan");
});

// ───── Validación de evidencia ─────
test("rechaza señal sin URL de fuente", () => {
  const v = validateSignal(sample[4]);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some((e) => e.includes("source.url")));
});

test("rechaza datos del deal sin procedencia y citas no literales", () => {
  const s = clone(sample[0]);
  delete s.provenance["deal.loan_amount"];
  assert.ok(validateSignal(s).errors.some((e) => e.includes("deal.loan_amount")));
  const q = clone(sample[0]);
  q.evidence.quote = "We need $5M for a tower in Brickell right now please";
  assert.ok(validateSignal(q).errors.some((e) => e.includes("no aparece")));
  const c = clone(sample[0]);
  delete c.provenance["contact.email"];
  assert.ok(validateSignal(c).errors.some((e) => e.includes("contact.email")));
});

test("estado de intención: confirmada / reportada / inferida", () => {
  assert.equal(intentStatus(sample[0]), "confirmed");
  assert.equal(intentStatus({ ...sample[0], author_relation: "third_party" }), "reported");
  assert.equal(intentStatus(sample[1]), "inferred");
});

// ───── Proveedores ─────
test("un proveedor de market intel no puede emitir leads", async () => {
  const whop = defineProvider({ name: "whop", kind: "market_intel", fetchRaw: async () => [sample[0]], normalize: (x) => x });
  const r = await collectSignals([whop], {});
  assert.equal(r.accepted.length, 0);
  assert.equal(r.rejected[0].reason, "market_intel_provider_cannot_emit_signals");
});

test("Monid sin configurar no hace llamadas y el presupuesto nunca recarga", async () => {
  const r = await collectSignals([monidProvider()], {});
  assert.equal(r.rejected[0].reason, "ProviderNotConfiguredError");
  const b = createBudget({ monid: 1 });
  b.spend("monid", 1);
  assert.throws(() => b.spend("monid", 1), /BudgetExceeded|quedan 0/);
});

test("proveedor manual clasifica texto crudo y cita literal", async () => {
  const raw = {
    id: "raw-1",
    author_relation: "self",
    entity: { name: "Ejemplo Raw" },
    location: { state: "FL" },
    source: { url: "https://forum.example.org/t/1", retrieved_at: "2026-11-29T00:00:00Z", published_at: "2026-11-29T00:00:00Z", raw_text: "Hi all. Anyone recommend a bridge loan lender in Orlando? Closing soon." },
  };
  const r = await collectSignals([manualProvider([raw])], {});
  assert.equal(r.accepted.length, 1);
  assert.equal(r.accepted[0].type, "seeking_bridge_loan");
  assert.ok(raw.source.raw_text.includes(r.accepted[0].evidence.quote));
});

// ───── Criterios ─────
test("match de criterios: califica / no califica con motivo", () => {
  const roc = SEED_PROGRAMS.find((p) => p.lender === "Roc Capital" && p.program.startsWith("Ground"));
  const ok = evaluateProgram(roc, { product: "construction", loan_amount: 1_000_000, ltc: 0.75, ltarv: 0.6, fico: 720 }, [], { state: "FL", county: "Miami-Dade" });
  assert.equal(ok.status, "califica");
  const county = evaluateProgram(roc, { product: "construction", loan_amount: 1_000_000, ltc: 0.75, ltarv: 0.6, fico: 720 }, [], { state: "FL", county: "Lee" });
  assert.equal(county.status, "no_califica");
  assert.match(county.reason, /Lee/);
  const fico = evaluateProgram(roc, { product: "construction", loan_amount: 1_000_000, ltc: 0.75, ltarv: 0.6, fico: 650 }, [], { state: "FL" });
  assert.match(fico.reason, /FICO: 650 vs límite 700/);
});

test("programa sin leverage publicado nunca califica (máximo revisar)", () => {
  const p = SEED_PROGRAMS.find((x) => x.lender === "LEND");
  const r = evaluateProgram(p, { product: "bridge", loan_amount: 500_000, fico: 740 }, [], { state: "FL" });
  assert.equal(r.status, "revisar");
});

test("adaptador lenders.json mapea defensivamente y reporta campos desconocidos", () => {
  const { programs, unmapped } = programsFromLendersJson({
    updated: "2026-11-24",
    lenders: [{ name: "X", relationship: "Correspondent (onboarding)", programs: [{ program: "GU", product: "Ground-Up", match: { ltc: 85, ltarv: "70", fico: 680, loan_min: "$150,000", weird: 1, florida: { ltarv: 65 } } }] }],
  });
  assert.equal(programs[0].products[0], "construction");
  assert.equal(programs[0].max_ltc, 0.85);
  assert.equal(programs[0].max_ltarv, 0.65); // override de Florida
  assert.equal(programs[0].loan_min, 150_000);
  assert.equal(programs[0].relationship, "active");
  assert.deepEqual(unmapped[0].keys, ["weird"]);
});

// ───── Scoring ─────
const leadFrom = (signals) => buildLead("k", signals.map(clone));

test("pesos deben sumar 100", () => {
  assert.throws(() => mergeConfig({ weights: { intent: 40 } }), /sumar 100/);
});

test("lead directo en Florida con match completo es High Priority y el desglose suma el total", () => {
  const s = scoreLead(leadFrom([sample[0], sample[1]]), { programs: SEED_PROGRAMS, now: NOW });
  assert.equal(s.tier, "high_priority");
  assert.equal(s.intent_status, "confirmed");
  const sum = Math.round(s.factors.reduce((a, f) => a + f.points, 0) * 10) / 10;
  assert.equal(sum, s.raw_total);
  for (const f of s.factors) {
    assert.ok(f.points <= f.max && f.points >= 0, f.key);
    assert.ok(f.reason.length > 0);
  }
  assert.ok(s.evidence.every((e) => e.url.startsWith("https://")));
  assert.equal(s.config_hash, configHash(DEFAULT_CONFIG));
});

test("señal inferida tiene tope en el factor intención", () => {
  const s = scoreLead(leadFrom([sample[2]]), { programs: SEED_PROGRAMS, now: NOW });
  const intent = s.factors.find((f) => f.key === "intent");
  assert.equal(s.intent_status, "inferred");
  assert.ok(intent.points <= 35 * 0.75);
});

test("vencimiento a 4 meses (ventana 0–6 del ICP) recibe timing completo", () => {
  const s = scoreLead(leadFrom([sample[2]]), { programs: SEED_PROGRAMS, now: NOW });
  assert.equal(s.factors.find((f) => f.key === "timing").points, 10);
});

test("fuera de Florida: por defecto (florida_plus) suma si opera un lender partner documentado", () => {
  const s = scoreLead(leadFrom([sample[3]]), { programs: SEED_PROGRAMS, now: NOW });
  const g = s.factors.find((f) => f.key === "geography");
  assert.equal(g.points, 8);
  assert.match(g.reason, /lender partner documentado/);
  assert.equal(s.caps.length, 0);
  const onlyWeb = SEED_PROGRAMS.filter((p) => !p.validated);
  assert.equal(scoreLead(leadFrom([sample[3]]), { programs: onlyWeb, now: NOW }).factors.find((f) => f.key === "geography").points, 0);
});

test("fuera de Florida: tope Monitoring en modo florida_only; sin tope en national", () => {
  const s = scoreLead(leadFrom([sample[3]]), { programs: SEED_PROGRAMS, now: NOW, config: mergeConfig({ geography: { mode: "florida_only" } }) });
  assert.equal(s.factors.find((f) => f.key === "geography").points, 0);
  assert.ok(s.total <= 59);
  const n = scoreLead(leadFrom([sample[3]]), { programs: SEED_PROGRAMS, now: NOW, config: mergeConfig({ geography: { mode: "national" } }) });
  assert.equal(n.factors.find((f) => f.key === "geography").points, 15);
});

test("ubicación desconocida no puede ser High Priority", () => {
  const sig = clone(sample[0]);
  delete sig.location;
  const s = scoreLead(leadFrom([sig]), { programs: SEED_PROGRAMS, now: NOW });
  assert.ok(s.total <= 79);
  assert.ok(s.missing_data.includes("location.state"));
});

test("owner-occupied queda excluido", () => {
  const sig = clone(sample[0]);
  sig.deal.owner_occupied = true;
  sig.provenance["deal.owner_occupied"] = { kind: "stated" };
  const s = scoreLead(leadFrom([sig]), { programs: SEED_PROGRAMS, now: NOW });
  assert.equal(s.tier, "excluded");
  assert.equal(s.total, 0);
});

test("corroboración con fuentes independientes sube intención inferida sin pasar el tope", () => {
  const a = scoreLead(leadFrom([sample[1]]), { programs: SEED_PROGRAMS, now: NOW }).factors[0].points;
  const b2 = clone(sample[1]);
  b2.id = "ex-2b";
  b2.source.url = "https://news.example.com/a/1";
  const b = scoreLead(leadFrom([sample[1], b2]), { programs: SEED_PROGRAMS, now: NOW }).factors[0].points;
  assert.ok(b > a);
  assert.ok(b <= 35 * 0.75);
});

test("tamaño estimado se marca como estimado y no entra en criterios", () => {
  const sig = clone(sample[1]);
  sig.deal = { project_cost: 2_000_000 };
  sig.provenance = { "deal.project_cost": { kind: "public_record" } };
  const s = scoreLead(leadFrom([sig]), { programs: SEED_PROGRAMS, now: NOW });
  const size = s.factors.find((f) => f.key === "size");
  assert.match(size.reason, /estimado/);
  assert.ok(s.missing_data.includes("deal.loan_amount"));
});

// ───── Pipeline + Deal Command ─────
test("pipeline end-to-end: rechaza la señal sin fuente, agrupa por entidad y ordena", async () => {
  const r = await runPipeline({ providers: [manualProvider(sample)], programs: SEED_PROGRAMS, now: NOW });
  assert.equal(r.stats.signals_rejected, 1);
  assert.equal(r.stats.leads, 3);
  assert.equal(r.items[0].score.entity.name, "Ejemplo Builders LLC");
  assert.equal(r.items[0].score.evidence.length, 2);
  const md = formatReport(r);
  assert.match(md, /Señales rechazadas/);
});

test("merge con backup de Deal Command conserva todo lo existente y no duplica", async () => {
  const r = await runPipeline({ providers: [manualProvider(sample)], programs: SEED_PROGRAMS, now: NOW });
  const backup = { invoices: [{ id: "inv1", amount: 100 }], deals: [{ id: "d1", name: "Existente", stage: "Due Diligence" }] };
  const m = mergeIntoBackup(backup, r.items, { now: "2026-11-30T00:00:00Z" });
  assert.deepEqual(m.backup.invoices, backup.invoices);
  assert.equal(m.backup.deals[0].id, "d1");
  assert.ok(m.added.length >= 1);
  const nd = m.added[0];
  assert.equal(nd.stage, "Lead / Prospecto");
  assert.equal(nd.amount, 0);
  assert.match(nd.notes, /Delta Signal Score/);
  const again = mergeIntoBackup(m.backup, r.items, { now: "2026-11-30T00:00:00Z" });
  assert.equal(again.added.length, 0);
  assert.throws(() => mergeIntoBackup({ deals: [] }, r.items), /Backup inválido/);
});

test("calibración no sugiere cambios con muestra chica", () => {
  const rep = calibrationReport([{ stage: "Cerrado / Funded", signalScore: { tier: "high_priority", factors: { intent: 30 } } }]);
  assert.equal(rep.enough_data, false);
  assert.equal(rep.by_tier.high_priority.funded, 1);
});

// ───── Matriz de Delta (auditoría) + artifact de originación + licencias ─────
import { programsFromLendingMatrix, originationWrites } from "../src/index.js";
import { MONID_LICENSE } from "../src/providers/monid.js";
const MATRIX = JSON.parse(readFileSync(new URL("../criteria-data/lending-matrix.2026-11-30-approved.json", import.meta.url), "utf8"));
const MATRIX_PROVISIONAL = JSON.parse(readFileSync(new URL("../criteria-data/lending-matrix.2026-11-30.json", import.meta.url), "utf8"));
const MATRIX_PROGRAMS = programsFromLendingMatrix(MATRIX);
const ALL = [...MATRIX_PROGRAMS, ...SEED_PROGRAMS];

test("matriz aprobada por Franco: 75% LTC / 65% as-complete directo, 85/70 vía Alto, mínimo $500K", () => {
  const constr = MATRIX_PROGRAMS.find((p) => p.lender.startsWith("Delta") && p.program === "Construction");
  assert.equal(constr.max_ltc, 0.75);
  assert.equal(constr.max_ltarv, 0.65);
  assert.equal(constr.loan_min, 500_000);
  assert.equal(constr.provisional, false);
  assert.equal(MATRIX_PROGRAMS.find((p) => p.program === "Land").max_ltv, 0.6);
  assert.equal(programsFromLendingMatrix(MATRIX_PROVISIONAL)[0].provisional, true);
  assert.deepEqual(constr.states, ["FL"]);
  const alto = MATRIX_PROGRAMS.find((p) => p.lender === "Alto Capital");
  assert.equal(alto.max_ltc, 0.85);
});

test("box directo gana sobre lenders", () => {
  const sig = clone(sample[0]);
  sig.deal.ltc = 0.7;
  const s = scoreLead(leadFrom([sig]), { programs: ALL, now: NOW });
  const c = s.factors.find((f) => f.key === "criteria");
  assert.equal(c.points, 25);
  assert.match(c.reason, /box directo de Delta/);
  assert.doesNotMatch(c.reason, /provisoria/);
});

test("LTC 78%: fuera del box directo (75%) pero colocable vía Alto (85%)", () => {
  const s = scoreLead(leadFrom([sample[0]]), { programs: MATRIX_PROGRAMS, now: NOW });
  const c = s.factors.find((f) => f.key === "criteria");
  assert.equal(s.criteria_status, "califica");
  assert.match(c.reason, /Alto/);
});

test("cash-out usa su propio LTV; debajo de $500K no entra al box directo pero puede colocarse vía lender", () => {
  const cash = MATRIX_PROGRAMS.find((p) => p.program === "Cash-out refi");
  const base = { product: "bridge", transaction: "cash_out_refi", loan_amount: 500_000, ltv: 0.68, fico: 720 };
  assert.equal(evaluateProgram(cash, base, [], { state: "FL" }).status, "no_califica");
  assert.equal(evaluateProgram(cash, { ...base, ltv: 0.6 }, [], { state: "FL" }).status, "califica");
  const small = evaluateProgram(cash, { ...base, ltv: 0.6, loan_amount: 200_000 }, [], { state: "FL" });
  assert.equal(small.status, "no_califica");
  assert.match(small.reason, /\$200,000 vs límite \$500,000/);
  const placed = scoreLead(leadFrom([{ ...clone(sample[0]), deal: { ...sample[0].deal, loan_amount: 200_000 } }]), { programs: ALL, now: NOW });
  assert.notEqual(placed.criteria_status, "no_califica");
  const legacy = programsFromLendingMatrix(MATRIX_PROVISIONAL).find((p) => p.program === "Cash-out refi");
  assert.equal(evaluateProgram(legacy, { ...base, ltv: 0.6, loan_amount: 200_000 }, [], { state: "FL" }).status, "revisar");
});

test("evidencia de Monid marca NO_CREDIT_DECISION en el score", () => {
  const sig = clone(sample[0]);
  sig.license = { ...MONID_LICENSE };
  assert.equal(validateSignal(sig).ok, true);
  const s = scoreLead(leadFrom([sig]), { programs: ALL, now: NOW });
  assert.deepEqual(s.prohibited_uses, ["credit_decision"]);
  assert.ok(s.flags.some((f) => f.startsWith("NO_CREDIT_DECISION")));
});

test("escrituras para el artifact de originación: crea nuevas y no pisa status de las existentes", async () => {
  const r = await runPipeline({ providers: [manualProvider(sample)], programs: ALL, now: NOW });
  const ops = originationWrites(r.items);
  const first = ops[0];
  assert.equal(first.action, "set");
  assert.equal(first.collection, "signals");
  assert.equal(first.data.status, "Nueva");
  assert.ok(first.data.sourceUrl.startsWith("https://"));
  assert.equal(first.data.scoreBreakdown.length, 6);
  const again = originationWrites(r.items, new Set(ops.map((o) => o.doc_id)));
  assert.ok(again.every((o) => o.action === "update" && !("status" in o.data)));
  const maturity = ops.find((o) => o.data.party === "Ejemplo Holdings Inc");
  assert.equal(maturity.data.type, "Maturing Loan");
});
