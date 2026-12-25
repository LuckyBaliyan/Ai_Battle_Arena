import { resolveModelName } from "@/lib/modelResolver";
import type { BattleRunItem, LlmCatalogItem } from "@/types/analytics.types";
import type { ArenaMode } from "@/types/arena.types";

export type VaultColumnKey = "pinned" | "recent" | "flagged" | "verified";
export type VaultScopeKey = "all" | ArenaMode;

export const VAULT_COLUMN_LIMIT = 5;

export type VaultIntegrityFlag =
  | "Clean"
  | "Edge timeout"
  | "Prompt leak"
  | "Self-play";

export interface VaultBattleItem {
  id: string;
  shortId: string;
  title: string;
  mode: ArenaMode;
  model1: string;
  model2: string;
  winner: string;
  isTie: boolean;
  passRate: number | null; // Strictly 0..1 for coding runs; null otherwise
  judgeScore: number | null; // Strictly 0..10
  latencyMs: number | null;
  createdAt: string;
  integrity: VaultIntegrityFlag;
  isFlagged: boolean;
  column: VaultColumnKey;
  isManuallyFlagged: boolean;
  arenaHref: string;
  labsHref: string;
}

export interface VaultScopeStore {
  pinned: string[];
  flagged: string[]; // Only intentionally user-dragged flagged IDs
  verified: string[];
}

export type VaultPersistedStore = Record<VaultScopeKey, VaultScopeStore>;

interface ExtendedBattleRun extends BattleRunItem {
  codingEval?: BattleRunItem["codingEval"] & {
    suspiciousPass?: boolean;
    promptLeakDetected?: boolean;
    sandbox?: {
      solution_1?: { avgRuntimeMs?: number; timedOutCount?: number };
      solution_2?: { avgRuntimeMs?: number; timedOutCount?: number };
    };
  };
  codingEvaluation?: BattleRunItem["codingEvaluation"] & {
    suspiciousPass?: boolean;
    promptLeakDetected?: boolean;
    edgeTimeout?: boolean;
  };
}

const VAULT_STORAGE_KEY = "ai_battle_arena_vault_scopes_v2";

export const VAULT_COLUMNS: Array<{
  key: VaultColumnKey;
  label: string;
  helpText: string;
}> = [
  {
    key: "pinned",
    label: "Pinned / Favorites",
    helpText:
      "Persisted per mode (max 5). Drag a card onto an existing pinned card to swap slots.",
  },
  {
    key: "recent",
    label: "Recent / Queue",
    helpText:
      "Auto-filled from the API with your 5 most recent battles not placed in another column.",
  },
  {
    key: "flagged",
    label: "Flagged / Audit",
    helpText:
      "Only battles you intentionally drag here persist. Remaining slots (up to 5) auto-fill from API audit flags.",
  },
  {
    key: "verified",
    label: "Verified / Archived",
    helpText:
      "Persisted per mode (max 5). Drag onto a verified card to swap, or move out to restore normal state.",
  },
];

/**
 * Creates an empty per-scope Vault store object.
 */
function createEmptyScopeStore(): VaultScopeStore {
  return { pinned: [], flagged: [], verified: [] };
}

/**
 * Creates a default empty persisted store across All and individual battle modes.
 */
function createEmptyPersistedStore(): VaultPersistedStore {
  return {
    all: createEmptyScopeStore(),
    coding: createEmptyScopeStore(),
    standard: createEmptyScopeStore(),
    reasoning: createEmptyScopeStore(),
  };
}

/**
 * Sanitizes an unknown array into at most VAULT_COLUMN_LIMIT unique string IDs.
 */
function sanitizeIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim() && !seen.has(item)) {
      seen.add(item);
      clean.push(item);
      if (clean.length >= VAULT_COLUMN_LIMIT) break;
    }
  }
  return clean;
}

/**
 * Loads per-mode persisted Vault column lists (pinned, manually flagged, verified) from localStorage.
 */
export function loadVaultStore(): VaultPersistedStore {
  const empty = createEmptyPersistedStore();
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<Record<VaultScopeKey, Partial<VaultScopeStore>>>;
    const scopes: VaultScopeKey[] = ["all", "coding", "standard", "reasoning"];
    for (const scope of scopes) {
      const entry = parsed?.[scope];
      if (entry && typeof entry === "object") {
        empty[scope] = {
          pinned: sanitizeIdList(entry.pinned),
          flagged: sanitizeIdList(entry.flagged),
          verified: sanitizeIdList(entry.verified),
        };
      }
    }
    return empty;
  } catch {
    return empty;
  }
}

/**
 * Persists per-mode Vault column lists into localStorage.
 */
export function saveVaultStore(store: VaultPersistedStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

/**
 * Normalizes raw mode string from backend runs into one of the three Arena modes.
 */
function normalizeArenaMode(rawMode?: string): ArenaMode {
  const lower = (rawMode ?? "").toLowerCase();
  if (lower === "standard") return "standard";
  if (lower === "reasoning") return "reasoning";
  return "coding";
}

/**
 * Resolves a human-readable battle title from problem metadata or truncated prompt text.
 */
function resolveBattleTitle(run: BattleRunItem): string {
  const rawTitle =
    run.problem?.title ||
    run.runMetadata?.problemTitle ||
    run.runMetadata?.title ||
    run.codingEvaluation?.problemTitle ||
    run.prompt ||
    run.input ||
    "Untitled battle";
  const cleaned = rawTitle.replace(/\s+/g, " ").trim();
  if (cleaned.length <= 72) return cleaned;
  return `${cleaned.slice(0, 69)}...`;
}

/**
 * Resolves the canonical winner model name or "Tie" from run evaluation fields.
 */
function resolveWinnerLabel(
  run: BattleRunItem,
  model1: string,
  model2: string,
): { winner: string; isTie: boolean } {
  const rawWinner = (
    run.codingEval?.winner ||
    run.codingEvaluation?.winner ||
    run.standardEval?.winner ||
    run.reasoningEval?.judge?.winner ||
    run.judge?.winner ||
    run.winner ||
    ""
  )
    .toString()
    .trim();

  const lower = rawWinner.toLowerCase();
  if (!lower || lower === "tie" || lower === "draw" || lower === "pending") {
    return { winner: "Tie", isTie: true };
  }
  if (
    lower === "solution_1" ||
    lower === "model_1" ||
    lower === model1.toLowerCase() ||
    lower === run.model_1.toLowerCase()
  ) {
    return { winner: model1, isTie: false };
  }
  if (
    lower === "solution_2" ||
    lower === "model_2" ||
    lower === model2.toLowerCase() ||
    lower === run.model_2.toLowerCase()
  ) {
    return { winner: model2, isTie: false };
  }
  return { winner: rawWinner, isTie: false };
}

/**
 * Computes the average 0..1 sandbox pass rate strictly for coding runs, returning null otherwise.
 */
function resolvePassRate(run: BattleRunItem, mode: ArenaMode): number | null {
  if (mode !== "coding") return null;

  const candidates = [
    run.codingEval?.solution_1_pass_rate,
    run.codingEval?.solution_2_pass_rate,
    run.codingEvaluation?.model_1?.passRate,
    run.codingEvaluation?.model_2?.passRate,
  ].filter((v): v is number => typeof v === "number" && Number.isFinite(v));

  if (candidates.length === 0) return null;
  const avg = candidates.reduce((sum, val) => sum + val, 0) / candidates.length;
  return Math.max(0, Math.min(1, avg));
}

/**
 * Computes the average 0..10 judge score across both models, returning null if unavailable.
 */
function resolveJudgeScore(run: BattleRunItem, mode: ArenaMode): number | null {
  let s1: number | null | undefined;
  let s2: number | null | undefined;

  if (mode === "coding") {
    s1 = run.codingEval?.solution_1_score ?? run.codingEvaluation?.model_1?.judgeScore;
    s2 = run.codingEval?.solution_2_score ?? run.codingEvaluation?.model_2?.judgeScore;
  } else if (mode === "standard") {
    s1 = run.standardEval?.solution_1_score ?? run.judge?.model_1_score;
    s2 = run.standardEval?.solution_2_score ?? run.judge?.model_2_score;
  } else {
    s1 = run.reasoningEval?.judge?.solution_1?.overall_score ?? run.judge?.model_1_score;
    s2 = run.reasoningEval?.judge?.solution_2?.overall_score ?? run.judge?.model_2_score;
  }

  const valid = [s1, s2].filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v),
  );
  if (valid.length === 0) return null;
  const avg = valid.reduce((sum, val) => sum + val, 0) / valid.length;
  return Math.max(0, Math.min(10, avg));
}

/**
 * Computes total or average end-to-end latency in milliseconds, returning null if missing.
 */
function resolveLatencyMs(run: BattleRunItem): number | null {
  const total = run.timings?.totalTimeMs;
  if (typeof total === "number" && Number.isFinite(total) && total > 0) {
    return total;
  }
  const g1 = run.timings?.generationTimeMs?.solution_1;
  const g2 = run.timings?.generationTimeMs?.solution_2;
  const parts = [g1, g2].filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0,
  );
  if (parts.length > 0) {
    return parts.reduce((sum, val) => sum + val, 0) / parts.length;
  }
  return null;
}

/**
 * Determines the integrity status pill for a battle run from telemetry and self-play checks.
 */
function resolveIntegrity(
  run: ExtendedBattleRun,
  model1: string,
  model2: string,
): VaultIntegrityFlag {
  if (run.codingEval?.promptLeakDetected || run.codingEvaluation?.promptLeakDetected) {
    return "Prompt leak";
  }
  const t1 = run.codingEval?.sandbox?.solution_1?.timedOutCount ?? 0;
  const t2 = run.codingEval?.sandbox?.solution_2?.timedOutCount ?? 0;
  if (t1 > 0 || t2 > 0 || run.codingEvaluation?.edgeTimeout) {
    return "Edge timeout";
  }
  if (model1.toLowerCase() === model2.toLowerCase()) {
    return "Self-play";
  }
  if (run.codingEval?.suspiciousPass || run.codingEvaluation?.suspiciousPass) {
    return "Edge timeout";
  }
  return "Clean";
}

/**
 * Maps raw BattleRunItem records from the backend into base VaultBattleItem objects sorted newest-first.
 */
export function mapRunsToVaultItems(
  runs: BattleRunItem[],
  catalog: LlmCatalogItem[],
  scopeStore: VaultScopeStore,
): VaultBattleItem[] {
  const sorted = [...runs].sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });

  const pinnedSet = new Set(scopeStore.pinned);
  const verifiedSet = new Set(scopeStore.verified);
  const manualFlaggedSet = new Set(scopeStore.flagged);

  return sorted.map((rawRun) => {
    const run = rawRun as ExtendedBattleRun;
    const mode = normalizeArenaMode(run.mode);
    const model1 = resolveModelName(run.model_1, catalog);
    const model2 = resolveModelName(run.model_2, catalog);
    const { winner, isTie } = resolveWinnerLabel(run, model1, model2);
    const passRate = resolvePassRate(run, mode);
    const judgeScore = resolveJudgeScore(run, mode);
    const latencyMs = resolveLatencyMs(run);
    const integrity = resolveIntegrity(run, model1, model2);
    const apiFlagged = integrity !== "Clean";
    const isManuallyFlagged = manualFlaggedSet.has(run._id);

    let column: VaultColumnKey = "recent";
    if (pinnedSet.has(run._id)) {
      column = "pinned";
    } else if (verifiedSet.has(run._id)) {
      column = "verified";
    } else if (isManuallyFlagged || apiFlagged) {
      column = "flagged";
    }

    return {
      id: run._id,
      shortId: `bv-${run._id.slice(-4)}`,
      title: resolveBattleTitle(run),
      mode,
      model1,
      model2,
      winner,
      isTie,
      passRate,
      judgeScore,
      latencyMs,
      createdAt: run.createdAt ?? "",
      integrity,
      isFlagged: apiFlagged || isManuallyFlagged,
      column,
      isManuallyFlagged,
      arenaHref: `/arena/${mode}?runId=${encodeURIComponent(run._id)}`,
      labsHref: `/analytics?mode=${encodeURIComponent(mode)}&runId=${encodeURIComponent(run._id)}`,
    };
  });
}

/**
 * Builds the 4 capped (max 5 per column) Recent Kanban columns for the active scope and filters.
 */
export function buildVaultBoardColumns(
  filteredItems: VaultBattleItem[],
  scopeStore: VaultScopeStore,
): Record<VaultColumnKey, VaultBattleItem[]> {
  const byId = new Map(filteredItems.map((item) => [item.id, item]));
  const used = new Set<string>();

  const pinned: VaultBattleItem[] = [];
  for (const id of scopeStore.pinned) {
    const item = byId.get(id);
    if (item && !used.has(id) && pinned.length < VAULT_COLUMN_LIMIT) {
      pinned.push({ ...item, column: "pinned" });
      used.add(id);
    }
  }

  const verified: VaultBattleItem[] = [];
  for (const id of scopeStore.verified) {
    const item = byId.get(id);
    if (item && !used.has(id) && verified.length < VAULT_COLUMN_LIMIT) {
      verified.push({ ...item, column: "verified" });
      used.add(id);
    }
  }

  const flagged: VaultBattleItem[] = [];
  for (const id of scopeStore.flagged) {
    const item = byId.get(id);
    if (item && !used.has(id) && flagged.length < VAULT_COLUMN_LIMIT) {
      flagged.push({ ...item, column: "flagged", isManuallyFlagged: true });
      used.add(id);
    }
  }
  for (const item of filteredItems) {
    if (flagged.length >= VAULT_COLUMN_LIMIT) break;
    if (!used.has(item.id) && item.integrity !== "Clean") {
      flagged.push({ ...item, column: "flagged" });
      used.add(item.id);
    }
  }

  const recent: VaultBattleItem[] = [];
  for (const item of filteredItems) {
    if (recent.length >= VAULT_COLUMN_LIMIT) break;
    if (!used.has(item.id)) {
      recent.push({ ...item, column: "recent" });
      used.add(item.id);
    }
  }

  return { pinned, recent, flagged, verified };
}

/**
 * Updates the active scope's persisted store when moving or swapping a card across Vault columns.
 */
export function applyVaultCardMove(
  scopeStore: VaultScopeStore,
  params: {
    sourceId: string;
    sourceCol: VaultColumnKey;
    targetCol: VaultColumnKey;
    targetCardId?: string | null;
  },
): VaultScopeStore {
  const { sourceId, sourceCol, targetCol, targetCardId } = params;

  const next: VaultScopeStore = {
    pinned: [...scopeStore.pinned],
    flagged: [...scopeStore.flagged],
    verified: [...scopeStore.verified],
  };

  // Helper to remove an ID from all persisted lists
  const removeFromAll = (id: string) => {
    next.pinned = next.pinned.filter((x) => x !== id);
    next.flagged = next.flagged.filter((x) => x !== id);
    next.verified = next.verified.filter((x) => x !== id);
  };

  // Moving to Recent clears any persisted placement so API drives Recent
  if (targetCol === "recent") {
    removeFromAll(sourceId);
    return next;
  }

  const targetList = next[targetCol];

  // Reorder or swap within the same persisted column
  if (sourceCol === targetCol) {
    if (!targetCardId || targetCardId === sourceId) return next;
    const srcIdx = targetList.indexOf(sourceId);
    const tgtIdx = targetList.indexOf(targetCardId);
    if (srcIdx !== -1 && tgtIdx !== -1) {
      const copy = [...targetList];
      copy[srcIdx] = targetCardId;
      copy[tgtIdx] = sourceId;
      next[targetCol] = copy;
    }
    return next;
  }

  // Dropping onto an existing card in a persisted column swaps them
  if (targetCardId && targetCardId !== sourceId) {
    const tgtIdx = targetList.indexOf(targetCardId);
    if (tgtIdx !== -1) {
      removeFromAll(sourceId);
      const updatedTarget = [...next[targetCol]];
      updatedTarget[tgtIdx] = sourceId;
      next[targetCol] = updatedTarget.slice(0, VAULT_COLUMN_LIMIT);

      // If source came from another persisted column (pinned/verified), swap targetCardId back into it
      if (sourceCol === "pinned" || sourceCol === "verified") {
        next[sourceCol] = [targetCardId, ...next[sourceCol]].slice(0, VAULT_COLUMN_LIMIT);
      }
      return next;
    }
  }

  // Dropping into column or empty slot
  removeFromAll(sourceId);
  const updated = [sourceId, ...next[targetCol]];
  next[targetCol] = updated.slice(0, VAULT_COLUMN_LIMIT);
  return next;
}
