import { describe, expect, it } from "vitest";
import { resolveModelId } from "../modelResolver";
import type { LlmCatalogItem } from "@/types/analytics.types";

const MOCK_CATALOG: LlmCatalogItem[] = [
  { id: "groq-gpt-oss-20b", name: "GPT-OSS 20B", provider: "groq" },
  { id: "groq-gpt-oss-120b", name: "GPT-OSS 120B", provider: "groq" },
  { id: "cohere", name: "Cohere", provider: "cohere" },
  {
    id: "openrouter-model-3",
    name: "NVIDIA: Nemotron 3.5 Super VL",
    provider: "openrouter",
  },
];

describe("resolveModelId", () => {
  it("resolves saved display names to catalog IDs when catalog is loaded", () => {
    expect(resolveModelId("Cohere", MOCK_CATALOG)).toBe("cohere");
    expect(
      resolveModelId("NVIDIA: Nemotron 3.5 Super VL", MOCK_CATALOG)
    ).toBe("openrouter-model-3");
    expect(resolveModelId("GPT-OSS 120B", MOCK_CATALOG)).toBe(
      "groq-gpt-oss-120b"
    );
  });

  it("preserves exact catalog IDs", () => {
    expect(resolveModelId("cohere", MOCK_CATALOG)).toBe("cohere");
    expect(resolveModelId("openrouter-model-3", MOCK_CATALOG)).toBe(
      "openrouter-model-3"
    );
  });

  it("resolves known display names even before catalog finishes loading", () => {
    expect(resolveModelId("Cohere")).toBe("cohere");
    expect(resolveModelId("LiquidAI LFM3-1.7B")).toBe("openrouter-model-1");
    expect(resolveModelId("GPT-OSS 20B")).toBe("groq-gpt-oss-20b");
  });

  it("handles empty or nullish inputs safely", () => {
    expect(resolveModelId(null, MOCK_CATALOG)).toBe("");
    expect(resolveModelId(undefined, MOCK_CATALOG)).toBe("");
    expect(resolveModelId("   ", MOCK_CATALOG)).toBe("");
  });
});
