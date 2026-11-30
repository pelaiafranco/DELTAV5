// Delta AI Signal Engine — API pública.
export { SIGNAL_TYPES, PRODUCTS, getSignalType, isDirect } from "./taxonomy.js";
export { validateSignal, intentStatus, ENTITY_KINDS, DEAL_FIELDS } from "./signal.js";
export { classifyText } from "./classifier.js";
export { defineProvider, collectSignals, createBudget, ProviderNotConfiguredError, BudgetExceededError } from "./providers/index.js";
export { manualProvider } from "./providers/manual.js";
export { monidProvider } from "./providers/monid.js";
export { evaluateProgram, evaluateCriteria } from "./criteria/match.js";
export { SEED_PROGRAMS } from "./criteria/seed-programs.js";
export { programsFromLendersJson } from "./criteria/lenders-json.js";
export { programsFromLendingMatrix } from "./criteria/lending-matrix.js";
export { toOriginationSignal, originationWrites, originationDocId, ORIGINATION_SOURCE } from "./origination.js";
export { groupIntoLeads, buildLead, entityKey } from "./leads.js";
export { scoreLead, rankLeads } from "./scoring.js";
export { DEFAULT_CONFIG, SCORING_VERSION, mergeConfig, configHash } from "./config.js";
export { toDealCommandDeal, mergeIntoBackup } from "./dealcommand.js";
export { calibrationReport } from "./calibration.js";
export { runPipeline, formatReport } from "./pipeline.js";
