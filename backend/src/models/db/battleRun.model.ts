import mongoose, { Schema, Document, Model } from "mongoose";

import {
      TimingMetrics,
      StandardEvaluation,
      ReasoningDimensionScores,
      ReasoningEvaluation,
      ReasoningStageArtifact,
      CodingEvaluation,
      IBattleRun,
      RunMetadata
} from "../types/schema.types.js"


const RunMetadataSchema = new Schema(
      {
            mode: {
                  type: String,
                  enum: ["standard", "reasoning", "coding"],
                  required: true,
            },
            scenarioId: { type: String, default: "" },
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
            winner: { type: String, enum: ["solution_1", "solution_2"] },
            verdict: { type: String, default: "" },
      },
      { _id: false }
);

const BattleRunSchema = new Schema<IBattleRun>(
      {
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
            solutions: {
                  solution_1: { type: Schema.Types.Mixed, default: "" },
                  solution_2: { type: Schema.Types.Mixed, default: "" },
            },
            standardEval: { type: StandardEvalSchema },
            reasoningEval: { type: ReasoningEvalSchema },
            codingEval: { type: CodingEvalSchema },
            timings: { type: TimingSchema, required: true },
      },
      {
            timestamps: true,
            collection: "battle_runs",
      }
);

BattleRunSchema.index({ mode: 1, "runMetadata.isBenchmark": 1, createdAt: -1 });
BattleRunSchema.index({ model_1: 1, model_2: 1, mode: 1 });
BattleRunSchema.index({ "runMetadata.scenarioId": 1 });

export const BattleRun: Model<IBattleRun> =
      mongoose.models.BattleRun || mongoose.model<IBattleRun>("BattleRun", BattleRunSchema);