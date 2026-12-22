import { describe, expect, it } from "vitest";
import {
  countCitedSources,
  formatJudgeOrDash,
  formatRateOrDash,
  resolvePositionSwapWinner,
  validateCodingJson,
} from "../arenaRunService";
import type { ArenaLegResult } from "@/types/arena.types";

function makeLeg(
  _legIndex: 1 | 2,
  leftId: string,
  rightId: string,
  winnerModelId: string | null,
  leftScore: number | null,
  rightScore: number | null,
  status: "completed" | "failed" = "completed"
): Pick<ArenaLegResult, "status" | "winnerModelId" | "leftModel" | "rightModel"> {
  return {
    status,
    winnerModelId,
    leftModel: {
      modelId: leftId,
      modelName: leftId,
      rawText: "",
      codeText: "",
      generationTimeMs: null,
      charLength: 0,
      passedCount: null,
      totalCount: null,
      edgePassedCount: null,
      edgeTotalCount: null,
      passRate: null,
      edgeCasePassRate: null,
      judgeScore: leftScore,
      sandboxRuntimeMs: null,
      reasoningText: "",
      caseResults: [],
      sourcesCount: null,
    },
    rightModel: {
      modelId: rightId,
      modelName: rightId,
      rawText: "",
      codeText: "",
      generationTimeMs: null,
      charLength: 0,
      passedCount: null,
      totalCount: null,
      edgePassedCount: null,
      edgeTotalCount: null,
      passRate: null,
      edgeCasePassRate: null,
      judgeScore: rightScore,
      sandboxRuntimeMs: null,
      reasoningText: "",
      caseResults: [],
      sourcesCount: null,
    },
  };
}

describe("resolvePositionSwapWinner", () => {
  it("matches winner by model ID across swapped legs (won_both)", () => {
    const leg1 = makeLeg(1, "model-a", "model-b", "model-a", 9.0, 7.5);
    const leg2 = makeLeg(2, "model-b", "model-a", "model-a", 7.6, 8.9);

    const res = resolvePositionSwapWinner({
      modelAId: "model-a",
      modelBId: "model-b",
      leg1,
      leg2,
    });

    expect(res.overallWinnerModelId).toBe("model-a");
    expect(res.swapSummary).toBe("won_both");
  });

  it("breaks split decisions by summing judge scores by model ID", () => {
    const leg1 = makeLeg(1, "model-a", "model-b", "model-a", 9.2, 7.0);
    const leg2 = makeLeg(2, "model-b", "model-a", "model-b", 8.1, 7.8);

    const res = resolvePositionSwapWinner({
      modelAId: "model-a",
      modelBId: "model-b",
      leg1,
      leg2,
    });

    // model-a: 9.2 + 7.8 = 17.0 vs model-b: 7.0 + 8.1 = 15.1
    expect(res.overallWinnerModelId).toBe("model-a");
    expect(res.swapSummary).toBe("split_decision");
  });

  it("handles one failed leg cleanly", () => {
    const leg1 = makeLeg(1, "model-a", "model-b", "model-a", 8.9, 8.1);
    const leg2 = makeLeg(2, "model-b", "model-a", null, null, null, "failed");

    const res = resolvePositionSwapWinner({
      modelAId: "model-a",
      modelBId: "model-b",
      leg1,
      leg2,
    });

    expect(res.overallWinnerModelId).toBe("model-a");
    expect(res.swapSummary).toBe("one_failed");
  });
});

describe("validateCodingJson", () => {
  it("rejects malformed JSON and missing testCases", () => {
    expect(validateCodingJson("{bad json").valid).toBe(false);
    const missingCases = validateCodingJson(
      JSON.stringify({ title: "Test", prompt: "Solve", testCases: [] })
    );
    expect(missingCases.valid).toBe(false);
    expect(missingCases.errors[0]).toContain("non-empty array");
  });

  it("accepts valid problem JSON", () => {
    const valid = validateCodingJson(
      JSON.stringify({
        title: "Two Sum",
        prompt: "Find pair",
        testCases: [{ id: "1", input: "[1,2], 3", expectedOutput: "[0,1]", isEdgeCase: false, source: "provided" }],
      })
    );
    expect(valid.valid).toBe(true);
    expect(valid.errors).toHaveLength(0);
  });
});

describe("missing value formatters", () => {
  it("renders em-dash for null, undefined, and NaN", () => {
    expect(formatRateOrDash(null)).toBe("—");
    expect(formatRateOrDash(undefined)).toBe("—");
    expect(formatRateOrDash(Number.NaN)).toBe("—");
    expect(formatRateOrDash(0.75)).toBe("0.75");

    expect(formatJudgeOrDash(null)).toBe("—");
    expect(formatJudgeOrDash(Number.NaN)).toBe("—");
    expect(formatJudgeOrDash(9.1)).toBe("9.1 / 10");
  });
});

describe("countCitedSources", () => {
  it("counts unique [n] citations and URLs and returns null when absent", () => {
    expect(countCitedSources("Plain response without sources.")).toBeNull();
    expect(
      countCitedSources("See [1] and [2], plus [1] again and https://example.com.")
    ).toBe(3);
  });
});
