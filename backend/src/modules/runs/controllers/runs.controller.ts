import type { Request, Response } from "express";
import mongoose from "mongoose";
import { BattleRun } from "../../../models/db/battleRun.model.js";
import type { ScenarioStabilityStats } from "../../../models/types/battle.types.js";
import type { SandboxExecutionReport, SolverKey } from "../../../models/types/coding.types.js";
import {
      buildCodingEloLeaderboardAndMatrix,
      type CodingEloEntry,
      type CodingEloMatchRecord,
      type CodingEloMatrixCell,
} from "../../../services/coding/codingElo.service.js";

interface ModelMatrixEntry {
      model: string;
      matches: number;
      wins: number;
      winRate: number;
      avgScore: number | null;
      avgGenerationTimeMs: number;
      avgTotalTimeMs: number;
      codingMatches: number;
      codingWins: number;
      codingWinRate: number;
      avgPassRate: number | null;
      avgEdgeCasePassRate: number | null;
      avgCodingJudgeScore: number | null;
      codingElo: number | null;
}

interface CodingStatsSummary {
      codingRunsCount: number;
      avgPassRate: number | null;
      avgEdgeCasePassRate: number | null;
      avgCodingJudgeScore: number | null;
      avgSandboxRuntimeMs: number | null;
      suspiciousPassRuns: number;
      leakDetectedRuns: number;
}

export interface ActivityHeatmapDay {
      date: string;
      count: number;
}

export interface UserActivityHeatmapSummary {
      days: ActivityHeatmapDay[];
      totalBattles: number;
      activeDaysCount: number;
      currentStreakDays: number;
      longestStreakDays: number;
}

interface AggregatedAnalyticsResult {
      scope: "user" | "global";
      totalRunsAnalyzed: number;
      modelMatrix: ModelMatrixEntry[];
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
      codingStats: CodingStatsSummary;
      codingElo: {
            targetModelElo: CodingEloEntry | null;
            leaderboard: CodingEloEntry[];
            matrix: CodingEloMatrixCell[];
      };
      activityHeatmap: UserActivityHeatmapSummary | null;
}

function escapeRegex(value: string): string {
      return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildCaseInsensitiveExactRegex(value: string): RegExp {
      return new RegExp(`^${escapeRegex(value)}$`, "i");
}

function toUserObjectId(rawUserId: unknown): mongoose.Types.ObjectId | null {
      if (!rawUserId || typeof rawUserId !== "string") return null;
      return mongoose.Types.ObjectId.isValid(rawUserId)
            ? new mongoose.Types.ObjectId(rawUserId)
            : null;
}

function formatDateInTimezone(date: Date, timeZone = "Asia/Kolkata"): string {
      const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
      }).formatToParts(date);

      const year = parts.find((p) => p.type === "year")?.value ?? "1970";
      const month = parts.find((p) => p.type === "month")?.value ?? "01";
      const day = parts.find((p) => p.type === "day")?.value ?? "01";
      return `${year}-${month}-${day}`;
}

function shiftDateString(dateStr: string, deltaDays: number): string {
      const [y, m, d] = dateStr.split("-").map(Number);
      const utcDate = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
      return utcDate.toISOString().slice(0, 10);
}

function computeStreaks(dayCounts: ActivityHeatmapDay[], todayStr: string): {
      currentStreakDays: number;
      longestStreakDays: number;
} {
      const activeDates = new Set(
            dayCounts.filter((item) => item.count > 0).map((item) => item.date)
      );

      if (activeDates.size === 0) {
            return { currentStreakDays: 0, longestStreakDays: 0 };
      }

      const sortedDates = Array.from(activeDates).sort();
      let longestStreakDays = 1;
      let runningStreak = 1;

      for (let i = 1; i < sortedDates.length; i++) {
            if (shiftDateString(sortedDates[i - 1], 1) === sortedDates[i]) {
                  runningStreak += 1;
                  if (runningStreak > longestStreakDays) {
                        longestStreakDays = runningStreak;
                  }
            } else {
                  runningStreak = 1;
            }
      }

      let currentStreakDays = 0;
      let cursor = activeDates.has(todayStr)
            ? todayStr
            : activeDates.has(shiftDateString(todayStr, -1))
                  ? shiftDateString(todayStr, -1)
                  : null;

      while (cursor && activeDates.has(cursor)) {
            currentStreakDays += 1;
            cursor = shiftDateString(cursor, -1);
      }

      return { currentStreakDays, longestStreakDays };
}

async function computeUserActivityHeatmap(
      userObjectId: mongoose.Types.ObjectId,
      lookbackDays = 365
): Promise<UserActivityHeatmapSummary> {
      const now = new Date();
      const startDate = new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000);

      const rawDaily = await BattleRun.aggregate<{ _id: string; count: number }>([
            {
                  $match: {
                        userId: userObjectId,
                        createdAt: { $gte: startDate },
                  },
            },
            {
                  $group: {
                        _id: {
                              $dateToString: {
                                    format: "%Y-%m-%d",
                                    date: { $ifNull: ["$completedAt", "$createdAt"] },
                                    timezone: "Asia/Kolkata",
                              },
                        },
                        count: { $sum: 1 },
                  },
            },
            { $sort: { _id: 1 } },
      ]);

      const days: ActivityHeatmapDay[] = rawDaily.map((row) => ({
            date: row._id,
            count: row.count,
      }));

      const totalBattles = days.reduce((acc, item) => acc + item.count, 0);
      const activeDaysCount = days.filter((item) => item.count > 0).length;
      const todayStr = formatDateInTimezone(now, "Asia/Kolkata");
      const { currentStreakDays, longestStreakDays } = computeStreaks(days, todayStr);

      return {
            days,
            totalBattles,
            activeDaysCount,
            currentStreakDays,
            longestStreakDays,
      };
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

function buildCodingJudgeScoreExpr(slotPrefix: "solution_1" | "solution_2") {
      return {
            $cond: [
                  { $eq: ["$mode", "coding"] },
                  { $ifNull: [`$codingEval.${slotPrefix}_score`, null] },
                  null,
            ],
      };
}

function buildCodingPassRateExpr(slotPrefix: "solution_1" | "solution_2") {
      return {
            $cond: [
                  { $eq: ["$mode", "coding"] },
                  {
                        $ifNull: [
                              `$codingEval.${slotPrefix}_pass_rate`,
                              { $ifNull: [`$codingEval.sandbox.${slotPrefix}.passRate`, null] },
                        ],
                  },
                  null,
            ],
      };
}

function buildCodingEdgePassRateExpr(slotPrefix: "solution_1" | "solution_2") {
      return {
            $cond: [
                  { $eq: ["$mode", "coding"] },
                  {
                        $ifNull: [
                              `$codingEval.edge_case_pass_rate.${slotPrefix}`,
                              {
                                    $ifNull: [
                                          `$codingEval.sandbox.${slotPrefix}.edgeCasePassRate`,
                                          null,
                                    ],
                              },
                        ],
                  },
                  null,
            ],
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

interface CodingRunLeanDoc {
      mode?: string;
      model_1?: string;
      model_2?: string;
      codingEval?: {
            winner?: SolverKey;
            sandbox?: {
                  solution_1?: SandboxExecutionReport;
                  solution_2?: SandboxExecutionReport;
            };
      };
}

async function computeCodingEloFromRuns(
      eloScopeFilter: Record<string, unknown>,
      targetModel: string | null
): Promise<{
      targetModelElo: CodingEloEntry | null;
      leaderboard: CodingEloEntry[];
      matrix: CodingEloMatrixCell[];
}> {
      const codingFilter: Record<string, unknown> = {
            ...eloScopeFilter,
            mode: "coding",
      };

      const docs = (await BattleRun.find(codingFilter)
            .sort({ createdAt: 1, _id: 1 })
            .select({ mode: 1, model_1: 1, model_2: 1, codingEval: 1 })
            .lean()) as CodingRunLeanDoc[];

      const records: CodingEloMatchRecord[] = [];
      for (const doc of docs) {
            const sb1 = doc.codingEval?.sandbox?.solution_1;
            const sb2 = doc.codingEval?.sandbox?.solution_2;
            if (!doc.model_1 || !doc.model_2 || !sb1 || !sb2) continue;

            records.push({
                  model_1: doc.model_1,
                  model_2: doc.model_2,
                  sandbox_1: sb1,
                  sandbox_2: sb2,
                  judgeWinner: doc.codingEval?.winner,
            });
      }

      const { leaderboard, matrix } = buildCodingEloLeaderboardAndMatrix(records);
      const targetModelElo = targetModel
            ? leaderboard.find(
                  (entry) => entry.model.toLowerCase() === targetModel.toLowerCase()
            ) ?? null
            : null;

      return { targetModelElo, leaderboard, matrix };
}

async function runAnalyticsPipeline(
      matchFilter: Record<string, unknown>,
      eloScopeFilter: Record<string, unknown>,
      scope: "user" | "global",
      userObjectId: mongoose.Types.ObjectId | null,
      targetModel: string | null = null
): Promise<AggregatedAnalyticsResult> {
      const winnerSlotExpr = buildWinnerSlotExpr();
      const targetModelLower = targetModel ? targetModel.toLowerCase() : null;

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
                        s1CodingPassRate: buildCodingPassRateExpr("solution_1"),
                        s2CodingPassRate: buildCodingPassRateExpr("solution_2"),
                        s1CodingEdgePassRate: buildCodingEdgePassRateExpr("solution_1"),
                        s2CodingEdgePassRate: buildCodingEdgePassRateExpr("solution_2"),
                        s1CodingJudgeScore: buildCodingJudgeScoreExpr("solution_1"),
                        s2CodingJudgeScore: buildCodingJudgeScoreExpr("solution_2"),
                  },
            },
            {
                  $facet: {
                        totalRuns: [{ $count: "count" }],

                        modelMatrix: [
                              {
                                    $project: {
                                          isCoding: { $eq: ["$mode", "coding"] },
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
                                                      codingPassRate: "$s1CodingPassRate",
                                                      codingEdgePassRate: "$s1CodingEdgePassRate",
                                                      codingJudgeScore: "$s1CodingJudgeScore",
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
                                                      codingPassRate: "$s2CodingPassRate",
                                                      codingEdgePassRate: "$s2CodingEdgePassRate",
                                                      codingJudgeScore: "$s2CodingJudgeScore",
                                                },
                                          ],
                                    },
                              },
                              { $unwind: "$participants" },
                              ...(targetModel
                                    ? [
                                          {
                                                $match: {
                                                      "participants.model":
                                                            buildCaseInsensitiveExactRegex(
                                                                  targetModel
                                                            ),
                                                },
                                          },
                                    ]
                                    : []),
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
                                          codingMatches: {
                                                $sum: { $cond: ["$isCoding", 1, 0] },
                                          },
                                          codingWins: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $and: [
                                                                        "$isCoding",
                                                                        { $eq: ["$participants.won", 1] },
                                                                  ],
                                                            },
                                                            1,
                                                            0,
                                                      ],
                                                },
                                          },
                                          codingPassSum: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $and: [
                                                                        "$isCoding",
                                                                        { $ne: ["$participants.codingPassRate", null] },
                                                                  ],
                                                            },
                                                            "$participants.codingPassRate",
                                                            0,
                                                      ],
                                                },
                                          },
                                          codingPassCount: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $and: [
                                                                        "$isCoding",
                                                                        { $ne: ["$participants.codingPassRate", null] },
                                                                  ],
                                                            },
                                                            1,
                                                            0,
                                                      ],
                                                },
                                          },
                                          codingEdgeSum: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $and: [
                                                                        "$isCoding",
                                                                        { $ne: ["$participants.codingEdgePassRate", null] },
                                                                  ],
                                                            },
                                                            "$participants.codingEdgePassRate",
                                                            0,
                                                      ],
                                                },
                                          },
                                          codingEdgeCount: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $and: [
                                                                        "$isCoding",
                                                                        { $ne: ["$participants.codingEdgePassRate", null] },
                                                                  ],
                                                            },
                                                            1,
                                                            0,
                                                      ],
                                                },
                                          },
                                          codingJudgeSum: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $and: [
                                                                        "$isCoding",
                                                                        { $ne: ["$participants.codingJudgeScore", null] },
                                                                  ],
                                                            },
                                                            "$participants.codingJudgeScore",
                                                            0,
                                                      ],
                                                },
                                          },
                                          codingJudgeCount: {
                                                $sum: {
                                                      $cond: [
                                                            {
                                                                  $and: [
                                                                        "$isCoding",
                                                                        { $ne: ["$participants.codingJudgeScore", null] },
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
                                                                              { $divide: ["$wins", "$matches"] },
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
                                                                  { $divide: ["$scoreSum", "$scoreCount"] },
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
                                                                  { $divide: ["$genTimeSum", "$matches"] },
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
                                                                  { $divide: ["$totalTimeSum", "$matches"] },
                                                                  0,
                                                            ],
                                                      },
                                                      0,
                                                ],
                                          },
                                          codingMatches: 1,
                                          codingWins: 1,
                                          codingWinRate: {
                                                $cond: [
                                                      { $gt: ["$codingMatches", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $multiply: [
                                                                              {
                                                                                    $divide: [
                                                                                          "$codingWins",
                                                                                          "$codingMatches",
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
                                          avgPassRate: {
                                                $cond: [
                                                      { $gt: ["$codingPassCount", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $divide: [
                                                                              "$codingPassSum",
                                                                              "$codingPassCount",
                                                                        ],
                                                                  },
                                                                  4,
                                                            ],
                                                      },
                                                      null,
                                                ],
                                          },
                                          avgEdgeCasePassRate: {
                                                $cond: [
                                                      { $gt: ["$codingEdgeCount", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $divide: [
                                                                              "$codingEdgeSum",
                                                                              "$codingEdgeCount",
                                                                        ],
                                                                  },
                                                                  4,
                                                            ],
                                                      },
                                                      null,
                                                ],
                                          },
                                          avgCodingJudgeScore: {
                                                $cond: [
                                                      { $gt: ["$codingJudgeCount", 0] },
                                                      {
                                                            $round: [
                                                                  {
                                                                        $divide: [
                                                                              "$codingJudgeSum",
                                                                              "$codingJudgeCount",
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
                              { $sort: { winRate: -1, avgScore: -1, model: 1 } },
                        ],

                        codingStats: [
                              { $match: { mode: "coding" } },
                              {
                                    $project: {
                                          model_1: 1,
                                          model_2: 1,
                                          passRate1: "$s1CodingPassRate",
                                          passRate2: "$s2CodingPassRate",
                                          edgeRate1: "$s1CodingEdgePassRate",
                                          edgeRate2: "$s2CodingEdgePassRate",
                                          judgeScore1: "$s1CodingJudgeScore",
                                          judgeScore2: "$s2CodingJudgeScore",
                                          sbRuntime1: "$codingEval.sandbox.solution_1.avgRuntimeMs",
                                          sbRuntime2: "$codingEval.sandbox.solution_2.avgRuntimeMs",
                                          suspicious1: {
                                                $eq: [
                                                      "$codingEval.audit.solution_1_suspicious_pass",
                                                      true,
                                                ],
                                          },
                                          suspicious2: {
                                                $eq: [
                                                      "$codingEval.audit.solution_2_suspicious_pass",
                                                      true,
                                                ],
                                          },
                                          leakDetected: {
                                                $eq: ["$codingEval.audit.solution_leak_detected", true],
                                          },
                                    },
                              },
                              {
                                    $project: {
                                          runPassAvg: targetModelLower
                                                ? {
                                                      $cond: [
                                                            {
                                                                  $eq: [
                                                                        { $toLower: "$model_1" },
                                                                        targetModelLower,
                                                                  ],
                                                            },
                                                            "$passRate1",
                                                            "$passRate2",
                                                      ],
                                                }
                                                : {
                                                      $avg: {
                                                            $filter: {
                                                                  input: ["$passRate1", "$passRate2"],
                                                                  as: "x",
                                                                  cond: { $ne: ["$$x", null] },
                                                            },
                                                      },
                                                },
                                          runEdgeAvg: targetModelLower
                                                ? {
                                                      $cond: [
                                                            {
                                                                  $eq: [
                                                                        { $toLower: "$model_1" },
                                                                        targetModelLower,
                                                                  ],
                                                            },
                                                            "$edgeRate1",
                                                            "$edgeRate2",
                                                      ],
                                                }
                                                : {
                                                      $avg: {
                                                            $filter: {
                                                                  input: ["$edgeRate1", "$edgeRate2"],
                                                                  as: "x",
                                                                  cond: { $ne: ["$$x", null] },
                                                            },
                                                      },
                                                },
                                          runJudgeAvg: targetModelLower
                                                ? {
                                                      $cond: [
                                                            {
                                                                  $eq: [
                                                                        { $toLower: "$model_1" },
                                                                        targetModelLower,
                                                                  ],
                                                            },
                                                            "$judgeScore1",
                                                            "$judgeScore2",
                                                      ],
                                                }
                                                : {
                                                      $avg: {
                                                            $filter: {
                                                                  input: ["$judgeScore1", "$judgeScore2"],
                                                                  as: "x",
                                                                  cond: { $ne: ["$$x", null] },
                                                            },
                                                      },
                                                },
                                          runRuntimeAvg: targetModelLower
                                                ? {
                                                      $cond: [
                                                            {
                                                                  $eq: [
                                                                        { $toLower: "$model_1" },
                                                                        targetModelLower,
                                                                  ],
                                                            },
                                                            "$sbRuntime1",
                                                            "$sbRuntime2",
                                                      ],
                                                }
                                                : {
                                                      $avg: {
                                                            $filter: {
                                                                  input: ["$sbRuntime1", "$sbRuntime2"],
                                                                  as: "x",
                                                                  cond: { $ne: ["$$x", null] },
                                                            },
                                                      },
                                                },
                                          suspiciousAny: targetModelLower
                                                ? {
                                                      $cond: [
                                                            {
                                                                  $eq: [
                                                                        { $toLower: "$model_1" },
                                                                        targetModelLower,
                                                                  ],
                                                            },
                                                            "$suspicious1",
                                                            "$suspicious2",
                                                      ],
                                                }
                                                : { $or: ["$suspicious1", "$suspicious2"] },
                                          leakDetected: 1,
                                    },
                              },
                              {
                                    $group: {
                                          _id: null,
                                          codingRunsCount: { $sum: 1 },
                                          avgPassRate: { $avg: "$runPassAvg" },
                                          avgEdgeCasePassRate: { $avg: "$runEdgeAvg" },
                                          avgCodingJudgeScore: { $avg: "$runJudgeAvg" },
                                          avgSandboxRuntimeMs: { $avg: "$runRuntimeAvg" },
                                          suspiciousPassRuns: {
                                                $sum: { $cond: ["$suspiciousAny", 1, 0] },
                                          },
                                          leakDetectedRuns: {
                                                $sum: { $cond: ["$leakDetected", 1, 0] },
                                          },
                                    },
                              },
                              {
                                    $project: {
                                          _id: 0,
                                          codingRunsCount: 1,
                                          avgPassRate: {
                                                $cond: [
                                                      { $ne: ["$avgPassRate", null] },
                                                      { $round: ["$avgPassRate", 4] },
                                                      null,
                                                ],
                                          },
                                          avgEdgeCasePassRate: {
                                                $cond: [
                                                      { $ne: ["$avgEdgeCasePassRate", null] },
                                                      { $round: ["$avgEdgeCasePassRate", 4] },
                                                      null,
                                                ],
                                          },
                                          avgCodingJudgeScore: {
                                                $cond: [
                                                      { $ne: ["$avgCodingJudgeScore", null] },
                                                      { $round: ["$avgCodingJudgeScore", 2] },
                                                      null,
                                                ],
                                          },
                                          avgSandboxRuntimeMs: {
                                                $cond: [
                                                      { $ne: ["$avgSandboxRuntimeMs", null] },
                                                      { $round: ["$avgSandboxRuntimeMs", 0] },
                                                      null,
                                                ],
                                          },
                                          suspiciousPassRuns: 1,
                                          leakDetectedRuns: 1,
                                    },
                              },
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

      const [codingEloSection, activityHeatmap] = await Promise.all([
            computeCodingEloFromRuns(eloScopeFilter, targetModel),
            scope === "user" && userObjectId
                  ? computeUserActivityHeatmap(userObjectId, 365)
                  : Promise.resolve(null),
      ]);

      const eloByModel = new Map<string, number>();
      for (const entry of codingEloSection.leaderboard) {
            eloByModel.set(entry.model.toLowerCase(), entry.elo);
      }

      const rawMatrix = (facetOutput?.modelMatrix ?? []) as Array<
            Omit<ModelMatrixEntry, "codingElo">
      >;
      const modelMatrix: ModelMatrixEntry[] = rawMatrix.map((row) => ({
            ...row,
            codingElo: eloByModel.get(row.model.toLowerCase()) ?? null,
      }));

      const totalRunsAnalyzed = facetOutput?.totalRuns?.[0]?.count ?? 0;
      const biasDoc = facetOutput?.positionBias?.[0];
      const verbDoc = facetOutput?.verbosityStats?.[0];
      const stabilityDoc = facetOutput?.scenarioStability?.[0];
      const codingDoc = facetOutput?.codingStats?.[0];

      return {
            scope,
            totalRunsAnalyzed,
            modelMatrix,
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
            codingStats: {
                  codingRunsCount: codingDoc?.codingRunsCount ?? 0,
                  avgPassRate: codingDoc?.avgPassRate ?? null,
                  avgEdgeCasePassRate: codingDoc?.avgEdgeCasePassRate ?? null,
                  avgCodingJudgeScore: codingDoc?.avgCodingJudgeScore ?? null,
                  avgSandboxRuntimeMs: codingDoc?.avgSandboxRuntimeMs ?? null,
                  suspiciousPassRuns: codingDoc?.suspiciousPassRuns ?? 0,
                  leakDetectedRuns: codingDoc?.leakDetectedRuns ?? 0,
            },
            codingElo: codingEloSection,
            activityHeatmap,
      };
}

export async function listBattleRuns(req: Request, res: Response): Promise<void> {
      try {
            const {
                  scope = "global",
                  mode,
                  isBenchmark,
                  model_1,
                  model_2,
                  scenarioId,
                  limit = "50",
                  page = "1",
            } = req.query;

            const normalizedScope = scope === "user" ? "user" : "global";
            const filter: Record<string, unknown> = {
                  status: { $ne: "streaming" },
            };

            if (normalizedScope === "user") {
                  const userObjectId = toUserObjectId(req.user?.id);
                  if (!userObjectId) {
                        res.status(401).json({
                              success: false,
                              message: "Authentication required for user scope",
                        });
                        return;
                  }
                  filter.userId = userObjectId;
            }

            if (typeof mode === "string" && mode) filter.mode = mode;
            if (typeof isBenchmark === "string" && isBenchmark !== "") {
                  filter["runMetadata.isBenchmark"] = isBenchmark === "true";
            }
            if (typeof model_1 === "string" && model_1) {
                  filter.model_1 = buildCaseInsensitiveExactRegex(model_1.trim());
            }
            if (typeof model_2 === "string" && model_2) {
                  filter.model_2 = buildCaseInsensitiveExactRegex(model_2.trim());
            }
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
                  scope: normalizedScope,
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
            const { scope = "global", mode, includeNonBenchmark, model } = req.query;
            const normalizedScope = scope === "user" ? "user" : "global";
            const targetModel = typeof model === "string" && model.trim() ? model.trim() : null;

            let userObjectId: mongoose.Types.ObjectId | null = null;
            if (normalizedScope === "user") {
                  userObjectId = toUserObjectId(req.user?.id);
                  if (!userObjectId) {
                        res.status(401).json({
                              success: false,
                              message: "Authentication required for user analytics scope",
                        });
                        return;
                  }
            }

            const eloScopeFilter: Record<string, unknown> = {};
            if (normalizedScope === "user" && userObjectId) {
                  eloScopeFilter.userId = userObjectId;
            }
            if (includeNonBenchmark !== "true") {
                  eloScopeFilter["runMetadata.isBenchmark"] = true;
            }
            if (typeof mode === "string" && mode) {
                  eloScopeFilter.mode = mode;
            }

            const filter: Record<string, unknown> = { ...eloScopeFilter };
            if (targetModel) {
                  const modelRegex = buildCaseInsensitiveExactRegex(targetModel);
                  filter.$or = [{ model_1: modelRegex }, { model_2: modelRegex }];
            }

            const analytics = await runAnalyticsPipeline(
                  filter,
                  eloScopeFilter,
                  normalizedScope,
                  userObjectId,
                  targetModel
            );

            res.json({
                  success: true,
                  scope: normalizedScope,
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

            const swapGroupId = String(run.runMetadata?.swapGroupId ?? "").trim();
            const swapRuns = swapGroupId
                  ? await BattleRun.find({ "runMetadata.swapGroupId": swapGroupId })
                          .sort({ "runMetadata.positionSwapped": 1, createdAt: 1 })
                          .limit(2)
                          .lean()
                  : [run];

            res.json({ success: true, data: run, swapRuns });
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