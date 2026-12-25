import type { Request, Response } from "express";
import graphAIInvoke, {
      type StandardInvokeOptions,
} from "../../../services/graphs/standardGraph.ai.service.js";
import reasoningGraphAIInvoke, {
      type ReasoningInvokeOptions,
} from "../../../services/graphs/reasoningGraph.ai.service.js";
import { saveBattleRunTelemetry } from "../../../services/telemetry.service.js";

export async function invokeBattle(req: Request, res: Response): Promise<void> {
      const {
            input,
            model1,
            model2,
            mode = "standard",
            scenarioId,
            title,
            category,
            isBenchmark,
            swapGroupId,
            positionSwapped,
      } = req.body;

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const abortController = new AbortController();

      const onClientDisconnect = () => {
            if (!res.writableFinished) {
                  abortController.abort();
            }
      };

      req.on("aborted", onClientDisconnect);
      res.on("close", onClientDisconnect);

      const cleanupListeners = () => {
            req.off("aborted", onClientDisconnect);
            res.off("close", onClientDisconnect);
      };

      const sendEvent = (event: string, data: unknown) => {
            if (abortController.signal.aborted || res.writableEnded) return;
            res.write(`event: ${event}\n`);
            res.write(`data: ${JSON.stringify(data)}\n\n`);
      };

      const runOptions: StandardInvokeOptions & ReasoningInvokeOptions & {
            signal?: AbortSignal;
      } = {
            scenarioId,
            category,
            isBenchmark,
            signal: abortController.signal,
      };

      try {
            const data =
                  mode === "reasoning"
                        ? await reasoningGraphAIInvoke(
                              input,
                              model1,
                              model2,
                              (event) => {
                                    if (abortController.signal.aborted) return;
                                    console.log("📡 Sending SSE:", event);
                                    sendEvent(event.event, event.data);
                              },
                              runOptions
                        )
                        : await graphAIInvoke(
                              input,
                              model1,
                              model2,
                              (event) => {
                                    if (abortController.signal.aborted) return;
                                    console.log("📡 Sending SSE:", event);
                                    sendEvent(event.event, event.data);
                              },
                              runOptions
                        );

            if (abortController.signal.aborted) {
                  console.log("🛑 Battle cancelled by client before completion; skipping DB save.");
                  return;
            }

            let runId: string | null = null;
            try {
                  const savedRun = await saveBattleRunTelemetry({
                        userId: req.user?.id ?? null,
                        prompt: input,
                        mode,
                        model_1: model1,
                        model_2: model2,
                        runMetadata: {
                              scenarioId,
                              ...(typeof title === "string" && title.trim()
                                    ? { title: title.trim() }
                                    : {}),
                              category,
                              isBenchmark,
                              swapGroupId,
                              positionSwapped,
                        },
                        graphOutput: data,
                  });
                  runId = savedRun?._id ? String(savedRun._id) : null;
            } catch (dbError) {
                  console.error("⚠️ Telemetry save failed:", dbError);
            }

            sendEvent("done", { success: true, runId, data });
            if (!res.writableEnded) {
                  res.end();
            }
      } catch (error) {
            if (abortController.signal.aborted) {
                  console.log("🛑 Battle aborted mid-execution; skipping DB save.");
                  return;
            }

            console.error("❌ Battle invocation error:", error);
            sendEvent("error", {
                  success: false,
                  message:
                        error instanceof Error
                              ? error.message
                              : "Unknown error during battle execution",
            });
            if (!res.writableEnded) {
                  res.end();
            }
      } finally {
            cleanupListeners();
      }
}