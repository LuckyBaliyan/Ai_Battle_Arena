import {
      BattleMode,
      CodingEvaluation,
      RunMetadata,
      TimingMetrics,
} from "./battle.types.js"; 

export type SolverKey = "solution_1" | "solution_2";

export type CodingLanguage =
      | "python"
      | "javascript"
      | "typescript"
      | "java"
      | "cpp";

export type ProblemDifficulty = "easy" | "medium" | "hard" | "unknown";

export type SandboxCaseStatus =
      | "ACCEPTED"
      | "WRONG_ANSWER"
      | "TIME_LIMIT_EXCEEDED"
      | "MEMORY_LIMIT_EXCEEDED"
      | "RUNTIME_ERROR"
      | "COMPILATION_ERROR";

export interface CodingTestCase {
      id: string;
      input: string;
      expectedOutput: string;
      isEdgeCase: boolean;
      source: "provided" | "generated" | "adversarial";
}

export interface CodingProblemInput {
      scenarioId?: string;
      title?: string;
      prompt: string; // Problem statement / issue description
      sourceUrl?: string;
      scrapedContext?: string; // Optional scraped problem page / issue text for leak & cutoff checks
      language: CodingLanguage;
      entrypoint?: string;
      category?: string; // e.g., "algorithms", "bug_fix", "implementation"
      difficulty?: ProblemDifficulty;
      releaseDate?: string; // ISO date string (LiveCodeBench / SWE-Bench+ cutoff tracking)
      timeLimitMs?: number;
      memoryLimitMb?: number;
      testCases: CodingTestCase[];
      referenceSolution?: string; // Optional canonical/oracle code for differential checks
      isBenchmark?: boolean;
      swapGroupId?: string;
      positionSwapped?: boolean;
}

export interface PreparedCodingProblem {
      scenarioId: string;
      category: string;
      title: string;
      prompt: string;
      sourceUrl?: string;
      language: CodingLanguage;
      entrypoint?: string;
      difficulty: ProblemDifficulty;
      releaseDate?: string;
      afterModelCutoff?: boolean;
      timeLimitMs: number;
      memoryLimitMb: number;
      testCases: CodingTestCase[];
      referenceSolution?: string;
      solutionLeakDetected: boolean;
      leakSignals: string[];
}

export interface SolverCodeArtifact {
      solverKey: SolverKey;
      modelName: string;
      code: string;
      rawResponse: string;
      generationTimeMs: number;
      charLength: number;
      inputTokens?: number;
      outputTokens?: number;
      estimatedCostUsd?: number;
}

export interface SandboxCaseResult {
      testCaseId: string;
      isEdgeCase: boolean;
      passed: boolean;
      status: SandboxCaseStatus;
      runtimeMs: number;
      memoryKb?: number;
      actualOutput?: string;
      errorMessage?: string;
}

export interface SandboxExecutionReport {
      solverKey: SolverKey;
      allPassed: boolean;
      passedCount: number;
      totalCount: number;
      passRate: number; // 0 to 1 (or 0-100 if normalized)
      edgeCasesPassed: number;
      edgeCasesTotal: number;
      edgeCasePassRate: number; // 0 to 1
      maxRuntimeMs: number;
      avgRuntimeMs: number;
      peakMemoryKb?: number;
      oracleAgrees?: boolean;
      suspiciousPass: boolean; // True when tests pass but code/logic/leak raises red flags
      suspiciousReasons: string[];
      caseResults: SandboxCaseResult[];
}

export interface CodingJudgeDecision {
      winner: SolverKey;
      solution_1_score: number; // 0-10
      solution_2_score: number; // 0-10
      solution_1_reasoning: string;
      solution_2_reasoning: string;
      verdict: string;
      judgeTimeMs: number;
}

/**
 * Extends your existing CodingEvaluation interface with detailed
 * sandbox, audit, and effectiveness metrics without breaking base fields.
 */
export interface DetailedCodingEvaluation extends CodingEvaluation {
      winner: SolverKey;
      solution_1_score: number;
      solution_2_score: number;
      solution_1_reasoning: string;
      solution_2_reasoning: string;
      sandbox: {
            solution_1: SandboxExecutionReport;
            solution_2: SandboxExecutionReport;
      };
      audit: {
            solution_1_suspicious_pass: boolean;
            solution_2_suspicious_pass: boolean;
            solution_1_suspicious_reasons: string[];
            solution_2_suspicious_reasons: string[];
            solution_leak_detected: boolean;
            leak_signals: string[];
            after_model_cutoff?: boolean;
      };
      costMetrics?: {
            solution_1_cost_usd?: number;
            solution_2_cost_usd?: number;
            total_cost_usd?: number;
            cost_per_verified_pass_usd?: number;
      };
}

export interface CodingBattleRunPayload {
      prompt: string;
      mode: Extract<BattleMode, "coding">;
      model_1: string;
      model_2: string;
      judgeModel: string;
      runMetadata: RunMetadata;
      solutions: {
            solution_1: SolverCodeArtifact;
            solution_2: SolverCodeArtifact;
      };
      codingEval: DetailedCodingEvaluation;
      responseCharLengths: {
            solution_1: number;
            solution_2: number;
      };
      timings: TimingMetrics;
}

export interface CodingGraphState {
      input: CodingProblemInput;
      preparedProblem?: PreparedCodingProblem;
      solution_1?: SolverCodeArtifact;
      solution_2?: SolverCodeArtifact;
      sandbox_1?: SandboxExecutionReport;
      sandbox_2?: SandboxExecutionReport;
      judgeDecision?: CodingJudgeDecision;
      battleRunPayload?: CodingBattleRunPayload;
      prepTimeMs: number;
      sandboxTimeMs: number;
      startedAtMs: number;
}