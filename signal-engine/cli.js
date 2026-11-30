#!/usr/bin/env node
// Uso:
//   node signal-engine/cli.js score <signals.json> [--lenders lenders.json] [--matrix lending-matrix.json] [--now ISO] [--json]
//   node signal-engine/cli.js merge <signals.json> <deal-command-backup.json> [...]   > merged.json
//   node signal-engine/cli.js origination <signals.json> [--existing ids.json] [...] > writes.json
//
// Criterios: box directo de Delta (lending-matrix, por defecto la copia en criteria-data/) +
// programas de lenders (lenders.json con --lenders; si no, el seed provisorio de la skill).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { manualProvider, runPipeline, formatReport, SEED_PROGRAMS, programsFromLendersJson, programsFromLendingMatrix, mergeIntoBackup, originationWrites } from "./src/index.js";

const args = process.argv.slice(2);
const VALUE_FLAGS = new Set(["--lenders", "--matrix", "--now", "--existing"]);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const positional = args.filter((a, i) => !a.startsWith("--") && !VALUE_FLAGS.has(args[i - 1]));
const [cmd, signalsPath, backupPath] = positional;
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

if (!cmd || !signalsPath) {
  console.error("Uso: cli.js score|merge|origination <signals.json> [...] (ver encabezado de cli.js)");
  process.exit(1);
}

const notes = [];
const matrixPath = flag("--matrix") ?? fileURLToPath(new URL("./criteria-data/lending-matrix.2026-11-30-approved.json", import.meta.url));
const matrix = readJson(matrixPath);
let programs = programsFromLendingMatrix(matrix);
notes.push(`Box directo: ${matrixPath.split("/").pop()} (${matrix.status ?? "sin estado"})`);
const lendersPath = flag("--lenders");
if (lendersPath) {
  const r = programsFromLendersJson(readJson(lendersPath));
  programs = programs.concat(r.programs);
  notes.push(`Lenders: lenders.json (${r.programs.length} programas, updated ${r.updated ?? "?"})` + (r.unmapped.length ? ` — ${r.unmapped.length} programa(s) con campos sin mapear, revisar` : ""));
} else {
  programs = programs.concat(SEED_PROGRAMS);
  notes.push("⚠ Lenders: seed PROVISORIO de la skill (no lenders.json)");
}
const criteriaNote = notes.join("\n");

const now = flag("--now") ? Date.parse(flag("--now")) : Date.now();
const signals = readJson(signalsPath);
const result = await runPipeline({ providers: [manualProvider(Array.isArray(signals) ? signals : signals.signals)], programs, now });

if (cmd === "score") {
  if (args.includes("--json")) console.log(JSON.stringify({ criteria: criteriaNote, ...result, items: result.items.map((x) => x.score) }, null, 2));
  else console.log(`${criteriaNote}\n\n${formatReport(result)}`);
} else if (cmd === "merge") {
  if (!backupPath) throw new Error("merge necesita el backup de Deal Command");
  const { backup, added, skipped } = mergeIntoBackup(readJson(backupPath), result.items, { now: new Date(now).toISOString() });
  console.error(`${criteriaNote}\nAgregados: ${added.length} · omitidos: ${skipped.length}`);
  console.log(JSON.stringify(backup, null, 2));
} else if (cmd === "origination") {
  const existing = new Set(flag("--existing") ? readJson(flag("--existing")) : []);
  const ops = originationWrites(result.items, existing);
  console.error(`${criteriaNote}\nEscrituras para signals: ${ops.length}`);
  console.log(JSON.stringify(ops, null, 2));
} else {
  console.error(`Comando desconocido: ${cmd}`);
  process.exit(1);
}
