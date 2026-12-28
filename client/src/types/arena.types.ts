export type ArenaMode = "coding" | "standard" | "reasoning";
export type ArenaLanguage = "javascript" | "typescript" | "python" | "java" | "cpp";
export type StageStatus = "idle" | "active" | "done" | "skipped" | "error";

export interface ArenaTestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isEdgeCase: boolean;
  source: "provided" | "generated" | "adversarial";
  comparator?: string;
}

export interface ArenaProblemSpec {
  scenarioId: string;
  title: string;
  language: ArenaLanguage;
  entrypoint: string;
  complexityHint: string;
  prompt: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  isBenchmark: boolean;
  testCases: ArenaTestCase[];
}

export interface ArenaPipelineStages {
  prep: StageStatus;
  generation: StageStatus;
  sandbox: StageStatus;
  judgeAudit: StageStatus;
}

export interface ArenaCaseOutcome {
  testCaseId: string;
  isEdgeCase: boolean;
  passed: boolean;
  status: string;
  runtimeMs: number;
  actualOutput?: string;
  errorMessage?: string;
}

export interface ArenaCriterionScore {
  label: string;
  modelAScore: number | null;
  modelBScore: number | null;
}

export interface ArenaModelLegSnapshot {
  modelId: string;
  modelName: string;
  status?: "idle" | "streaming" | "completed" | "error";
  errorMessage?: string;
  rawText: string;
  codeText: string;
  generationTimeMs: number | null;
  charLength: number;
  passedCount: number | null;
  totalCount: number | null;
  edgePassedCount: number | null;
  edgeTotalCount: number | null;
  passRate: number | null; // 0..1 only
  edgeCasePassRate: number | null; // 0..1 only
  judgeScore: number | null; // 0..10 only
  verificationScore?: number | null; // 0..10 only (reasoning)
  sandboxRuntimeMs: number | null;
  reasoningText: string;
  caseResults: ArenaCaseOutcome[];
  sourcesCount: number | null;
}

export interface ArenaLegResult {
  legIndex: 1 | 2;
  runId: string | null;
  status: "running" | "completed" | "failed";
  errorMessage?: string;
  positionSwapped: boolean;
  swapGroupId?: string;
  winnerModelId: string | null;
  verdict: string;
  judgeModel: string;
  suspiciousPasses: number;
  leaksDetected: boolean;
  prepTimeMs: number | null;
  sandboxTimeMs: number | null;
  judgeTimeMs: number | null;
  totalTimeMs: number | null;
  criteria: ArenaCriterionScore[];
  leftModel: ArenaModelLegSnapshot;
  rightModel: ArenaModelLegSnapshot;
}

export interface ArenaBattleSession {
  mode: ArenaMode;
  isMock: boolean;
  primaryModelId: string;
  secondaryModelId: string;
  judgeModel: string;
  positionSwapEnabled: boolean;
  swapGroupId?: string;
  leg1: ArenaLegResult;
  leg2?: ArenaLegResult;
  overallWinnerModelId: string | null;
  swapSummary: "won_both" | "split_decision" | "single_leg" | "one_failed";
}
