import crypto from "crypto";
import type { Request, Response } from "express";
import graphCodingInvoke, { type CodingGraphEvent } from "../../../services/graphs/codingGraph.ai.service.js";
import {
      createInitialCodingBattleRun,
      deleteCodingBattleRun,
      finalizeCodingBattleRun,
} from "../../../services/coding/codingBattleRun.service.js";
import type { CodingBattleRunPayload } from "../../../models/types/coding.types.js";
import { afterCodingBattleCompleted } from "../../../services/coding/syncCodingEloForums.service.js";

type FlushableResponse = Response & { flush?: () => void };

function sendSseEvent(res: FlushableResponse, eventName: string, data: unknown) {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${eventName}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
      res.flush?.();
}

function hasBothNonEmptySolutions(payload: CodingBattleRunPayload | undefined | null): boolean {
      const s1 = payload?.solutions?.solution_1;
      const s2 = payload?.solutions?.solution_2;

      const s1Text = ((s1?.code || "").trim() || (s1?.rawResponse || "").trim());
      const s2Text = ((s2?.code || "").trim() || (s2?.rawResponse || "").trim());

      return Boolean(s1Text.length > 0 && s2Text.length > 0);
}

export async function streamCodingBattle(req: Request, res: Response) {
      const sseRes = res as FlushableResponse;
      const userId = req.user?.id ?? null;
      const runId = (req.body?.runId as string | undefined) || crypto.randomUUID();
      const model_1 = String(req.body?.model_1 ?? req.body?.model1 ?? "groq-gpt-oss-120b");
      const model_2 = String(req.body?.model_2 ?? req.body?.model2 ?? "cohere");
      const judgeModel =
            String(req.body?.judgeModel ?? req.body?.judgeModelName ?? "groq-gpt-oss-120b");

      const rawProblem = req.body?.problem ?? req.body;
      const normalizedLanguage =
            typeof rawProblem?.language === "string" && rawProblem.language.trim()
                  ? rawProblem.language.trim().toLowerCase()
                  : "javascript";

      const normalizedProblem = {
            ...rawProblem,
            language: normalizedLanguage,
            category: rawProblem?.category ?? "coding",
            isBenchmark: Boolean(rawProblem?.isBenchmark ?? req.body?.isBenchmark ?? false),
            swapGroupId: rawProblem?.swapGroupId ?? req.body?.swapGroupId,
            positionSwapped: rawProblem?.positionSwapped ?? req.body?.positionSwapped,
      };

      const promptSummary =
            String(normalizedProblem.prompt ?? "").trim() ||
            String(normalizedProblem.sourceUrl ?? "").trim() ||
            "Coding Battle";

      sseRes.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      sseRes.setHeader("Cache-Control", "no-cache, no-transform");
      sseRes.setHeader("Connection", "keep-alive");
      sseRes.setHeader("X-Accel-Buffering", "no");
      sseRes.flushHeaders?.();

      const heartbeat = setInterval(() => {
            if (!sseRes.writableEnded && !sseRes.destroyed) {
                  sseRes.write(": ping\n\n");
                  sseRes.flush?.();
            }
      }, 15000);

      let clientAborted = false;

      res.on("close", () => {
            if (!sseRes.writableFinished && !sseRes.writableEnded) {
                  clientAborted = true;
                  console.warn(`[SSE ${runId}] Client response stream closed early`);
            }
            clearInterval(heartbeat);
      });

      try {
            await createInitialCodingBattleRun({
                  userId,
                  runId,
                  prompt: promptSummary,
                  model_1,
                  model_2,
                  judgeModel,
                  scenarioId: normalizedProblem.scenarioId,
                  category: normalizedProblem.category,
                  isBenchmark: normalizedProblem.isBenchmark,
                  swapGroupId: normalizedProblem.swapGroupId,
                  positionSwapped: normalizedProblem.positionSwapped,
                  language: normalizedLanguage,
                  entrypoint: normalizedProblem.entrypoint,
                  title: normalizedProblem.title,
                  sourceUrl: normalizedProblem.sourceUrl,
                  difficulty: normalizedProblem.difficulty,
                  timeLimitMs: normalizedProblem.timeLimitMs,
                  memoryLimitMb: normalizedProblem.memoryLimitMb,
                  testCases: Array.isArray(normalizedProblem.testCases)
                        ? normalizedProblem.testCases
                        : [],
            });

            if (clientAborted) {
                  await deleteCodingBattleRun(runId);
                  return;
            }

            sendSseEvent(sseRes, "battle_started", {
                  runId,
                  mode: "coding",
                  language: normalizedLanguage,
                  model_1,
                  model_2,
                  judgeModel,
            });

            const invokeResult = (await graphCodingInvoke(
                  normalizedProblem,
                  model_1,
                  model_2,
                  (ev: CodingGraphEvent) => {
                        if (clientAborted) return;
                        const name = ev?.event || "graph_event";
                        sendSseEvent(sseRes, name, ev?.data);
                  },
                  {
                        judgeModelName: judgeModel,
                        scenarioId: normalizedProblem.scenarioId,
                        category: normalizedProblem.category,
                        isBenchmark: normalizedProblem.isBenchmark,
                        swapGroupId: normalizedProblem.swapGroupId,
                        positionSwapped: normalizedProblem.positionSwapped,
                  }
            )) as { battleRunPayload?: CodingBattleRunPayload } & CodingBattleRunPayload;

            if (clientAborted) {
                  await deleteCodingBattleRun(runId);
                  return;
            }

            const payload: CodingBattleRunPayload | undefined =
                  invokeResult?.battleRunPayload ?? invokeResult;

            if (!hasBothNonEmptySolutions(payload)) {
                  await deleteCodingBattleRun(runId);
                  sendSseEvent(sseRes, "coding_battle_error", {
                        runId,
                        error: "One or more solver solutions were empty; run was not saved.",
                  });
                  return;
            }

            await finalizeCodingBattleRun({
                  runId,
                  payload,
                  problemMeta: {
                        title: normalizedProblem.title,
                        language: normalizedLanguage,
                        entrypoint: normalizedProblem.entrypoint,
                        difficulty: normalizedProblem.difficulty,
                        sourceUrl: normalizedProblem.sourceUrl,
                        timeLimitMs: normalizedProblem.timeLimitMs,
                        memoryLimitMb: normalizedProblem.memoryLimitMb,
                        testCases: Array.isArray(normalizedProblem.testCases)
                              ? normalizedProblem.testCases
                              : [],
                  },
            });

            if (clientAborted) {
                  await deleteCodingBattleRun(runId);
                  await afterCodingBattleCompleted({
                        mode: "coding",
                        status: "completed",
                        runMetadata: {
                              isBenchmark: normalizedProblem.isBenchmark,
                        },
                  });
                  return;
            }

            await afterCodingBattleCompleted({
                  mode: "coding",
                  status: "completed",
                  runMetadata: {
                        isBenchmark: normalizedProblem.isBenchmark,
                  },
            });

            console.log(`[SSE ${runId}] DB finalized, sending coding_battle_completed`);
            sendSseEvent(sseRes, "coding_battle_completed", {
                  runId,
                  status: "completed",
                  winner: payload.codingEval?.winner,
                  timings: payload.timings,
                  payload,
            });
      } catch (err) {
            const message =
                  err instanceof Error ? err.message : "Coding battle failed";
            console.error(`[SSE ${runId}] Error:`, err);

            await deleteCodingBattleRun(runId);
            await afterCodingBattleCompleted({
                  mode: "coding",
                  status: "completed",
                  runMetadata: {
                        isBenchmark: normalizedProblem.isBenchmark,
                  },
            });
            sendSseEvent(sseRes, "coding_battle_error", {
                  runId,
                  error: message,
            });
      } finally {
            clearInterval(heartbeat);
            if (!sseRes.writableEnded && !sseRes.destroyed) {
                  sseRes.end();
            }
      }
}