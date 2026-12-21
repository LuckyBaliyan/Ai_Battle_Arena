import { resolveModelName } from "@/lib/modelResolver";
import { resolveModelProviderIcon } from "@/lib/providerIconResolver";
import type {
  AnalyticsData,
  BattleRunItem,
  LlmCatalogItem,
} from "@/types/analytics.types";

export type LeaderboardMode = "all" | "coding" | "standard" | "reasoning";
export type LeaderboardSortKey =
  | "elo"
  | "winRate"
  | "passRate"
  | "edgeCasePassRate"
  | "judgeScore"
  | "meanLatencyMs";

export interface LeaderboardRow {
  model: string;
  providerLabel: string;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number; // 0..100
  elo: number | null;
  ci95: number | null;
  passRate: number | null; // 0..1
  edgeCasePassRate: number | null; // 0..1
  judgeScore: number | null; // 0..10
  meanLatencyMs: number | null;
  genLatencyMs: number | null;
  suspiciousPasses: number;
  leaks: number;
  lowSample: boolean;
  recentForm: Array<"W" | "L" | "D">;
  modeBreakdown: {
    coding: number;
    standard: number;
    reasoning: number;
  };
}

export interface LeaderboardSnapshot {
  modeCounts: {
    total: number;
    coding: number;
    standard: number;
    reasoning: number;
  };
  providers: string[];
  rows: LeaderboardRow[];
  highlights: {
    topElo: LeaderboardRow | null;
    bestCodingPass: LeaderboardRow | null;
    fastestVerified: LeaderboardRow | null;
  };
}

// Computes an approximate 95% confidence interval half-width for Elo or win-rate spread.
function computeEloCi95(matches: number, hasElo: boolean): number | null {
  if (!hasElo || matches <= 0) return null;
  const se = 48 / Math.sqrt(Math.max(1, matches));
  return Math.max(8, Math.round(1.96 * se));
}

// Extracts the winning model name from a BattleRunItem or returns null for draws/unresolved.
function getWinningModel(
  run: BattleRunItem,
  catalog?: LlmCatalogItem[]
): string | null {
  const slot =
    run.codingEval?.winner ??
    run.reasoningEval?.judge?.winner ??
    run.standardEval?.winner ??
    run.winner ??
    null;
  if (slot === "solution_1") return resolveModelName(run.model_1, catalog);
  if (slot === "solution_2") return resolveModelName(run.model_2, catalog);
  return null;
}

// Extracts average generation latency and total latency in ms for a single battle run.
function getRunLatencies(run: BattleRunItem): {
  genMs: number | null;
  totalMs: number | null;
} {
  const g1 = run.timings?.generationTimeMs?.solution_1;
  const g2 = run.timings?.generationTimeMs?.solution_2;
  const validGen = [g1, g2].filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0
  );
  const genMs =
    validGen.length > 0
      ? validGen.reduce((a, b) => a + b, 0) / validGen.length
      : null;
  const totalMs =
    typeof run.timings?.totalTimeMs === "number" &&
    Number.isFinite(run.timings.totalTimeMs) &&
    run.timings.totalTimeMs > 0
      ? run.timings.totalTimeMs
      : null;
  return { genMs, totalMs };
}

// Builds mode-aware leaderboard rows, highlights, and counts from real analytics and run payloads.
export function buildLeaderboardSnapshot(params: {
  analytics: AnalyticsData | undefined;
  runs: BattleRunItem[] | undefined;
  catalog: LlmCatalogItem[] | undefined;
  mode: LeaderboardMode;
}): LeaderboardSnapshot {
  const { analytics, runs, catalog, mode } = params;
  const allRuns = runs ?? [];

  const codingCount =
    analytics?.codingStats?.codingRunsCount ??
    allRuns.filter((r) => r.mode === "coding").length;
  const standardCount =
    analytics?.verbosityStats?.standardRunsCount ??
    allRuns.filter((r) => r.mode === "standard").length;
  const reasoningFromRuns = allRuns.filter((r) => r.mode === "reasoning").length;
  const totalCount = analytics?.totalRunsAnalyzed ?? allRuns.length;
  const reasoningCount =
    reasoningFromRuns > 0
      ? reasoningFromRuns
      : Math.max(0, totalCount - codingCount - standardCount);

  const eloMap = new Map(
    (analytics?.codingElo?.leaderboard ?? []).map((item) => [
      resolveModelName(item.model, catalog),
      item,
    ])
  );

  // Accumulate per-model stats from raw runs for mode-specific filtering.
  const runStats = new Map<
    string,
    {
      matches: number;
      wins: number;
      draws: number;
      totalLatencies: number[];
      genLatencies: number[];
      nonCodingScores: number[];
      recentForm: Array<"W" | "L" | "D">;
      modeBreakdown: { coding: number; standard: number; reasoning: number };
    }
  >();

  const ensureModelStat = (name: string) => {
    let entry = runStats.get(name);
    if (!entry) {
      entry = {
        matches: 0,
        wins: 0,
        draws: 0,
        totalLatencies: [],
        genLatencies: [],
        nonCodingScores: [],
        recentForm: [],
        modeBreakdown: { coding: 0, standard: 0, reasoning: 0 },
      };
      runStats.set(name, entry);
    }
    return entry;
  };

  for (const run of allRuns) {
    const m1 = resolveModelName(run.model_1, catalog);
    const m2 = resolveModelName(run.model_2, catalog);
    const runMode =
      run.mode === "coding" || run.mode === "standard" || run.mode === "reasoning"
        ? run.mode
        : "coding";

    const s1All = ensureModelStat(m1);
    const s2All = ensureModelStat(m2);
    s1All.modeBreakdown[runMode] += 1;
    s2All.modeBreakdown[runMode] += 1;

    if (mode !== "all" && runMode !== mode) {
      continue;
    }

    s1All.matches += 1;
    s2All.matches += 1;

    const winner = getWinningModel(run, catalog);
    if (winner === m1) {
      s1All.wins += 1;
      if (s1All.recentForm.length < 5) s1All.recentForm.push("W");
      if (s2All.recentForm.length < 5) s2All.recentForm.push("L");
    } else if (winner === m2) {
      s2All.wins += 1;
      if (s2All.recentForm.length < 5) s2All.recentForm.push("W");
      if (s1All.recentForm.length < 5) s1All.recentForm.push("L");
    } else {
      s1All.draws += 1;
      s2All.draws += 1;
      if (s1All.recentForm.length < 5) s1All.recentForm.push("D");
      if (s2All.recentForm.length < 5) s2All.recentForm.push("D");
    }

    const { genMs, totalMs } = getRunLatencies(run);
    if (genMs !== null) {
      s1All.genLatencies.push(genMs);
      s2All.genLatencies.push(genMs);
    }
    if (totalMs !== null) {
      s1All.totalLatencies.push(totalMs);
      s2All.totalLatencies.push(totalMs);
    }

    if (runMode === "standard") {
      if (typeof run.standardEval?.solution_1_score === "number") {
        s1All.nonCodingScores.push(run.standardEval.solution_1_score);
      }
      if (typeof run.standardEval?.solution_2_score === "number") {
        s2All.nonCodingScores.push(run.standardEval.solution_2_score);
      }
    } else if (runMode === "reasoning") {
      if (typeof run.reasoningEval?.judge?.solution_1?.overall_score === "number") {
        s1All.nonCodingScores.push(run.reasoningEval.judge.solution_1.overall_score);
      }
      if (typeof run.reasoningEval?.judge?.solution_2?.overall_score === "number") {
        s2All.nonCodingScores.push(run.reasoningEval.judge.solution_2.overall_score);
      }
    }
  }

  const matrixMap = new Map(
    (analytics?.modelMatrix ?? []).map((m) => [
      resolveModelName(m.model, catalog),
      m,
    ])
  );

  const modelNames =
    mode === "all"
      ? Array.from(new Set([...matrixMap.keys(), ...runStats.keys()]))
      : Array.from(runStats.keys()).filter(
          (name) => (runStats.get(name)?.matches ?? 0) > 0
        );

  const rows: LeaderboardRow[] = modelNames.map((modelName) => {
    const matrixItem = matrixMap.get(modelName);
    const eloEntry = eloMap.get(modelName);
    const runItem = runStats.get(modelName);
    const provider = resolveModelProviderIcon({
      modelName,
      catalog,
    });

    const matches =
      mode === "all"
        ? matrixItem?.matches ?? runItem?.matches ?? 0
        : mode === "coding"
          ? matrixItem?.codingMatches || runItem?.matches || 0
          : runItem?.matches ?? 0;

    const wins =
      mode === "all"
        ? matrixItem?.wins ?? runItem?.wins ?? 0
        : mode === "coding"
          ? matrixItem?.codingWins ?? eloEntry?.wins ?? runItem?.wins ?? 0
          : runItem?.wins ?? 0;

    const draws =
      mode === "coding"
        ? eloEntry?.draws ?? runItem?.draws ?? 0
        : runItem?.draws ?? 0;
    const losses = Math.max(0, matches - wins - draws);

    const winRate =
      mode === "all" && matrixItem
        ? matrixItem.winRate
        : mode === "coding" && matrixItem && matrixItem.codingMatches > 0
          ? matrixItem.codingWinRate
          : matches > 0
            ? (wins / matches) * 100
            : 0;

    const elo =
      mode === "standard" || mode === "reasoning"
        ? null
        : matrixItem?.codingElo ?? eloEntry?.elo ?? null;

    const passRate =
      mode === "standard" || mode === "reasoning"
        ? null
        : matrixItem?.avgPassRate ?? null;

    const edgeCasePassRate =
      mode === "standard" || mode === "reasoning"
        ? null
        : matrixItem?.avgEdgeCasePassRate ?? null;

    const avgNonCodingScore =
      runItem && runItem.nonCodingScores.length > 0
        ? runItem.nonCodingScores.reduce((a, b) => a + b, 0) /
          runItem.nonCodingScores.length
        : null;

    const judgeScore =
      mode === "coding"
        ? matrixItem?.avgCodingJudgeScore ?? null
        : mode === "all"
          ? matrixItem?.avgCodingJudgeScore ?? matrixItem?.avgScore ?? null
          : avgNonCodingScore;

    const meanLatencyMs =
      mode === "all" && matrixItem?.avgTotalTimeMs
        ? matrixItem.avgTotalTimeMs
        : runItem && runItem.totalLatencies.length > 0
          ? runItem.totalLatencies.reduce((a, b) => a + b, 0) /
            runItem.totalLatencies.length
          : matrixItem?.avgTotalTimeMs ?? null;

    const genLatencyMs =
      mode === "all" && matrixItem?.avgGenerationTimeMs
        ? matrixItem.avgGenerationTimeMs
        : runItem && runItem.genLatencies.length > 0
          ? runItem.genLatencies.reduce((a, b) => a + b, 0) /
            runItem.genLatencies.length
          : matrixItem?.avgGenerationTimeMs ?? null;

    return {
      model: modelName,
      providerLabel: provider.label,
      matches,
      wins,
      losses,
      draws,
      winRate,
      elo,
      ci95: computeEloCi95(eloEntry?.matches ?? matches, elo !== null),
      passRate,
      edgeCasePassRate,
      judgeScore,
      meanLatencyMs,
      genLatencyMs,
      suspiciousPasses: eloEntry?.suspiciousPasses ?? 0,
      leaks: 0,
      lowSample: matches > 0 && matches < 5,
      recentForm: runItem ? [...runItem.recentForm].reverse() : [],
      modeBreakdown: runItem?.modeBreakdown ?? {
        coding: matrixItem?.codingMatches ?? 0,
        standard: Math.max(
          0,
          (matrixItem?.matches ?? 0) - (matrixItem?.codingMatches ?? 0)
        ),
        reasoning: 0,
      },
    };
  });

  const sortedByElo = [...rows].sort(
    (a, b) => (b.elo ?? -1) - (a.elo ?? -1) || b.winRate - a.winRate
  );
  const sortedByPass = [...rows]
    .filter((r) => r.passRate !== null)
    .sort((a, b) => (b.passRate ?? 0) - (a.passRate ?? 0));
  const sortedBySpeed = [...rows]
    .filter((r) => r.meanLatencyMs !== null && r.meanLatencyMs > 0)
    .sort((a, b) => (a.meanLatencyMs ?? Infinity) - (b.meanLatencyMs ?? Infinity));

  const providers = Array.from(new Set(rows.map((r) => r.providerLabel))).sort();

  return {
    modeCounts: {
      total: totalCount,
      coding: codingCount,
      standard: standardCount,
      reasoning: reasoningCount,
    },
    providers,
    rows: sortedByElo,
    highlights: {
      topElo: sortedByElo[0] ?? null,
      bestCodingPass: sortedByPass[0] ?? null,
      fastestVerified: sortedBySpeed[0] ?? null,
    },
  };
}
