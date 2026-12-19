export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role?: string;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  user: AuthUser;
  token?: string;
}

export interface LlmCatalogItem {
  id: string;
  name: string;
  provider: string;
  capabilities?: {
    streaming?: boolean;
    toolCalling?: boolean;
    structuredOutput?: boolean;
    vision?: boolean;
    reasoning?: boolean;
  };
}

export interface LlmCatalogApiResponse {
  success: boolean;
  count: number;
  models: LlmCatalogItem[];
}

export interface ModelMatrixItem {
  matches: number;
  wins: number;
  codingMatches: number;
  codingWins: number;
  model: string;
  winRate: number;
  avgScore: number | null;
  avgGenerationTimeMs: number;
  avgTotalTimeMs: number;
  codingWinRate: number;
  avgPassRate: number | null;
  avgEdgeCasePassRate: number | null;
  avgCodingJudgeScore: number | null;
  codingElo: number | null;
}

export interface CodingEloLeaderboardItem {
  model: string;
  elo: number;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  verifiedPasses: number;
  suspiciousPasses: number;
}

export interface ActivityHeatmapData {
  days: Array<{ date: string; count: number }>;
  totalBattles: number;
  activeDaysCount: number;
  currentStreakDays: number;
  longestStreakDays: number;
}

export interface AnalyticsData {
  scope: "user" | "global";
  totalRunsAnalyzed: number;
  modelMatrix: ModelMatrixItem[];
  positionBias: {
    pairedSwapGroups: number;
    consistentWinnerPairs: number;
    flippedWinnerPairs: number;
    flipRate: number | null;
  };
  verbosityStats: {
    standardRunsCount: number;
    avgWinnerChars: number | null;
    avgLoserChars: number | null;
  };
  scenarioStability: {
    repeatedScenarioGroups: number;
    unanimousGroups: number;
    splitDecisionGroups: number;
    consistencyRate: number | null;
  };
  codingStats: {
    codingRunsCount: number;
    avgPassRate: number | null;
    avgEdgeCasePassRate: number | null;
    avgCodingJudgeScore: number | null;
    avgSandboxRuntimeMs: number | null;
    suspiciousPassRuns: number;
    leakDetectedRuns: number;
  };
  codingElo: {
    targetModelElo: CodingEloLeaderboardItem | null;
    leaderboard: CodingEloLeaderboardItem[];
    matrix: Array<{
      rowModel: string;
      colModel: string;
      matches: number;
      rowWins: number;
      colWins: number;
      draws: number;
      rowWinRate: number;
      eloDiff: number;
    }>;
  };
  activityHeatmap: ActivityHeatmapData | null;
}

export interface AnalyticsApiResponse {
  success: boolean;
  scope: "user" | "global";
  benchmarkOnly: boolean;
  mode: string;
  data: AnalyticsData;
}

export interface BattleRunItem {
  _id: string;
  mode?: string;
  prompt?: string;
  input?: string;
  model_1: string;
  model_2: string;
  winner?: string | null;
  status?: string;
  createdAt?: string;
  problem?: {
    scenarioId?: string;
    title?: string;
  };
  runMetadata?: {
    isBenchmark?: boolean;
    scenarioId?: string;
    problemTitle?: string;
    title?: string;
  };
  standardEval?: {
    winner?: "solution_1" | "solution_2";
    solution_1_score?: number;
    solution_2_score?: number;
  };
  reasoningEval?: {
    judge?: {
      winner?: "solution_1" | "solution_2";
      solution_1?: { overall_score?: number };
      solution_2?: { overall_score?: number };
    };
  };
  codingEval?: {
    winner?: "solution_1" | "solution_2";
    solution_1_score?: number;
    solution_2_score?: number;
    solution_1_pass_rate?: number;
    solution_2_pass_rate?: number;
    sandbox?: {
      solution_1?: { avgRuntimeMs?: number };
      solution_2?: { avgRuntimeMs?: number };
    };
  };
  timings?: {
    generationTimeMs?: {
      solution_1?: number;
      solution_2?: number;
    };
    judgeTimeMs?: number;
    totalTimeMs?: number;
  };
  judge?: {
    winner?: string;
    model_1_score?: number;
    model_2_score?: number;
  };
  codingEvaluation?: {
    problemTitle?: string;
    winner?: string;
    model_1?: {
      passRate?: number | null;
      judgeScore?: number | null;
    };
    model_2?: {
      passRate?: number | null;
      judgeScore?: number | null;
    };
  };
}

export interface RunsListApiResponse {
  success: boolean;
  scope: "user" | "global";
  page: number;
  limit: number;
  total: number;
  data: BattleRunItem[];
}
