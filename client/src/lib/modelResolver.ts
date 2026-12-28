import type {
  CodingEloLeaderboardItem,
  LlmCatalogItem,
  ModelMatrixItem,
} from "@/types/analytics.types";

const DEFAULT_MODEL_ALIASES: Record<string, string> = {
  "groq-gpt-oss-20b": "GPT-OSS 20B",
  "gpt-oss 20b": "GPT-OSS 20B",
  "groq-gpt-oss-120b": "GPT-OSS 120B",
  "gpt-oss 120b": "GPT-OSS 120B",
  cohere: "Cohere",
  gemini: "Gemini",
  "openrouter-model-1": "LiquidAI LFM3-1.7B",
  "liquidai lfm3-1.7b": "LiquidAI LFM3-1.7B",
  "openrouter-model-2": "Particle AI: Particle-1",
  "particle ai: particle-1": "Particle AI: Particle-1",
  "openrouter-model-3": "NVIDIA: Nemotron 3.5 Super VL",
  "nvidia: nemotron 3.5 super vl": "NVIDIA: Nemotron 3.5 Super VL",
  "openrouter-model-4": "ERNIE-5.5-Flash",
  "ernie-5.5-flash": "ERNIE-5.5-Flash",
  "openrouter-model-5": "INTELLECT-4",
  "intellect-4": "INTELLECT-4",
};

// Builds a case-insensitive lookup table mapping model IDs and names to canonical display names.
function buildAliasLookup(catalog?: LlmCatalogItem[]): Map<string, string> {
  const lookup = new Map<string, string>();
  for (const [key, canonical] of Object.entries(DEFAULT_MODEL_ALIASES)) {
    lookup.set(key.toLowerCase(), canonical);
  }
  if (catalog) {
    for (const entry of catalog) {
      if (entry.id && entry.name) {
        lookup.set(entry.id.trim().toLowerCase(), entry.name.trim());
      }
      if (entry.name) {
        lookup.set(entry.name.trim().toLowerCase(), entry.name.trim());
      }
    }
  }
  return lookup;
}

const DEFAULT_ID_BY_NAME: Record<string, string> = {
  "gpt-oss 20b": "groq-gpt-oss-20b",
  "groq-gpt-oss-20b": "groq-gpt-oss-20b",
  "gpt-oss 120b": "groq-gpt-oss-120b",
  "groq-gpt-oss-120b": "groq-gpt-oss-120b",
  cohere: "cohere",
  gemini: "gemini",
  "liquidai lfm3-1.7b": "openrouter-model-1",
  "openrouter-model-1": "openrouter-model-1",
  "particle ai: particle-1": "openrouter-model-2",
  "openrouter-model-2": "openrouter-model-2",
  "nvidia: nemotron 3.5 super vl": "openrouter-model-3",
  "openrouter-model-3": "openrouter-model-3",
  "ernie-5.5-flash": "openrouter-model-4",
  "openrouter-model-4": "openrouter-model-4",
  "intellect-4": "openrouter-model-5",
  "openrouter-model-5": "openrouter-model-5",
};

// Resolves a raw model ID or display name (e.g. from saved MongoDB BattleRun docs) to its canonical catalog ID.
export function resolveModelId(
  rawModel: string | null | undefined,
  catalog?: LlmCatalogItem[]
): string {
  if (!rawModel) return "";
  const trimmed = rawModel.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();

  if (catalog && catalog.length > 0) {
    const byId = catalog.find((entry) => entry.id.trim().toLowerCase() === lower);
    if (byId) return byId.id;

    const byName = catalog.find((entry) => entry.name.trim().toLowerCase() === lower);
    if (byName) return byName.id;
  }

  return DEFAULT_ID_BY_NAME[lower] ?? trimmed;
}

// Resolves a raw model ID or display name variant to its canonical display name from the models catalog.
export function resolveModelName(
  rawModel: string | null | undefined,
  catalog?: LlmCatalogItem[]
): string {
  if (!rawModel) return "—";
  const trimmed = rawModel.trim();
  if (!trimmed) return "—";
  const lookup = buildAliasLookup(catalog);
  return lookup.get(trimmed.toLowerCase()) ?? trimmed;
}

// Computes a weighted average across two nullable metrics, falling back cleanly when one side is null.
function mergeWeightedNullable(
  valA: number | null,
  weightA: number,
  valB: number | null,
  weightB: number
): number | null {
  if (valA === null && valB === null) return null;
  if (valA === null) return valB;
  if (valB === null) return valA;
  const totalWeight = weightA + weightB;
  if (totalWeight <= 0) return (valA + valB) / 2;
  return (valA * weightA + valB * valB_weight(weightB)) / totalWeight;
}

// Returns a non-negative numeric weight for weighted average calculations.
function valB_weight(weight: number): number {
  return Math.max(0, weight);
}

// Merges duplicate ModelMatrixItem entries that share the same canonical model name.
export function mergeModelMatrix(
  items: ModelMatrixItem[] | undefined,
  catalog?: LlmCatalogItem[]
): ModelMatrixItem[] {
  if (!items || items.length === 0) return [];
  const lookup = buildAliasLookup(catalog);
  const grouped = new Map<string, ModelMatrixItem>();

  for (const item of items) {
    const canonical =
      lookup.get(item.model.trim().toLowerCase()) ?? item.model.trim();
    const existing = grouped.get(canonical);

    if (!existing) {
      grouped.set(canonical, { ...item, model: canonical });
      continue;
    }

    const totalMatches = existing.matches + item.matches;
    const totalWins = existing.wins + item.wins;
    const totalCodingMatches = existing.codingMatches + item.codingMatches;
    const totalCodingWins = existing.codingWins + item.codingWins;

    const codingWeightA = existing.codingMatches || existing.matches || 1;
    const codingWeightB = item.codingMatches || item.matches || 1;

    grouped.set(canonical, {
      model: canonical,
      matches: totalMatches,
      wins: totalWins,
      winRate:
        totalMatches > 0
          ? (totalWins / totalMatches) * 100
          : (existing.winRate + item.winRate) / 2,
      codingMatches: totalCodingMatches,
      codingWins: totalCodingWins,
      codingWinRate:
        totalCodingMatches > 0
          ? (totalCodingWins / totalCodingMatches) * 100
          : (existing.codingWinRate + item.codingWinRate) / 2,
      avgScore: mergeWeightedNullable(
        existing.avgScore,
        existing.matches,
        item.avgScore,
        item.matches
      ),
      avgGenerationTimeMs:
        totalMatches > 0
          ? (existing.avgGenerationTimeMs * existing.matches +
              item.avgGenerationTimeMs * item.matches) /
            totalMatches
          : (existing.avgGenerationTimeMs + item.avgGenerationTimeMs) / 2,
      avgTotalTimeMs:
        totalMatches > 0
          ? (existing.avgTotalTimeMs * existing.matches +
              item.avgTotalTimeMs * item.matches) /
            totalMatches
          : (existing.avgTotalTimeMs + item.avgTotalTimeMs) / 2,
      avgPassRate: mergeWeightedNullable(
        existing.avgPassRate,
        codingWeightA,
        item.avgPassRate,
        codingWeightB
      ),
      avgEdgeCasePassRate: mergeWeightedNullable(
        existing.avgEdgeCasePassRate,
        codingWeightA,
        item.avgEdgeCasePassRate,
        codingWeightB
      ),
      avgCodingJudgeScore: mergeWeightedNullable(
        existing.avgCodingJudgeScore,
        codingWeightA,
        item.avgCodingJudgeScore,
        codingWeightB
      ),
      codingElo:
        existing.codingElo !== null && item.codingElo !== null
          ? Math.round(
              (existing.codingElo * codingWeightA +
                item.codingElo * codingWeightB) /
                (codingWeightA + codingWeightB)
            )
          : existing.codingElo ?? item.codingElo,
    });
  }

  return Array.from(grouped.values());
}

// Merges duplicate CodingEloLeaderboardItem entries that share the same canonical model name.
export function mergeCodingEloLeaderboard(
  items: CodingEloLeaderboardItem[] | undefined,
  catalog?: LlmCatalogItem[]
): CodingEloLeaderboardItem[] {
  if (!items || items.length === 0) return [];
  const lookup = buildAliasLookup(catalog);
  const grouped = new Map<string, CodingEloLeaderboardItem>();

  for (const item of items) {
    const canonical =
      lookup.get(item.model.trim().toLowerCase()) ?? item.model.trim();
    const existing = grouped.get(canonical);

    if (!existing) {
      grouped.set(canonical, { ...item, model: canonical });
      continue;
    }

    const totalMatches = existing.matches + item.matches;
    grouped.set(canonical, {
      model: canonical,
      matches: totalMatches,
      wins: existing.wins + item.wins,
      losses: existing.losses + item.losses,
      draws: existing.draws + item.draws,
      verifiedPasses: existing.verifiedPasses + item.verifiedPasses,
      suspiciousPasses: existing.suspiciousPasses + item.suspiciousPasses,
      elo:
        totalMatches > 0
          ? Math.round(
              (existing.elo * existing.matches + item.elo * item.matches) /
                totalMatches
            )
          : Math.round((existing.elo + item.elo) / 2),
    });
  }

  return Array.from(grouped.values()).sort((a, b) => b.elo - a.elo);
}
