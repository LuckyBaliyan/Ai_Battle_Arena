import { BattleRun } from "../../models/db/battleRun.model.js";
import { ModelCodingElo } from "../../models/db/codingElo.model.js";
import {
      buildCodingEloLeaderboardAndMatrix,
      type CodingEloEntry,
      type CodingEloMatchRecord,
      type CodingEloMatrixCell,
      INITIAL_CODING_ELO,
} from "./codingElo.service.js";
import type { SandboxExecutionReport, SolverKey } from "../../models/types/coding.types.js";

export interface SyncCodingEloOptions {
      benchmarkOnly?: boolean;
}

export interface SyncCodingEloResult {
      syncedCount: number;
      runsProcessed: number;
      benchmarkOnly: boolean;
      leaderboard: CodingEloEntry[];
      matrix: CodingEloMatrixCell[];
}

function toSandboxReport(
      rawSandbox: Partial<SandboxExecutionReport> | undefined,
      solverKey: SolverKey,
      fallbackPassRate: number,
      fallbackEdgeRate: number,
      fallbackSuspicious: boolean
): SandboxExecutionReport {
      const passRate =
            typeof rawSandbox?.passRate === "number" ? rawSandbox.passRate : fallbackPassRate;
      const edgeCasePassRate =
            typeof rawSandbox?.edgeCasePassRate === "number"
                  ? rawSandbox.edgeCasePassRate
                  : fallbackEdgeRate;
      const suspiciousPass =
            typeof rawSandbox?.suspiciousPass === "boolean"
                  ? rawSandbox.suspiciousPass
                  : fallbackSuspicious;

      const totalCount =
            typeof rawSandbox?.totalCount === "number" ? rawSandbox.totalCount : 10;
      const passedCount =
            typeof rawSandbox?.passedCount === "number"
                  ? rawSandbox.passedCount
                  : Math.round(passRate * totalCount);

      return {
            solverKey,
            allPassed:
                  typeof rawSandbox?.allPassed === "boolean"
                        ? rawSandbox.allPassed
                        : passRate === 1 && edgeCasePassRate === 1,
            passedCount,
            totalCount,
            passRate,
            edgeCasesPassed:
                  typeof rawSandbox?.edgeCasesPassed === "number" ? rawSandbox.edgeCasesPassed : 0,
            edgeCasesTotal:
                  typeof rawSandbox?.edgeCasesTotal === "number" ? rawSandbox.edgeCasesTotal : 0,
            edgeCasePassRate,
            maxRuntimeMs:
                  typeof rawSandbox?.maxRuntimeMs === "number" ? rawSandbox.maxRuntimeMs : 0,
            avgRuntimeMs:
                  typeof rawSandbox?.avgRuntimeMs === "number" ? rawSandbox.avgRuntimeMs : 0,
            peakMemoryKb: rawSandbox?.peakMemoryKb,
            oracleAgrees: rawSandbox?.oracleAgrees,
            suspiciousPass,
            suspiciousReasons: Array.isArray(rawSandbox?.suspiciousReasons)
                  ? rawSandbox.suspiciousReasons
                  : [],
            caseResults: Array.isArray(rawSandbox?.caseResults) ? rawSandbox.caseResults : [],
      };
}

function mapRunToMatchRecord(run: Record<string, any>): CodingEloMatchRecord | null {
      if (!run.model_1 || !run.model_2) return null;

      const codingEval = run.codingEval ?? {};
      const sandbox = codingEval.sandbox ?? {};
      const edgeMap = codingEval.edge_case_pass_rate ?? {};
      const audit = codingEval.audit ?? {};

      const s1Pass =
            typeof codingEval.solution_1_pass_rate === "number"
                  ? codingEval.solution_1_pass_rate
                  : 0;
      const s2Pass =
            typeof codingEval.solution_2_pass_rate === "number"
                  ? codingEval.solution_2_pass_rate
                  : 0;

      const s1Edge =
            typeof edgeMap.solution_1 === "number" ? edgeMap.solution_1 : s1Pass;
      const s2Edge =
            typeof edgeMap.solution_2 === "number" ? edgeMap.solution_2 : s2Pass;

      const sandbox_1 = toSandboxReport(
            sandbox.solution_1,
            "solution_1",
            s1Pass,
            s1Edge,
            Boolean(sandbox.solution_1?.suspiciousPass ?? audit.solution_1_suspicious_pass)
      );

      const sandbox_2 = toSandboxReport(
            sandbox.solution_2,
            "solution_2",
            s2Pass,
            s2Edge,
            Boolean(sandbox.solution_2?.suspiciousPass ?? audit.solution_2_suspicious_pass)
      );

      const judgeWinner: SolverKey | undefined =
            codingEval.winner === "solution_1" || codingEval.winner === "solution_2"
                  ? codingEval.winner
                  : undefined;

      return {
            model_1: String(run.model_1),
            model_2: String(run.model_2),
            sandbox_1,
            sandbox_2,
            judgeWinner,
      };
}

export async function syncCodingEloFromRuns(
      options: SyncCodingEloOptions = {}
): Promise<SyncCodingEloResult> {
      const benchmarkOnly = options.benchmarkOnly ?? true;

      const query: Record<string, unknown> = {
            mode: "coding",
            status: "completed",
      };

      if (benchmarkOnly) {
            query["runMetadata.isBenchmark"] = true;
      }

      const runs = await BattleRun.find(query)
            .sort({ createdAt: 1, _id: 1 })
            .lean();

      const matchRecords: CodingEloMatchRecord[] = [];
      const latestMetaByModel = new Map<
            string,
            { lastRunId?: string; lastScenarioId?: string }
      >();

      for (const run of runs as Record<string, any>[]) {
            const mapped = mapRunToMatchRecord(run);
            if (!mapped) continue;
            matchRecords.push(mapped);

            const runId = run.runId ? String(run.runId) : String(run._id);
            const scenarioId =
                  run.runMetadata?.scenarioId || run.problem?.scenarioId || undefined;

            for (const modelName of [mapped.model_1, mapped.model_2]) {
                  latestMetaByModel.set(modelName, {
                        lastRunId: runId,
                        lastScenarioId: scenarioId,
                  });
            }
      }

      const { leaderboard, matrix } = buildCodingEloLeaderboardAndMatrix(matchRecords);

      const modelNames = leaderboard.map((entry) => entry.model);
      const existingDocs = await ModelCodingElo.find({
            model: { $in: modelNames },
      })
            .select("model peakRating")
            .lean();

      const existingPeakMap = new Map<string, number>();
      for (const doc of existingDocs) {
            existingPeakMap.set(doc.model, doc.peakRating ?? INITIAL_CODING_ELO);
      }

      const now = new Date();
      const operations = leaderboard.map((entry) => {
            const prevPeak = existingPeakMap.get(entry.model) ?? INITIAL_CODING_ELO;
            const nextPeak = Math.max(prevPeak, entry.elo, INITIAL_CODING_ELO);
            const meta = latestMetaByModel.get(entry.model) ?? {};

            return {
                  updateOne: {
                        filter: { model: entry.model },
                        update: {
                              $set: {
                                    model: entry.model,
                                    rating: entry.elo,
                                    peakRating: nextPeak,
                                    matchesPlayed: entry.matches,
                                    wins: entry.wins,
                                    losses: entry.losses,
                                    draws: entry.draws,
                                    lastRunId: meta.lastRunId,
                                    lastScenarioId: meta.lastScenarioId,
                                    updatedAt: now,
                              },
                              $setOnInsert: {
                                    createdAt: now,
                              },
                        },
                        upsert: true,
                  },
            };
      });

      if (operations.length > 0) {
            await ModelCodingElo.bulkWrite(operations, { ordered: false });
      }

      return {
            syncedCount: operations.length,
            runsProcessed: matchRecords.length,
            benchmarkOnly,
            leaderboard,
            matrix,
      };
}

/**
 * Call this right after a BattleRun is saved/updated with status === "completed".
 * Automatically syncs ModelCodingElo without blocking or failing the battle flow.
 */
export async function afterCodingBattleCompleted(savedRun: {
      mode?: string;
      status?: string;
      runMetadata?: { isBenchmark?: boolean };
}): Promise<void> {
      if (savedRun?.mode !== "coding" || savedRun?.status !== "completed") {
            return;
      }

      const isBenchmark = Boolean(savedRun.runMetadata?.isBenchmark);

      try {
            // Benchmark run ho toh benchmark snapshot sync hoga; non-benchmark ho toh full coding runs sync honge
            await syncCodingEloFromRuns({ benchmarkOnly: isBenchmark });
      } catch (error) {
            console.error("[Auto CodingElo Sync Error]:", error);
      }
}