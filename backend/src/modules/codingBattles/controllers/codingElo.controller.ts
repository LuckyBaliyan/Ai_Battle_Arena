import type { Request, Response } from "express";
import { ModelCodingElo } from "../../../models/db/codingElo.model.js";
import { syncCodingEloFromRuns } from "../../../services/coding/syncCodingEloForums.service.js";

/**
 * GET /api/coding-elo
 * Fetches persisted ModelCodingElo documents from `modelcodingelos`.
 * Optional query: ?sync=true&benchmarkOnly=true
 */
export async function getCodingEloLeaderboard(req: Request, res: Response) {
      try {
            const shouldSync = String(req.query?.sync ?? "").toLowerCase() === "true";

            if (shouldSync) {
                  const rawBenchmark = req.query?.benchmarkOnly ?? true;
                  const benchmarkOnly =
                        typeof rawBenchmark === "string"
                              ? rawBenchmark.toLowerCase() !== "false"
                              : Boolean(rawBenchmark);

                  await syncCodingEloFromRuns({ benchmarkOnly });
            }

            const docs = await ModelCodingElo.find({})
                  .sort({ rating: -1, peakRating: -1, model: 1 })
                  .lean();

            return res.status(200).json({
                  success: true,
                  count: docs.length,
                  data: docs,
            });
      } catch (error) {
            return res.status(500).json({
                  success: false,
                  message:
                        error instanceof Error
                              ? error.message
                              : "Failed to fetch ModelCodingElo collection",
            });
      }
}

/**
 * POST /api/coding-elo/sync
 * Manually triggers syncCodingEloFromRuns and returns updated `modelcodingelos` docs.
 */
export async function postSyncCodingElo(req: Request, res: Response) {
      try {
            const rawBenchmark =
                  req.body?.benchmarkOnly ?? req.query?.benchmarkOnly ?? true;
            const benchmarkOnly =
                  typeof rawBenchmark === "string"
                        ? rawBenchmark.toLowerCase() !== "false"
                        : Boolean(rawBenchmark);

            const syncResult = await syncCodingEloFromRuns({ benchmarkOnly });
            const docs = await ModelCodingElo.find({})
                  .sort({ rating: -1, peakRating: -1, model: 1 })
                  .lean();

            return res.status(200).json({
                  success: true,
                  sync: {
                        syncedCount: syncResult.syncedCount,
                        runsProcessed: syncResult.runsProcessed,
                        benchmarkOnly: syncResult.benchmarkOnly,
                  },
                  count: docs.length,
                  data: docs,
            });
      } catch (error) {
            return res.status(500).json({
                  success: false,
                  message:
                        error instanceof Error
                              ? error.message
                              : "Failed to sync ModelCodingElo collection",
            });
      }
}