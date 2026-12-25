import { Document } from "mongoose";
import mongoose from "mongoose";

export type BattleMode = "standard" | "reasoning" | "coding";
export type BattleRunStatus = "streaming" | "completed" | "failed";

export interface RunMetadata {
      mode: BattleMode;
      scenarioId: string;
      title?: string;
      category: string;
      isBenchmark: boolean;
      swapGroupId?: string;
      positionSwapped?: boolean;
}

export interface TimingMetrics {
      generationTimeMs: {
            solution_1: number;
            solution_2: number;
      };
      judgeTimeMs: number;
      totalTimeMs: number;
      observedEndToEndTiming: boolean;
      timingNote: string;
}

export interface StandardEvaluation {
      solution_1_score: number;
      solution_2_score: number;
      solution_1_reasoning: string;
      solution_2_reasoning: string;
      winner: "solution_1" | "solution_2";
      responseCharLengths: {
            solution_1: number;
            solution_2: number;
      };
}

export interface ReasoningStageArtifact {
      understanding: string;
      approach: string;
      reasoning: string;
      verification: string;
      final_answer: string;
}

export interface ReasoningDimensionScores {
      correctness: number;
      reasoning_quality: number;
      verification_quality: number;
      completeness: number;
      overall_score: number;
}

export interface ReasoningEvaluation {
      solution_1: ReasoningStageArtifact;
      solution_2: ReasoningStageArtifact;
      judge: {
            solution_1: ReasoningDimensionScores;
            solution_2: ReasoningDimensionScores;
            winner: "solution_1" | "solution_2";
            verdict: string;
      };
}

export interface CodingSandboxCaseSummary {
      testCaseId: string;
      isEdgeCase: boolean;
      passed: boolean;
      status: string;
      runtimeMs: number;
      memoryKb?: number;
      actualOutput?: string;
      errorMessage?: string;
}

export interface CodingSandboxReportSummary {
      solverKey: "solution_1" | "solution_2";
      allPassed: boolean;
      passedCount: number;
      totalCount: number;
      passRate: number;
      edgeCasesPassed: number;
      edgeCasesTotal: number;
      edgeCasePassRate: number;
      maxRuntimeMs: number;
      avgRuntimeMs: number;
      peakMemoryKb?: number;
      oracleAgrees?: boolean;
      suspiciousPass: boolean;
      suspiciousReasons: string[];
      caseResults: CodingSandboxCaseSummary[];
}

export interface CodingAuditSummary {
      solution_1_suspicious_pass: boolean;
      solution_2_suspicious_pass: boolean;
      solution_1_suspicious_reasons: string[];
      solution_2_suspicious_reasons: string[];
      solution_leak_detected: boolean;
      leak_signals: string[];
      after_model_cutoff?: boolean;
}

export interface CodingEvaluation {
      solution_1_code?: string;
      solution_2_code?: string;
      solution_1_pass_rate?: number;
      solution_2_pass_rate?: number;
      edge_case_pass_rate?: {
            solution_1: number;
            solution_2: number;
      };
      solution_1_score?: number;
      solution_2_score?: number;
      solution_1_reasoning?: string;
      solution_2_reasoning?: string;
      sandbox?: {
            solution_1?: CodingSandboxReportSummary;
            solution_2?: CodingSandboxReportSummary;
      };
      audit?: CodingAuditSummary;
      winner?: "solution_1" | "solution_2";
      verdict?: string;
}

export interface CodingProblemSummary {
      scenarioId?: string;
      title?: string;
      language?: string;
      difficulty?: string;
      sourceUrl?: string;
      timeLimitMs?: number;
      memoryLimitMb?: number;
}

export interface ScenarioStabilityStats {
      repeatedScenarioGroups: number;
      unanimousGroups: number;
      splitDecisionGroups: number;
      consistencyRate: number | null;
}

export interface RunsAnalyticsResult {
      totalRunsAnalyzed: number;
      modelMatrix: Array<{
            model: string;
            matches: number;
            wins: number;
            winRate: number;
            avgScore: number | null;
            avgGenerationTimeMs: number;
            avgTotalTimeMs: number;
      }>;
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
      scenarioStability: ScenarioStabilityStats;
}

export interface IBattleRun extends Document {
      userId?: mongoose.Types.ObjectId | string | null;
      runId?: string;
      status?: BattleRunStatus;
      errorMessage?: string;
      prompt: string;
      mode: BattleMode;
      model_1: string;
      model_2: string;
      judgeModel: string;
      runMetadata: RunMetadata;
      problem?: CodingProblemSummary;
      solutions: {
            solution_1: unknown;
            solution_2: unknown;
      };
      standardEval?: StandardEvaluation;
      reasoningEval?: ReasoningEvaluation;
      codingEval?: CodingEvaluation;
      responseCharLengths?: {
            solution_1: number;
            solution_2: number;
      };
      timings: TimingMetrics;
      completedAt?: Date;
      createdAt: Date;
      updatedAt: Date;
}