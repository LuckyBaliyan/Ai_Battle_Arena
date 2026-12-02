import { Document } from "mongoose";

export type BattleMode = "standard" | "reasoning" | "coding";

export interface RunMetadata {
      mode: BattleMode;
      scenarioId: string;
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

export interface CodingEvaluation {
      solution_1_code?: string;
      solution_2_code?: string;
      solution_1_pass_rate?: number;
      solution_2_pass_rate?: number;
      edge_case_pass_rate?: {
            solution_1: number;
            solution_2: number;
      };
      winner?: "solution_1" | "solution_2";
      verdict?: string;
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
      prompt: string;
      mode: BattleMode;
      model_1: string;
      model_2: string;
      judgeModel: string;
      runMetadata: RunMetadata;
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
      createdAt: Date;
      updatedAt: Date;
}