import mongoose, { Schema, Model } from "mongoose";

import {
      TimingMetrics,
      StandardEvaluation,
      ReasoningDimensionScores,
      ReasoningEvaluation,
      ReasoningStageArtifact,
      CodingEvaluation,
      IBattleRun,
} from "../types/battle.types.js";

const RunMetadataSchema = new Schema(
      {
            mode: {
                  type: String,
                  enum: ["standard", "reasoning", "coding"],
                  required: true,
            },
            scenarioId: { type: String, default: "" },
            title: { type: String, default: "" },
            category: { type: String, default: "general" },
            isBenchmark: { type: Boolean, default: false },
            swapGroupId: { type: String, default: "" },
            positionSwapped: { type: Boolean, default: false },
      },
      { _id: false }
);

const TimingSchema = new Schema<TimingMetrics>(
      {
            generationTimeMs: {
                  solution_1: { type: Number, default: 0 },
                  solution_2: { type: Number, default: 0 },
            },
            judgeTimeMs: { type: Number, default: 0 },
            totalTimeMs: { type: Number, default: 0 },
            observedEndToEndTiming: { type: Boolean, default: true },
            timingNote: {
                  type: String,
                  default:
                        "Observed end-to-end latency; may reflect API rate limits, network delays, or retries rather than denoised runtime.",
            },
      },
      { _id: false }
);

const StandardEvalSchema = new Schema<StandardEvaluation>(
      {
            solution_1_score: { type: Number, default: 0 },
            solution_2_score: { type: Number, default: 0 },
            solution_1_reasoning: { type: String, default: "" },
            solution_2_reasoning: { type: String, default: "" },
            winner: {
                  type: String,
                  enum: ["solution_1", "solution_2"],
                  default: "solution_1",
            },
            responseCharLengths: {
                  solution_1: { type: Number, default: 0 },
                  solution_2: { type: Number, default: 0 },
            },
      },
      { _id: false }
);

const ReasoningStageSchema = new Schema<ReasoningStageArtifact>(
      {
            understanding: { type: String, default: "" },
            approach: { type: String, default: "" },
            reasoning: { type: String, default: "" },
            verification: { type: String, default: "" },
            final_answer: { type: String, default: "" },
      },
      { _id: false }
);

const ReasoningDimSchema = new Schema<ReasoningDimensionScores>(
      {
            correctness: { type: Number, default: 0 },
            reasoning_quality: { type: Number, default: 0 },
            verification_quality: { type: Number, default: 0 },
            completeness: { type: Number, default: 0 },
            overall_score: { type: Number, default: 0 },
      },
      { _id: false }
);

const ReasoningEvalSchema = new Schema<ReasoningEvaluation>(
      {
            solution_1: { type: ReasoningStageSchema, required: true },
            solution_2: { type: ReasoningStageSchema, required: true },
            judge: {
                  solution_1: { type: ReasoningDimSchema, required: true },
                  solution_2: { type: ReasoningDimSchema, required: true },
                  winner: {
                        type: String,
                        enum: ["solution_1", "solution_2"],
                        required: true,
                  },
                  verdict: { type: String, default: "" },
            },
      },
      { _id: false }
);

const SandboxCaseResultSchema = new Schema(
      {
            testCaseId: { type: String, default: "" },
            isEdgeCase: { type: Boolean, default: false },
            passed: { type: Boolean, default: false },
            status: { type: String, default: "WRONG_ANSWER" },
            runtimeMs: { type: Number, default: 0 },
            memoryKb: { type: Number },
            actualOutput: { type: String, default: "" },
            errorMessage: { type: String, default: "" },
      },
      { _id: false }
);

const SandboxReportSchema = new Schema(
      {
            solverKey: {
                  type: String,
                  enum: ["solution_1", "solution_2"],
            },
            allPassed: { type: Boolean, default: false },
            passedCount: { type: Number, default: 0 },
            totalCount: { type: Number, default: 0 },
            passRate: { type: Number, default: 0 },
            edgeCasesPassed: { type: Number, default: 0 },
            edgeCasesTotal: { type: Number, default: 0 },
            edgeCasePassRate: { type: Number, default: 0 },
            maxRuntimeMs: { type: Number, default: 0 },
            avgRuntimeMs: { type: Number, default: 0 },
            peakMemoryKb: { type: Number },
            oracleAgrees: { type: Boolean },
            suspiciousPass: { type: Boolean, default: false },
            suspiciousReasons: { type: [String], default: [] },
            caseResults: { type: [SandboxCaseResultSchema], default: [] },
      },
      { _id: false }
);

const CodingAuditSchema = new Schema(
      {
            solution_1_suspicious_pass: { type: Boolean, default: false },
            solution_2_suspicious_pass: { type: Boolean, default: false },
            solution_1_suspicious_reasons: { type: [String], default: [] },
            solution_2_suspicious_reasons: { type: [String], default: [] },
            solution_leak_detected: { type: Boolean, default: false },
            leak_signals: { type: [String], default: [] },
            after_model_cutoff: { type: Boolean },
      },
      { _id: false }
);

const CodingEvalSchema = new Schema<CodingEvaluation>(
      {
            solution_1_code: { type: String, default: "" },
            solution_2_code: { type: String, default: "" },
            solution_1_pass_rate: { type: Number, default: 0 },
            solution_2_pass_rate: { type: Number, default: 0 },
            edge_case_pass_rate: {
                  solution_1: { type: Number, default: 0 },
                  solution_2: { type: Number, default: 0 },
            },
            solution_1_score: { type: Number, default: 0 },
            solution_2_score: { type: Number, default: 0 },
            solution_1_reasoning: { type: String, default: "" },
            solution_2_reasoning: { type: String, default: "" },
            sandbox: {
                  solution_1: { type: SandboxReportSchema },
                  solution_2: { type: SandboxReportSchema },
            },
            audit: { type: CodingAuditSchema },
            winner: { type: String, enum: ["solution_1", "solution_2"] },
            verdict: { type: String, default: "" },
      },
      { _id: false }
);

const CodingProblemTestCaseSchema = new Schema(
      {
            id: { type: String, default: "" },
            input: { type: String, default: "" },
            expectedOutput: { type: String, default: "" },
            isEdgeCase: { type: Boolean, default: false },
            source: { type: String, default: "provided" },
      },
      { _id: false }
);

const CodingProblemSummarySchema = new Schema(
      {
            scenarioId: { type: String, default: "" },
            title: { type: String, default: "" },
            language: { type: String, default: "javascript" },
            entrypoint: { type: String, default: "solve" },
            difficulty: { type: String, default: "unknown" },
            sourceUrl: { type: String, default: "" },
            timeLimitMs: { type: Number, default: 2000 },
            memoryLimitMb: { type: Number, default: 256 },
            testCases: { type: [CodingProblemTestCaseSchema], default: [] },
      },
      { _id: false }
);

const BattleRunSchema = new Schema<IBattleRun>(
      {
            userId: {
                  type: Schema.Types.ObjectId,
                  ref: "User",
                  index: true,
                  default: null,
            },
            runId: { type: String, index: true },
            status: {
                  type: String,
                  enum: ["streaming", "completed", "failed"],
                  default: "completed",
            },
            errorMessage: { type: String, default: "" },
            prompt: { type: String, required: true },
            mode: {
                  type: String,
                  enum: ["standard", "reasoning", "coding"],
                  required: true,
            },
            model_1: { type: String, required: true },
            model_2: { type: String, required: true },
            judgeModel: { type: String, default: "groq-gpt-oss-120b" },
            runMetadata: { type: RunMetadataSchema, required: true },
            problem: { type: CodingProblemSummarySchema },
            solutions: {
                  solution_1: { type: Schema.Types.Mixed, default: "" },
                  solution_2: { type: Schema.Types.Mixed, default: "" },
            },
            responseCharLengths: {
                  solution_1: { type: Number, default: 0 },
                  solution_2: { type: Number, default: 0 },
            },
            standardEval: { type: StandardEvalSchema },
            reasoningEval: { type: ReasoningEvalSchema },
            codingEval: { type: CodingEvalSchema },
            timings: { type: TimingSchema, required: true },
            completedAt: { type: Date },
      },
      {
            timestamps: true,
            collection: "battle_runs",
      }
);

BattleRunSchema.index({ mode: 1, "runMetadata.isBenchmark": 1, createdAt: -1 });
BattleRunSchema.index({ model_1: 1, model_2: 1, mode: 1 });
BattleRunSchema.index({ "runMetadata.scenarioId": 1 });
BattleRunSchema.index({ userId: 1, createdAt: -1 });
BattleRunSchema.index({ userId: 1, mode: 1, createdAt: -1 });

export const BattleRun: Model<IBattleRun> =
      mongoose.models.BattleRun || mongoose.model<IBattleRun>("BattleRun", BattleRunSchema);