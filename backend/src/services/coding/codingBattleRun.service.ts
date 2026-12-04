import mongoose from "mongoose";
import { BattleRun } from "../../models/db/battleRun.model.js";
import type { CodingBattleRunPayload } from "../../models/types/coding.types.js";

function toObjectIdOrNull(userId?: string | null): mongoose.Types.ObjectId | null {
      if (!userId) return null;
      return mongoose.Types.ObjectId.isValid(userId)
            ? new mongoose.Types.ObjectId(userId)
            : null;
}

export async function createInitialCodingBattleRun(params: {
      userId?: string | null;
      runId: string;
      prompt: string;
      model_1: string;
      model_2: string;
      judgeModel: string;
      scenarioId?: string;
      category?: string;
      isBenchmark?: boolean;
      swapGroupId?: string;
      positionSwapped?: boolean;
      language?: string;
      title?: string;
      sourceUrl?: string;
      difficulty?: string;
      timeLimitMs?: number;
      memoryLimitMb?: number;
}) {
      const normalizedUserId = toObjectIdOrNull(params.userId);

      return BattleRun.findOneAndUpdate(
            { runId: params.runId },
            {
                  $setOnInsert: {
                        userId: normalizedUserId,
                        runId: params.runId,
                        prompt: params.prompt,
                        mode: "coding" as const,
                        status: "streaming" as const,
                        model_1: params.model_1,
                        model_2: params.model_2,
                        judgeModel: params.judgeModel,
                        runMetadata: {
                              mode: "coding" as const,
                              scenarioId: params.scenarioId ?? "",
                              category: params.category ?? "coding",
                              isBenchmark: params.isBenchmark ?? false,
                              swapGroupId: params.swapGroupId ?? "",
                              positionSwapped: params.positionSwapped ?? false,
                        },
                        problem: {
                              scenarioId: params.scenarioId ?? "",
                              title: params.title || params.scenarioId || "Coding Task",
                              language: params.language ?? "javascript",
                              difficulty: params.difficulty ?? "unknown",
                              sourceUrl: params.sourceUrl ?? "",
                              timeLimitMs: params.timeLimitMs ?? 2000,
                              memoryLimitMb: params.memoryLimitMb ?? 256,
                        },
                        solutions: {
                              solution_1: "",
                              solution_2: "",
                        },
                        responseCharLengths: {
                              solution_1: 0,
                              solution_2: 0,
                        },
                        timings: {
                              generationTimeMs: {
                                    solution_1: 0,
                                    solution_2: 0,
                              },
                              judgeTimeMs: 0,
                              totalTimeMs: 0,
                              observedEndToEndTiming: true,
                              timingNote:
                                    "Observed end-to-end latency; may reflect API rate limits, network delays, or retries rather than denoised runtime.",
                        },
                  },
            },
            { upsert: true, returnDocument: "after" }
      );
}

export async function finalizeCodingBattleRun(params: {
      runId: string;
      payload: CodingBattleRunPayload;
      problemMeta?: {
            title?: string;
            language?: string;
            difficulty?: string;
            sourceUrl?: string;
            timeLimitMs?: number;
            memoryLimitMb?: number;
      };
}) {
      const { runId, payload, problemMeta } = params;

      return BattleRun.findOneAndUpdate(
            { runId },
            {
                  $set: {
                        prompt: payload.prompt,
                        mode: "coding" as const,
                        status: "completed" as const,
                        model_1: payload.model_1,
                        model_2: payload.model_2,
                        judgeModel: payload.judgeModel,
                        runMetadata: {
                              ...payload.runMetadata,
                              mode: "coding" as const,
                        },
                        problem: {
                              scenarioId: payload.runMetadata.scenarioId,
                              title:
                                    problemMeta?.title ||
                                    payload.runMetadata.scenarioId ||
                                    "Coding Task",
                              language: problemMeta?.language ?? "javascript",
                              difficulty: problemMeta?.difficulty ?? "unknown",
                              sourceUrl: problemMeta?.sourceUrl ?? "",
                              timeLimitMs: problemMeta?.timeLimitMs ?? 2000,
                              memoryLimitMb: problemMeta?.memoryLimitMb ?? 256,
                        },
                        solutions: payload.solutions,
                        codingEval: payload.codingEval,
                        responseCharLengths: payload.responseCharLengths,
                        timings: payload.timings,
                        completedAt: new Date(),
                  },
            },
            { returnDocument: "after" }
      );
}

export async function markCodingBattleRunFailed(runId: string, errorMessage: string) {
      return BattleRun.findOneAndUpdate(
            { runId },
            {
                  $set: {
                        mode: "coding" as const,
                        status: "failed" as const,
                        errorMessage,
                        completedAt: new Date(),
                  },
            },
            { returnDocument: "after" }
      );
}

export async function deleteCodingBattleRun(runId: string): Promise<void> {
      await BattleRun.deleteOne({ runId, mode: "coding" }).catch(() => { });
}