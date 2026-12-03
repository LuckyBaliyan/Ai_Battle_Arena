import { SandboxExecutionReport, SolverKey } from "../../models/types/coding.types.js";

export const INITIAL_CODING_ELO = 1200;

export interface CodingEloEntry {
      model: string;
      elo: number;
      matches: number;
      wins: number;
      losses: number;
      draws: number;
      verifiedPasses: number;
      suspiciousPasses: number;
}

export interface CodingEloMatrixCell {
      rowModel: string;
      colModel: string;
      matches: number;
      rowWins: number;
      colWins: number;
      draws: number;
      rowWinRate: number; // 0 to 1
      eloDiff: number; // rowElo - colElo
}

export interface CodingEloMatchRecord {
      model_1: string;
      model_2: string;
      sandbox_1: SandboxExecutionReport;
      sandbox_2: SandboxExecutionReport;
      judgeWinner?: SolverKey;
}

export interface CodingEloPairUpdate {
      model_1: string;
      model_2: string;
      score1: number; // 1 = model_1 wins, 0.5 = draw/tie, 0 = model_2 wins
      score2: number;
      newElo1: number;
      newElo2: number;
      delta1: number;
      delta2: number;
}

export function getDynamicKFactor(matchesPlayed: number): number {
      if (matchesPlayed < 5) return 32;
      if (matchesPlayed < 20) return 24;
      return 16;
}

/**
 * Derives an objective match outcome (1, 0.5, or 0 for model_1) primarily
 * from verified pass rate, edge-case pass rate, and suspicious-pass audit.
 */
export function computeCodingMatchScore1(
      record: CodingEloMatchRecord
): { score1: number; score2: number } {
      const { sandbox_1, sandbox_2, judgeWinner } = record;

      const effectivePass1 = sandbox_1.suspiciousPass
            ? sandbox_1.passRate * 0.5
            : sandbox_1.passRate;
      const effectivePass2 = sandbox_2.suspiciousPass
            ? sandbox_2.passRate * 0.5
            : sandbox_2.passRate;

      const composite1 = effectivePass1 * 0.75 + sandbox_1.edgeCasePassRate * 0.25;
      const composite2 = effectivePass2 * 0.75 + sandbox_2.edgeCasePassRate * 0.25;

      if (Math.abs(composite1 - composite2) > 0.05) {
            const score1 = composite1 > composite2 ? 1 : 0;
            return { score1, score2: 1 - score1 };
      }

      if (sandbox_1.allPassed && sandbox_2.allPassed) {
            if (sandbox_1.suspiciousPass !== sandbox_2.suspiciousPass) {
                  const score1 = sandbox_2.suspiciousPass ? 1 : 0;
                  return { score1, score2: 1 - score1 };
            }
            return { score1: 0.5, score2: 0.5 };
      }

      if (sandbox_1.passedCount === 0 && sandbox_2.passedCount === 0) {
            return { score1: 0.5, score2: 0.5 };
      }

      if (judgeWinner === "solution_1") return { score1: 1, score2: 0 };
      if (judgeWinner === "solution_2") return { score1: 0, score2: 1 };
      return { score1: 0.5, score2: 0.5 };
}

export function applyEloMatchUpdate(params: {
      rating1: number;
      rating2: number;
      matches1: number;
      matches2: number;
      score1: number;
}): CodingEloPairUpdate & { score2: number } {
      const { rating1, rating2, matches1, matches2, score1 } = params;
      const clamped1 = Math.max(0, Math.min(1, score1));
      const score2 = 1 - clamped1;

      const expected1 = 1 / (1 + Math.pow(10, (rating2 - rating1) / 400));
      const expected2 = 1 - expected1;

      const k1 = getDynamicKFactor(matches1);
      const k2 = getDynamicKFactor(matches2);

      const newElo1 = Math.round((rating1 + k1 * (clamped1 - expected1)) * 100) / 100;
      const newElo2 = Math.round((rating2 + k2 * (score2 - expected2)) * 100) / 100;

      return {
            model_1: "",
            model_2: "",
            score1: clamped1,
            score2,
            newElo1,
            newElo2,
            delta1: Math.round((newElo1 - rating1) * 100) / 100,
            delta2: Math.round((newElo2 - rating2) * 100) / 100,
      };
}

/**
 * Computes leaderboard entries and an N x N pairwise Elo/win-rate matrix
 * from a sequence of coding battle records.
 */
export function buildCodingEloLeaderboardAndMatrix(
      records: CodingEloMatchRecord[]
): {
      leaderboard: CodingEloEntry[];
      matrix: CodingEloMatrixCell[];
} {
      const entries = new Map<string, CodingEloEntry>();

      const ensureEntry = (model: string): CodingEloEntry => {
            const existing = entries.get(model);
            if (existing) return existing;
            const created: CodingEloEntry = {
                  model,
                  elo: INITIAL_CODING_ELO,
                  matches: 0,
                  wins: 0,
                  losses: 0,
                  draws: 0,
                  verifiedPasses: 0,
                  suspiciousPasses: 0,
            };
            entries.set(model, created);
            return created;
      };

      const pairStats = new Map<
            string,
            { matches: number; winsA: number; winsB: number; draws: number }
      >();

      for (const rec of records) {
            const e1 = ensureEntry(rec.model_1);
            const e2 = ensureEntry(rec.model_2);

            const { score1, score2 } = computeCodingMatchScore1(rec);
            const updated = applyEloMatchUpdate({
                  rating1: e1.elo,
                  rating2: e2.elo,
                  matches1: e1.matches,
                  matches2: e2.matches,
                  score1,
            });

            e1.elo = updated.newElo1;
            e2.elo = updated.newElo2;
            e1.matches += 1;
            e2.matches += 1;

            if (score1 > 0.5) {
                  e1.wins += 1;
                  e2.losses += 1;
            } else if (score2 > 0.5) {
                  e2.wins += 1;
                  e1.losses += 1;
            } else {
                  e1.draws += 1;
                  e2.draws += 1;
            }

            if (rec.sandbox_1.allPassed && !rec.sandbox_1.suspiciousPass) {
                  e1.verifiedPasses += 1;
            } else if (rec.sandbox_1.suspiciousPass) {
                  e1.suspiciousPasses += 1;
            }

            if (rec.sandbox_2.allPassed && !rec.sandbox_2.suspiciousPass) {
                  e2.verifiedPasses += 1;
            } else if (rec.sandbox_2.suspiciousPass) {
                  e2.suspiciousPasses += 1;
            }

            const pairKey = `${rec.model_1}|||${rec.model_2}`;
            const prevPair = pairStats.get(pairKey) ?? {
                  matches: 0,
                  winsA: 0,
                  winsB: 0,
                  draws: 0,
            };
            prevPair.matches += 1;
            if (score1 > 0.5) prevPair.winsA += 1;
            else if (score2 > 0.5) prevPair.winsB += 1;
            else prevPair.draws += 1;
            pairStats.set(pairKey, prevPair);
      }

      const leaderboard = Array.from(entries.values()).sort((a, b) => b.elo - a.elo);
      const models = leaderboard.map((item) => item.model);
      const matrix: CodingEloMatrixCell[] = [];

      for (const rowModel of models) {
            const rowElo = entries.get(rowModel)?.elo ?? INITIAL_CODING_ELO;
            for (const colModel of models) {
                  if (rowModel === colModel) continue;

                  const direct = pairStats.get(`${rowModel}|||${colModel}`);
                  const reverse = pairStats.get(`${colModel}|||${rowModel}`);

                  const matches = (direct?.matches ?? 0) + (reverse?.matches ?? 0);
                  const rowWins = (direct?.winsA ?? 0) + (reverse?.winsB ?? 0);
                  const colWins = (direct?.winsB ?? 0) + (reverse?.winsA ?? 0);
                  const draws = (direct?.draws ?? 0) + (reverse?.draws ?? 0);
                  const colElo = entries.get(colModel)?.elo ?? INITIAL_CODING_ELO;

                  matrix.push({
                        rowModel,
                        colModel,
                        matches,
                        rowWins,
                        colWins,
                        draws,
                        rowWinRate: matches > 0 ? Number((rowWins / matches).toFixed(4)) : 0,
                        eloDiff: Math.round((rowElo - colElo) * 100) / 100,
                  });
            }
      }

      return { leaderboard, matrix };
}