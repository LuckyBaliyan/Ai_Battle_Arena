import type { AnalyticsData, BattleRunItem } from "@/types/analytics.types";

export type BreakdownMode = "all" | "coding" | "standard" | "reasoning";

export interface ModeMetricsSummary {
  mode: BreakdownMode;
  label: string;
  count: number;
  sharePct: number;
  decisiveWins: number;
  draws: number;
  decisivePct: number;
  drawPct: number;
  avgGenerationMs: number | null;
  avgJudgeMs: number | null;
  avgTotalMs: number | null;
  avgSandboxMs: number | null;
  avgPassRate: number | null;
  avgEdgeCasePassRate: number | null;
  avgJudgeScore: number | null;
  suspiciousPassRuns: number;
  leakDetectedRuns: number;
  avgWinnerChars: number | null;
  avgLoserChars: number | null;
}

export interface GlobalModeBreakdownData {
  totalRuns: number;
  modes: Record<BreakdownMode, ModeMetricsSummary>;
}

const MODE_LABELS: Record<BreakdownMode, string> = {
  all: "All Modes",
  coding: "Coding",
  standard: "Standard",
  reasoning: "Reasoning",
};

// Safely computes a percentage from a numerator and denominator, returning 0 when total is 0.
function safePercent(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  return (part / total) * 100;
}

// Safely averages an array of finite positive or zero numbers, returning null when empty.
function safeAverage(values: number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v) && v >= 0);
  if (valid.length === 0) return null;
  const sum = valid.reduce((acc, v) => acc + v, 0);
  return sum / valid.length;
}

// Determines whether a battle run ended in a decisive win or a draw/unresolved outcome.
function isDecisiveRun(run: BattleRunItem): boolean {
  const winner =
    run.codingEval?.winner ??
    run.reasoningEval?.judge?.winner ??
    run.standardEval?.winner ??
    run.winner ??
    null;
  return winner === "solution_1" || winner === "solution_2";
}

// Extracts the average generation time in milliseconds for a single battle run.
function getRunGenerationMs(run: BattleRunItem): number | null {
  const g1 = run.timings?.generationTimeMs?.solution_1;
  const g2 = run.timings?.generationTimeMs?.solution_2;
  const valid = [g1, g2].filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0
  );
  if (valid.length === 0) return null;
  return valid.reduce((acc, v) => acc + v, 0) / valid.length;
}

// Extracts the 0-10 judge score for standard or reasoning runs without mixing 0-1 coding fractions.
function getNonCodingJudgeScore(run: BattleRunItem): number | null {
  if (run.mode === "standard") {
    const s1 = run.standardEval?.solution_1_score;
    const s2 = run.standardEval?.solution_2_score;
    const valid = [s1, s2].filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v)
    );
    return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
  }
  if (run.mode === "reasoning") {
    const s1 = run.reasoningEval?.judge?.solution_1?.overall_score;
    const s2 = run.reasoningEval?.judge?.solution_2?.overall_score;
    const valid = [s1, s2].filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v)
    );
    return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
  }
  return null;
}

// Builds per-mode outcome, latency, and evidence summaries from real analytics and battle run payloads.
export function buildGlobalModeBreakdown(
  analytics: AnalyticsData | undefined,
  runs: BattleRunItem[] | undefined
): GlobalModeBreakdownData {
  const allRuns = runs ?? [];
  const totalRuns = analytics?.totalRunsAnalyzed ?? allRuns.length;

  const codingCount = analytics?.codingStats?.codingRunsCount ?? 0;
  const standardCount = analytics?.verbosityStats?.standardRunsCount ?? 0;
  const reasoningFromRuns = allRuns.filter((r) => r.mode === "reasoning").length;
  const reasoningCount =
    reasoningFromRuns > 0
      ? reasoningFromRuns
      : Math.max(0, totalRuns - codingCount - standardCount);

  const countByMode: Record<BreakdownMode, number> = {
    all: totalRuns,
    coding: codingCount,
    standard: standardCount,
    reasoning: reasoningCount,
  };

  // Compute coding wins/draws from codingElo leaderboard if available, or from raw runs.
  const leaderboard = analytics?.codingElo?.leaderboard ?? [];
  const eloWins = leaderboard.reduce((acc, item) => acc + item.wins, 0);
  const eloDraws = leaderboard.reduce((acc, item) => acc + item.draws, 0);

  const buildSummary = (mode: BreakdownMode): ModeMetricsSummary => {
    const modeRuns =
      mode === "all" ? allRuns : allRuns.filter((r) => r.mode === mode);
    const count = countByMode[mode];

    let decisiveWins = modeRuns.filter(isDecisiveRun).length;
    let draws = Math.max(0, modeRuns.length - decisiveWins);

    if (mode === "coding" && modeRuns.length === 0 && count > 0 && eloWins + eloDraws > 0) {
      const ratioWin = eloWins / (eloWins + eloDraws);
      decisiveWins = Math.round(count * ratioWin);
      draws = Math.max(0, count - decisiveWins);
    } else if (modeRuns.length > 0 && count > modeRuns.length) {
      const ratioWin = decisiveWins / modeRuns.length;
      decisiveWins = Math.round(count * ratioWin);
      draws = Math.max(0, count - decisiveWins);
    }

    const outcomeTotal = decisiveWins + draws;
    const genTimes = modeRuns
      .map(getRunGenerationMs)
      .filter((v): v is number => v !== null);
    const judgeTimes = modeRuns
      .map((r) => r.timings?.judgeTimeMs)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
    const totalTimes = modeRuns
      .map((r) => r.timings?.totalTimeMs)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);

    const matrixAvgGen =
      analytics?.modelMatrix && analytics.modelMatrix.length > 0
        ? safeAverage(analytics.modelMatrix.map((m) => m.avgGenerationTimeMs))
        : null;
    const matrixAvgTotal =
      analytics?.modelMatrix && analytics.modelMatrix.length > 0
        ? safeAverage(analytics.modelMatrix.map((m) => m.avgTotalTimeMs))
        : null;

    const isCodingOrAll = mode === "coding" || mode === "all";
    const nonCodingScores = modeRuns
      .map(getNonCodingJudgeScore)
      .filter((v): v is number => v !== null);

    return {
      mode,
      label: MODE_LABELS[mode],
      count,
      sharePct: safePercent(count, totalRuns),
      decisiveWins,
      draws,
      decisivePct: safePercent(decisiveWins, outcomeTotal),
      drawPct: safePercent(draws, outcomeTotal),
      avgGenerationMs:
        safeAverage(genTimes) ?? (mode === "all" ? matrixAvgGen : null),
      avgJudgeMs: safeAverage(judgeTimes),
      avgTotalMs: safeAverage(totalTimes) ?? (mode === "all" ? matrixAvgTotal : null),
      avgSandboxMs: isCodingOrAll
        ? analytics?.codingStats?.avgSandboxRuntimeMs ?? null
        : null,
      avgPassRate: isCodingOrAll
        ? analytics?.codingStats?.avgPassRate ?? null
        : null,
      avgEdgeCasePassRate: isCodingOrAll
        ? analytics?.codingStats?.avgEdgeCasePassRate ?? null
        : null,
      avgJudgeScore: isCodingOrAll
        ? analytics?.codingStats?.avgCodingJudgeScore ?? null
        : safeAverage(nonCodingScores),
      suspiciousPassRuns: isCodingOrAll
        ? analytics?.codingStats?.suspiciousPassRuns ?? 0
        : 0,
      leakDetectedRuns: isCodingOrAll
        ? analytics?.codingStats?.leakDetectedRuns ?? 0
        : 0,
      avgWinnerChars:
        mode === "standard" || mode === "all"
          ? analytics?.verbosityStats?.avgWinnerChars ?? null
          : null,
      avgLoserChars:
        mode === "standard" || mode === "all"
          ? analytics?.verbosityStats?.avgLoserChars ?? null
          : null,
    };
  };

  return {
    totalRuns,
    modes: {
      all: buildSummary("all"),
      coding: buildSummary("coding"),
      standard: buildSummary("standard"),
      reasoning: buildSummary("reasoning"),
    },
  };
}
