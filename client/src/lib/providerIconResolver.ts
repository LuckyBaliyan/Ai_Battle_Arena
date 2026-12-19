import type { LlmCatalogItem } from "@/types/analytics.types";

export type ProviderIconKey =
  | "groq"
  | "google"
  | "cohere"
  | "openrouter"
  | "nvidia"
  | "openai"
  | "anthropic"
  | "deepseek"
  | "mistral"
  | "meta"
  | "qwen"
  | "liquidai"
  | "ernie"
  | "particle"
  | "placeholder";

export interface ResolveProviderIconInput {
  modelName?: string | null;
  modelId?: string | null;
  provider?: string | null;
  registryEntry?: LlmCatalogItem | null;
  catalog?: LlmCatalogItem[];
}

export interface ResolvedProviderIcon {
  key: ProviderIconKey;
  label: string;
  monogram: string;
}

const VENDOR_RULES: Array<{
  key: Exclude<ProviderIconKey, "placeholder">;
  label: string;
  patterns: RegExp[];
}> = [
  {
    key: "nvidia",
    label: "NVIDIA",
    patterns: [/^nvidia\b/i, /\bnemotron\b/i, /\bnvidia\//i],
  },
  {
    key: "liquidai",
    label: "LiquidAI",
    patterns: [/^liquid(ai)?\b/i, /\blfm\d/i, /\bliquid\//i],
  },
  {
    key: "particle",
    label: "Particle AI",
    patterns: [/^particle\b/i, /\bparticle-?\d/i],
  },
  {
    key: "ernie",
    label: "ERNIE",
    patterns: [/^ernie\b/i, /^baidu\b/i, /\bbaidu\//i],
  },
  {
    key: "cohere",
    label: "Cohere",
    patterns: [/^cohere\b/i, /\bcommand-?(r|a)\b/i, /\bcohere\//i],
  },
  {
    key: "google",
    label: "Google",
    patterns: [/^google\b/i, /\bgemini\b/i, /\bgemma\b/i, /\bgoogle\//i],
  },
  {
    key: "anthropic",
    label: "Anthropic",
    patterns: [/^anthropic\b/i, /\bclaude\b/i, /\banthropic\//i],
  },
  {
    key: "deepseek",
    label: "DeepSeek",
    patterns: [/^deepseek\b/i, /\bdeepseek\//i],
  },
  {
    key: "mistral",
    label: "Mistral",
    patterns: [/^mistral(ai)?\b/i, /\bmixtral\b/i, /\bcodestral\b/i],
  },
  {
    key: "meta",
    label: "Meta",
    patterns: [/^meta(-llama)?\b/i, /\bllama-?\d/i],
  },
  {
    key: "qwen",
    label: "Qwen",
    patterns: [/^qwen\b/i, /\balibaba\b/i],
  },
  {
    key: "groq",
    label: "Groq",
    patterns: [/^groq\b/i, /\bgroq-gpt-oss\b/i, /\bgpt-oss\b/i],
  },
  {
    key: "openai",
    label: "OpenAI",
    patterns: [/^openai\b/i, /\bgpt-\d/i, /\bo[134]-/i],
  },
  {
    key: "openrouter",
    label: "OpenRouter",
    patterns: [/^openrouter\b/i],
  },
];

// Finds a matching catalog entry by exact ID or display name (case-insensitive).
function findRegistryEntry(
  input: ResolveProviderIconInput
): LlmCatalogItem | null {
  if (input.registryEntry) return input.registryEntry;
  if (!input.catalog || input.catalog.length === 0) return null;

  const candidates = [input.modelId, input.modelName]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim().toLowerCase());

  if (candidates.length === 0) return null;

  return (
    input.catalog.find(
      (entry) =>
        candidates.includes(entry.id.trim().toLowerCase()) ||
        candidates.includes(entry.name.trim().toLowerCase())
    ) ?? null
  );
}

// Extracts normalized candidate tokens (slash vendor, colon vendor, and full string) for matching.
function extractCandidateTokens(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const tokens = [trimmed];
  if (trimmed.includes("/")) {
    tokens.unshift(trimmed.split("/")[0].trim());
  }
  if (trimmed.includes(":")) {
    tokens.unshift(trimmed.split(":")[0].trim());
  }
  return tokens;
}

// Builds a deterministic two-character uppercase monogram for unknown provider fallback badges.
function buildMonogram(seed: string): string {
  const clean = seed.replace(/[^a-zA-Z0-9\s]/g, " ").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  if (words.length === 1 && words[0].length >= 2) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0]?.[0] ?? "AI").toUpperCase();
}

// Resolves a model or provider reference to a bundled provider SVG key or deterministic placeholder.
export function resolveModelProviderIcon(
  input: ResolveProviderIconInput
): ResolvedProviderIcon {
  const entry = findRegistryEntry(input);
  const searchPool = [
    ...(input.modelName ? extractCandidateTokens(input.modelName) : []),
    ...(input.modelId ? extractCandidateTokens(input.modelId) : []),
    ...(entry?.name ? extractCandidateTokens(entry.name) : []),
    ...(entry?.id ? extractCandidateTokens(entry.id) : []),
    ...(input.provider ? extractCandidateTokens(input.provider) : []),
    ...(entry?.provider ? extractCandidateTokens(entry.provider) : []),
  ];

  // Prioritize specific model/vendor matches before generic router names like OpenRouter.
  for (const token of searchPool) {
    for (const rule of VENDOR_RULES) {
      if (rule.key === "openrouter") continue;
      if (rule.patterns.some((re) => re.test(token))) {
        return {
          key: rule.key,
          label: rule.label,
          monogram: buildMonogram(rule.label),
        };
      }
    }
  }

  for (const token of searchPool) {
    const openRouterRule = VENDOR_RULES.find((r) => r.key === "openrouter");
    if (openRouterRule?.patterns.some((re) => re.test(token))) {
      return {
        key: "openrouter",
        label: "OpenRouter",
        monogram: "OR",
      };
    }
  }

  const fallbackLabel =
    entry?.provider ||
    input.provider ||
    input.modelName ||
    input.modelId ||
    "Model";

  return {
    key: "placeholder",
    label: fallbackLabel,
    monogram: buildMonogram(fallbackLabel),
  };
}
