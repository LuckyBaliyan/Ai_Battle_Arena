import type { Request, Response } from "express";
import mongoose from "mongoose";
import { type IBattleRun } from "../../../models/types/schema.types.js";
import { BattleRun } from "../../../models/db/battleRun.model.js";
import type { RunsAnalyticsResult, ScenarioStabilityStats } from "../../../models/types/schema.types.js";

interface AggregatedAnalyticsResult {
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

function buildScoreExpr(slotPrefix: "solution_1" | "solution_2") {
      return {
            $switch: {
                  branches: [
                        {
                              case: { $eq: ["$mode", "standard"] },
                              then: { $ifNull: [`$standardEval.${slotPrefix}_score`, null] },
                        },
                        {
                              case: { $eq: ["$mode", "reasoning"] },
                              then: {
                                    $ifNull: [
                                          `$reasoningEval.judge.${slotPrefix}.overall_score`,
                                          null,
                                    ],
                              },
                        },
                        {
                              case: { $eq: ["$mode", "coding"] },
                              then: {
                                    $ifNull: [`$codingEval.${slotPrefix}_pass_rate`, null],
                              },
                        },
                  ],
                  default: null,
            },
      };
}

function buildWinnerSlotExpr() {
      return {
            $ifNull: [
                  "$standardEval.winner",
                  {
                        $ifNull: [
                              "$reasoningEval.judge.winner",
                              { $ifNull: ["$codingEval.winner", null] },
                        ],
                  },
            ],
      };
}

async function runAnalyticsPipeline(
      matchFilter: Record<string, unknown>,
      targetModel: string | null = null
): Promise<AggregatedAnalyticsResult> {
      const winnerSlotExpr = buildWinnerSlotExpr();

      const [facetOutput] = await BattleRun.aggregate([
            { $match: matchFilter },
            {
                  $project: {
                        mode: 1,
                        model_1: 1,
                        model_2: 1,
                        runMetadata: 1,
                        timings: 1,
                        responseCharLengths: 1,
                        standardEval: 1,
                        "reasoningEval.judge": 1,
                        codingEval: 1,
                        winnerSlot: winnerSlotExpr,
                        s1Score: buildScoreExpr("solution_1"),
                        s2Score: buildScoreExpr("solution_2"),
                  },
            },
            {
                  $facet: {
                        totalRuns: [{ $count: "count" }],

                        singleModelStats: targetModel
                              ? [
                                    {
                                          $project: {
                                                mode: 1,
                                                opponent: {
                                                      $cond: [
                                                            { $eq: ["$model_1", targetModel] },
                                                            "$model_2",
                                                            "$model_1",
                                                      ],
                                                },
                                                won: {
                                                      $cond: [
                                                            {
                                                                  $or: [
                                                                        {
                                                                              $and: [
                                                                                    { $eq: ["$model_1", targetModel] },
                                                                                    { $eq: ["$winnerSlot", "solution_1"] },
                                                                              ],
                                                                        },
                                                                        {
                                                                              $and: [
                                                                                    { $eq: ["$model_2", targetModel] },
                                                                                    { $eq: ["$winnerSlot", "solution_2"] },
                                                                              ],
                                                                        },
                                                                  ],
                                                            },
                                                            1,
                                                            0,
                                                      ],
                                                },
                                                score: {
                                                      $cond: [
                                                            { $eq: ["$model_1", targetModel] },
                                                            "$s1Score",
                                                            "$s2Score",
                                                      ],
                                                },
                                                genTimeMs: {
                                                      $cond: [
                                                            { $eq: ["$model_1", targetModel] },
                                                            { $ifNull: ["$timings.generationTimeMs.solution_1", 0] },
                                                            { $ifNull: ["$timings.generationTimeMs.solution_2", 0] },
                                                      ],
                                                },
                                          },
                                    },
                                    {
                                          $group: {
                                                _id: "$mode",
                                                matches: { $sum: 1 },
                                                wins: { $sum: "$won" },
                                                avgScore: { $avg: "$score" },
                                                avgGenTimeMs: { $avg: "$genTimeMs" },
                                          },
                                    },
                              ]
                              : [],

                        modelMatrix: [
                              {
                                    $project: {
                                          participants: [
                                                {
                                                      model: "$model_1",
                                                      won: {
                                                            $cond: [
                                                                  { $eq: ["$winnerSlot", "solution_1"] },
                                                                  1,
                                                                  0,
                                                            ],
                                                      },
                                                      score: "$s1Score",
                                                      genTimeMs: {
                                                            $ifNull: [
                                                                  "$timings.generationTimeMs.solution_1",
                                                                  0,
                                                            ],
                                                      },
                                                      totalTimeMs: {
                                                            $ifNull: ["$timings.totalTimeMs", 0],
                                                      },
                                                },
                                                {
                                                      model: "$model_2",
                                                      won: {
                                                            $cond: [
                                                                  { $eq: ["$winnerSlot", "solution_2"] },
                                                                  1,
                                                                  0,
                                                            ],
                                                      },
                                                      score: "$s2Score",
                                                      genTimeMs: {
                                                            $ifNull: [
                                                                  "$timings.generationTimeMs.solution_2",
                                                                  0,
                                                            ],
                                                      },
                                                      totalTimeMs: {
                                                            $ifNull: ["$timings.totalTimeMs", 0],
                                                      },
                                                },
                                          ],
                                    },
                              },
                              { $unwind: "$participants" },
                              {
                                    $group: {
                                          _id: "$participants.model",
                                          matches: { $sum: 1 },
                                          wins: { $sum: "$participants.won" },
                                          scoreSum: {
                                                $sum: {
                                                      $cond: [
                                                            { $ne: ["$participants.score", null] },
                                                            "$participants.score",
                                                            0,
                                                      ],
                                                },
                                          },
                                          scoreCount: {
                                                $sum: {
                                                      $cond: [
                                                            { $ne: ["$participants.score", null] },
                                                            1,
                                                            0,
                                                      ],
                                                },
                                          },
                                          genTimeSum: { $sum: "$participants.genTimeMs" },
                                          totalTimeSum: { $sum: "$participants.totalTimeMs" },
                                    },
                              },
                              {
                                    $project: {
                                          _id: 0,
                                          model: "$_id",
                                          matches: 1,
                                          wins: 1,
                                          winRate: {
                                                $cond: [
                                                      { $gt: ["$matches", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $multiply: [
                                                                              {
                                                                                    $divide: [
                                                                                          "$wins",
                                                                                          "$matches",
                                                                                    ],
                                                                              },
                                                                              100,
                                                                        ],
                                                                  },
                                                                  2,
                                                            ],
                                                      },
                                                      0,
                                                ],
                                          },
                                          avgScore: {
                                                $cond: [
                                                      { $gt: ["$scoreCount", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $divide: [
                                                                              "$scoreSum",
                                                                              "$scoreCount",
                                                                        ],
                                                                  },
                                                                  2,
                                                            ],
                                                      },
                                                      null,
                                                ],
                                          },
                                          avgGenerationTimeMs: {
                                                $cond: [
                                                      { $gt: ["$matches", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $divide: [
                                                                              "$genTimeSum",
                                                                              "$matches",
                                                                        ],
                                                                  },
                                                                  0,
                                                            ],
                                                      },
                                                      0,
                                                ],
                                          },
                                          avgTotalTimeMs: {
                                                $cond: [
                                                      { $gt: ["$matches", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $divide: [
                                                                              "$totalTimeSum",
                                                                              "$matches",
                                                                        ],
                                                                  },
                                                                  0,
                                                            ],
                                                      },
                                                      0,
                                                ],
                                          },
                                    },
                              },
                              { $sort: { winRate: -1, avgScore: -1, model: 1 } },
                        ],

                        positionBias: [
                              {
                                    $match: {
                                          "runMetadata.swapGroupId": { $nin: [null, ""] },
                                          winnerSlot: { $ne: null },
                                    },
                              },
                              {
                                    $project: {
                                          swapGroupId: "$runMetadata.swapGroupId",
                                          positionSwapped: {
                                                $toBool: {
                                                      $ifNull: [
                                                            "$runMetadata.positionSwapped",
                                                            false,
                                                      ],
                                                },
                                          },
                                          winnerModel: {
                                                $cond: [
                                                      { $eq: ["$winnerSlot", "solution_1"] },
                                                      "$model_1",
                                                      "$model_2",
                                                ],
                                          },
                                    },
                              },
                              {
                                    $group: {
                                          _id: "$swapGroupId",
                                          normalWinner: {
                                                $max: {
                                                      $cond: [
                                                            { $eq: ["$positionSwapped", false] },
                                                            "$winnerModel",
                                                            null,
                                                      ],
                                                },
                                          },
                                          swappedWinner: {
                                                $max: {
                                                      $cond: [
                                                            { $eq: ["$positionSwapped", true] },
                                                            "$winnerModel",
                                                            null,
                                                      ],
                                                },
                                          },
                                    },
                              },
                              {
                                    $match: {
                                          normalWinner: { $ne: null },
                                          swappedWinner: { $ne: null },
                                    },
                              },
                              {
                                    $group: {
                                          _id: null,
                                          pairedSwapGroups: { $sum: 1 },
                                          consistentWinnerPairs: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $eq: [
                                                                        "$normalWinner",
                                                                        "$swappedWinner",
                                                                  ],
                                                            },
                                                            1,
                                                            0,
                                                      ],
                                                },
                                          },
                                          flippedWinnerPairs: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $ne: [
                                                                        "$normalWinner",
                                                                        "$swappedWinner",
                                                                  ],
                                                            },
                                                            1,
                                                            0,
                                                      ],
                                                },
                                          },
                                    },
                              },
                              {
                                    $project: {
                                          _id: 0,
                                          pairedSwapGroups: 1,
                                          consistentWinnerPairs: 1,
                                          flippedWinnerPairs: 1,
                                          flipRate: {
                                                $cond: [
                                                      { $gt: ["$pairedSwapGroups", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $multiply: [
                                                                              {
                                                                                    $divide: [
                                                                                          "$flippedWinnerPairs",
                                                                                          "$pairedSwapGroups",
                                                                                    ],
                                                                              },
                                                                              100,
                                                                        ],
                                                                  },
                                                                  2,
                                                            ],
                                                      },
                                                      null,
                                                ],
                                          },
                                    },
                              },
                        ],

                        verbosityStats: [
                              {
                                    $match: {
                                          mode: "standard",
                                          winnerSlot: { $in: ["solution_1", "solution_2"] },
                                    },
                              },
                              {
                                    $project: {
                                          s1Len: {
                                                $ifNull: [
                                                      "$responseCharLengths.solution_1",
                                                      {
                                                            $ifNull: [
                                                                  "$standardEval.responseCharLengths.solution_1",
                                                                  0,
                                                            ],
                                                      },
                                                ],
                                          },
                                          s2Len: {
                                                $ifNull: [
                                                      "$responseCharLengths.solution_2",
                                                      {
                                                            $ifNull: [
                                                                  "$standardEval.responseCharLengths.solution_2",
                                                                  0,
                                                            ],
                                                      },
                                                ],
                                          },
                                          winnerSlot: 1,
                                    },
                              },
                              {
                                    $project: {
                                          winnerChars: {
                                                $cond: [
                                                      { $eq: ["$winnerSlot", "solution_1"] },
                                                      "$s1Len",
                                                      "$s2Len",
                                                ],
                                          },
                                          loserChars: {
                                                $cond: [
                                                      { $eq: ["$winnerSlot", "solution_1"] },
                                                      "$s2Len",
                                                      "$s1Len",
                                                ],
                                          },
                                    },
                              },
                              {
                                    $group: {
                                          _id: null,
                                          standardRunsCount: { $sum: 1 },
                                          winnerCharSum: { $sum: "$winnerChars" },
                                          loserCharSum: { $sum: "$loserChars" },
                                    },
                              },
                              {
                                    $project: {
                                          _id: 0,
                                          standardRunsCount: 1,
                                          avgWinnerChars: {
                                                $cond: [
                                                      { $gt: ["$standardRunsCount", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $divide: [
                                                                              "$winnerCharSum",
                                                                              "$standardRunsCount",
                                                                        ],
                                                                  },
                                                                  0,
                                                            ],
                                                      },
                                                      null,
                                                ],
                                          },
                                          avgLoserChars: {
                                                $cond: [
                                                      { $gt: ["$standardRunsCount", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $divide: [
                                                                              "$loserCharSum",
                                                                              "$standardRunsCount",
                                                                        ],
                                                                  },
                                                                  0,
                                                            ],
                                                      },
                                                      null,
                                                ],
                                          },
                                    },
                              },
                        ],

                        scenarioStability: [
                              {
                                    $match: {
                                          "runMetadata.scenarioId": { $nin: [null, ""] },
                                          winnerSlot: { $in: ["solution_1", "solution_2"] },
                                    },
                              },
                              {
                                    $group: {
                                          _id: {
                                                scenarioId: "$runMetadata.scenarioId",
                                                mode: "$mode",
                                                model_1: "$model_1",
                                                model_2: "$model_2",
                                                positionSwapped: {
                                                      $toBool: {
                                                            $ifNull: [
                                                                  "$runMetadata.positionSwapped",
                                                                  false,
                                                            ],
                                                      },
                                                },
                                          },
                                          runCount: { $sum: 1 },
                                          distinctWinners: { $addToSet: "$winnerSlot" },
                                    },
                              },
                              {
                                    $match: {
                                          runCount: { $gte: 2 },
                                    },
                              },
                              {
                                    $group: {
                                          _id: null,
                                          repeatedScenarioGroups: { $sum: 1 },
                                          unanimousGroups: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $eq: [
                                                                        { $size: "$distinctWinners" },
                                                                        1,
                                                                  ],
                                                            },
                                                            1,
                                                            0,
                                                      ],
                                                },
                                          },
                                          splitDecisionGroups: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $gt: [
                                                                        { $size: "$distinctWinners" },
                                                                        1,
                                                                  ],
                                                            },
                                                            1,
                                                            0,
                                                      ],
                                                },
                                          },
                                    },
                              },
                              {
                                    $project: {
                                          _id: 0,
                                          repeatedScenarioGroups: 1,
                                          unanimousGroups: 1,
                                          splitDecisionGroups: 1,
                                          consistencyRate: {
                                                $cond: [
                                                      { $gt: ["$repeatedScenarioGroups", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $multiply: [
                                                                              {
                                                                                    $divide: [
                                                                                          "$unanimousGroups",
                                                                                          "$repeatedScenarioGroups",
                                                                                    ],
                                                                              },
                                                                              100,
                                                                        ],
                                                                  },
                                                                  2,
                                                            ],
                                                      },
                                                      null,
                                                ],
                                          },
                                    },
                              },
                        ],
                  },
            },
      ]);

      const totalRunsAnalyzed = facetOutput?.totalRuns?.[0]?.count ?? 0;
      const biasDoc = facetOutput?.positionBias?.[0];
      const verbDoc = facetOutput?.verbosityStats?.[0];
      const stabilityDoc = facetOutput?.scenarioStability?.[0];

      return {
            totalRunsAnalyzed,
            modelMatrix: facetOutput?.modelMatrix ?? [],
            positionBias: {
                  pairedSwapGroups: biasDoc?.pairedSwapGroups ?? 0,
                  consistentWinnerPairs: biasDoc?.consistentWinnerPairs ?? 0,
                  flippedWinnerPairs: biasDoc?.flippedWinnerPairs ?? 0,
                  flipRate: biasDoc?.flipRate ?? null,
            },
            verbosityStats: {
                  standardRunsCount: verbDoc?.standardRunsCount ?? 0,
                  avgWinnerChars: verbDoc?.avgWinnerChars ?? null,
                  avgLoserChars: verbDoc?.avgLoserChars ?? null,
            },
            scenarioStability: {
                  repeatedScenarioGroups: stabilityDoc?.repeatedScenarioGroups ?? 0,
                  unanimousGroups: stabilityDoc?.unanimousGroups ?? 0,
                  splitDecisionGroups: stabilityDoc?.splitDecisionGroups ?? 0,
                  consistencyRate: stabilityDoc?.consistencyRate ?? null,
            },
      };
}

export async function listBattleRuns(req: Request, res: Response): Promise<void> {
      try {
            const {
                  mode,
                  isBenchmark,
                  model_1,
                  model_2,
                  scenarioId,
                  limit = "50",
                  page = "1",
            } = req.query;

            const filter: Record<string, unknown> = {};
            if (typeof mode === "string" && mode) filter.mode = mode;
            if (typeof isBenchmark === "string" && isBenchmark !== "") {
                  filter["runMetadata.isBenchmark"] = isBenchmark === "true";
            }
            if (typeof model_1 === "string" && model_1) filter.model_1 = model_1;
            if (typeof model_2 === "string" && model_2) filter.model_2 = model_2;
            if (typeof scenarioId === "string" && scenarioId) {
                  filter["runMetadata.scenarioId"] = scenarioId;
            }

            const parsedLimit = Math.min(Math.max(parseInt(String(limit), 10) || 50, 1), 200);
            const parsedPage = Math.max(parseInt(String(page), 10) || 1, 1);
            const skip = (parsedPage - 1) * parsedLimit;

            const [runs, total] = await Promise.all([
                  BattleRun.find(filter)
                        .sort({ createdAt: -1 })
                        .skip(skip)
                        .limit(parsedLimit)
                        .lean(),
                  BattleRun.countDocuments(filter),
            ]);

            res.json({
                  success: true,
                  page: parsedPage,
                  limit: parsedLimit,
                  total,
                  data: runs,
            });
      } catch (error) {
            console.error("❌ List runs error:", error);
            res.status(500).json({ success: false, message: "Failed to fetch battle runs" });
      }
}

export async function getRunsAnalytics(req: Request, res: Response): Promise<void> {
      try {
            const { mode, includeNonBenchmark, model } = req.query;
            const targetModel = typeof model === "string" && model.trim() ? model.trim() : null;

            const filter: Record<string, unknown> = {};
            if (includeNonBenchmark !== "true") {
                  filter["runMetadata.isBenchmark"] = true;
            }
            if (typeof mode === "string" && mode) {
                  filter.mode = mode;
            }

            if (targetModel) {
                  filter.$or = [{ model_1: targetModel }, { model_2: targetModel }];
            }

            const analytics = await runAnalyticsPipeline(filter, targetModel);

            res.json({
                  success: true,
                  benchmarkOnly: includeNonBenchmark !== "true",
                  mode: typeof mode === "string" && mode ? mode : "all",
                  data: analytics,
            });
      } catch (error) {
            console.error("❌ Analytics aggregation error:", error);
            res.status(500).json({ success: false, message: "Failed to compute run analytics" });
      }
}

export async function getBattleRunById(req: Request, res: Response): Promise<void> {
      try {
            const { id } = req.params;
            if (!mongoose.isValidObjectId(id)) {
                  res.status(400).json({ success: false, message: "Invalid run ID" });
                  return;
            }

            const run = await BattleRun.findById(id).lean();
            if (!run) {
                  res.status(404).json({ success: false, message: "Battle run not found" });
                  return;
            }

            res.json({ success: true, data: run });
      } catch (error) {
            console.error("❌ Get run error:", error);
            res.status(500).json({ success: false, message: "Failed to fetch battle run" });
      }
}

export async function deleteBattleRunById(req: Request, res: Response): Promise<void> {
      try {
            const { id } = req.params;
            if (!mongoose.isValidObjectId(id)) {
                  res.status(400).json({ success: false, message: "Invalid run ID" });
                  return;
            }

            const deleted = await BattleRun.findByIdAndDelete(id).lean();
            if (!deleted) {
                  res.status(404).json({ success: false, message: "Battle run not found" });
                  return;
            }

            res.json({ success: true, message: "Battle run deleted", id });
      } catch (error) {
            console.error("❌ Delete run error:", error);
            res.status(500).json({ success: false, message: "Failed to delete battle run" });
      }
}