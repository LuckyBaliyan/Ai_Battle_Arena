import crypto from "node:crypto";
import mongoose from "mongoose";
import { BattleRun } from "../models/db/battleRun.model.js";
import { type BattleMode, type IBattleRun } from "../models/types/battle.types.js";

export interface SaveBattleRunInput {
      userId?: string | null;
      prompt: string;
      mode: BattleMode;
      model_1: string;
      model_2: string;
      judgeModel?: string;
      runMetadata?: {
            scenarioId?: string;
            title?: string;
            category?: string;
            isBenchmark?: boolean;
            swapGroupId?: string;
            positionSwapped?: boolean;
      };
      graphOutput: Record<string, any>;
}

// Converts a raw user ID string to a MongoDB ObjectId or null when absent/invalid.
function toObjectIdOrNull(userId?: string | null): mongoose.Types.ObjectId | null {
      if (!userId) return null;
      return mongoose.Types.ObjectId.isValid(userId)
            ? new mongoose.Types.ObjectId(userId)
            : null;
}

function toFiniteNumber(value: unknown, fallback = 0): number {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : fallback;
}

function serializeSolution(value: unknown): string {
      if (typeof value === "string") return value;
      if (value == null) return "";
      try {
            return JSON.stringify(value);
      } catch {
            return String(value);
      }
}

async function resolveSwapAndScenario(params: {
      prompt: string;
      mode: BattleMode;
      model_1: string;
      model_2: string;
      positionSwapped: boolean;
      explicitSwapGroupId: string;
      explicitScenarioId: string;
}): Promise<{ swapGroupId: string; scenarioId: string }> {
      const {
            prompt,
            mode,
            model_1,
            model_2,
            positionSwapped,
            explicitSwapGroupId,
            explicitScenarioId,
      } = params;

      if (!positionSwapped || explicitSwapGroupId) {
            return {
                  swapGroupId: explicitSwapGroupId,
                  scenarioId: explicitScenarioId,
            };
      }

      const counterpartRun = await BattleRun.findOne({
            prompt,
            mode,
            model_1: model_2,
            model_2: model_1,
            "runMetadata.positionSwapped": { $ne: true },
      })
            .sort({ createdAt: -1 })
            .lean();

      if (!counterpartRun) {
            return {
                  swapGroupId: "",
                  scenarioId: explicitScenarioId,
            };
      }

      const existingGroupId = String(counterpartRun.runMetadata?.swapGroupId ?? "").trim();
      const resolvedGroupId = existingGroupId || `swap-${crypto.randomBytes(6).toString("hex")}`;

      if (!existingGroupId) {
            await BattleRun.updateOne(
                  { _id: counterpartRun._id },
                  { $set: { "runMetadata.swapGroupId": resolvedGroupId } }
            );
      }

      const resolvedScenarioId =
            explicitScenarioId || String(counterpartRun.runMetadata?.scenarioId ?? "").trim();

      return {
            swapGroupId: resolvedGroupId,
            scenarioId: resolvedScenarioId,
      };
}

export async function saveBattleRunTelemetry(
      input: SaveBattleRunInput
): Promise<IBattleRun | null> {
      const { userId, prompt, mode, model_1, model_2, judgeModel, runMetadata, graphOutput } = input;
      const data = graphOutput?.data ?? graphOutput;

      if (!data || data?.success === false) {
            return null;
      }

      const resolvedMode: BattleMode = data?.mode ?? mode;
      const resolvedModel1: string = String(data?.model_1 ?? model_1 ?? "").trim();
      const resolvedModel2: string = String(data?.model_2 ?? model_2 ?? "").trim();

      const s1Serialized = serializeSolution(data?.solution_1);
      const s2Serialized = serializeSolution(data?.solution_2);

      if (!resolvedModel1 || !resolvedModel2 || (!s1Serialized && !s2Serialized)) {
            return null;
      }

      const rawScenarioId = String(
            runMetadata?.scenarioId ?? data?.runMetadata?.scenarioId ?? ""
      ).trim();
      const rawSwapGroupId = String(
            runMetadata?.swapGroupId ?? data?.runMetadata?.swapGroupId ?? ""
      ).trim();
      const positionSwapped = Boolean(
            runMetadata?.positionSwapped ?? data?.runMetadata?.positionSwapped ?? false
      );

      const { swapGroupId, scenarioId } = await resolveSwapAndScenario({
            prompt,
            mode: resolvedMode,
            model_1: resolvedModel1,
            model_2: resolvedModel2,
            positionSwapped,
            explicitSwapGroupId: rawSwapGroupId,
            explicitScenarioId: rawScenarioId,
      });

      const rawTitle = String(
            runMetadata?.title ?? data?.runMetadata?.title ?? ""
      ).trim();

      const meta = {
            mode: resolvedMode,
            scenarioId,
            ...(rawTitle ? { title: rawTitle } : {}),
            category: String(
                  runMetadata?.category ??
                  data?.runMetadata?.category ??
                  (resolvedMode === "reasoning" ? "reasoning" : "general")
            ),
            isBenchmark: Boolean(
                  runMetadata?.isBenchmark ?? data?.runMetadata?.isBenchmark ?? false
            ),
            swapGroupId,
            positionSwapped,
      };

      const gen1Ms = toFiniteNumber(data?.generationTimeMs?.solution_1, 0);
      const gen2Ms = toFiniteNumber(data?.generationTimeMs?.solution_2, 0);
      const judgeMs = toFiniteNumber(data?.judgeTimeMs, 0);
      const totalMs = toFiniteNumber(data?.totalTimeMs, gen1Ms + gen2Ms + judgeMs);

      const timings = {
            generationTimeMs: {
                  solution_1: gen1Ms,
                  solution_2: gen2Ms,
            },
            judgeTimeMs: judgeMs,
            totalTimeMs: totalMs,
            observedEndToEndTiming: true,
            timingNote: String(
                  data?.timingNote ??
                  "Observed end-to-end API/tool latency; may reflect rate limits, network delays, or retries rather than denoised runtime."
            ),
      };

      const s1Chars = toFiniteNumber(
            data?.responseCharLengths?.solution_1,
            typeof data?.solution_1 === "string" ? data.solution_1.length : s1Serialized.length
      );
      const s2Chars = toFiniteNumber(
            data?.responseCharLengths?.solution_2,
            typeof data?.solution_2 === "string" ? data.solution_2.length : s2Serialized.length
      );

      const docPayload: Record<string, unknown> = {
            userId: toObjectIdOrNull(userId),
            prompt,
            mode: resolvedMode,
            model_1: resolvedModel1,
            model_2: resolvedModel2,
            judgeModel: String(judgeModel ?? data?.judgeModel ?? "groq-gpt-oss-120b"),
            runMetadata: meta,
            solutions: {
                  solution_1: data?.solution_1 ?? "",
                  solution_2: data?.solution_2 ?? "",
            },
            timings,
      };

      if (resolvedMode === "standard") {
            const judgeRec = data?.judge_recommendation ?? {};
            docPayload.standardEval = {
                  solution_1_score: toFiniteNumber(judgeRec?.solution_1_score, 0),
                  solution_2_score: toFiniteNumber(judgeRec?.solution_2_score, 0),
                  solution_1_reasoning: String(judgeRec?.solution_1_reasoning ?? ""),
                  solution_2_reasoning: String(judgeRec?.solution_2_reasoning ?? ""),
                  winner: judgeRec?.winner === "solution_2" ? "solution_2" : "solution_1",
                  responseCharLengths: {
                        solution_1: s1Chars,
                        solution_2: s2Chars,
                  },
            };
      } else if (resolvedMode === "reasoning") {
            const judgeObj = data?.judge ?? {};
            docPayload.reasoningEval = {
                  solution_1: data?.solution_1,
                  solution_2: data?.solution_2,
                  judge: {
                        solution_1: {
                              correctness: toFiniteNumber(judgeObj?.solution_1?.correctness, 0),
                              reasoning_quality: toFiniteNumber(
                                    judgeObj?.solution_1?.reasoning_quality,
                                    0
                              ),
                              verification_quality: toFiniteNumber(
                                    judgeObj?.solution_1?.verification_quality,
                                    0
                              ),
                              completeness: toFiniteNumber(judgeObj?.solution_1?.completeness, 0),
                              overall_score: toFiniteNumber(judgeObj?.solution_1?.overall_score, 0),
                        },
                        solution_2: {
                              correctness: toFiniteNumber(judgeObj?.solution_2?.correctness, 0),
                              reasoning_quality: toFiniteNumber(
                                    judgeObj?.solution_2?.reasoning_quality,
                                    0
                              ),
                              verification_quality: toFiniteNumber(
                                    judgeObj?.solution_2?.verification_quality,
                                    0
                              ),
                              completeness: toFiniteNumber(judgeObj?.solution_2?.completeness, 0),
                              overall_score: toFiniteNumber(judgeObj?.solution_2?.overall_score, 0),
                        },
                        winner: judgeObj?.winner === "solution_2" ? "solution_2" : "solution_1",
                        verdict: String(judgeObj?.verdict ?? ""),
                  },
            };
      }

      const saved = await BattleRun.create(docPayload);
      return saved;
}