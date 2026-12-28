import { describe, expect, it, vi } from "vitest";
import {
  countCitedSources,
  formatJudgeOrDash,
  formatRateOrDash,
  realArenaAdapter,
  resolvePositionSwapWinner,
  validateCodingJson,
} from "../arenaRunService";
import type {
  ArenaBattleSession,
  ArenaLegResult,
  ArenaPipelineStages,
  ArenaProblemSpec,
} from "@/types/arena.types";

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

function createSseStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
        await new Promise((r) => setTimeout(r, 5));
      }
      controller.close();
    },
  });
}

describe("realArenaAdapter progressive SSE streaming", () => {
  const dummyProblem: ArenaProblemSpec = {
    scenarioId: "std_test",
    title: "Test Scenario",
    language: "javascript",
    entrypoint: "solve",
    complexityHint: "",
    prompt: "Compare HTTP/2 vs HTTP/3",
    timeLimitMs: 2000,
    memoryLimitMb: 256,
    isBenchmark: false,
    testCases: [],
  };

  it("emits progressive token, judge, and pane-error updates before battle completion", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        createSseStream([
          'event: battle_started\ndata: {"runId":"r1"}\n\n',
          'event: token\ndata: {"solver":"solver1","delta":"Hello "}\n\n',
          'event: token\ndata: {"solver":"solver1","delta":"*world*"}\n\n',
          'event: solver_error\ndata: {"solver":"solver2","error":"timeout"}\n\n',
          'event: judge_token\ndata: {"delta":"Judge summary "}\n\n',
          "event: malformed\ndata: {not-valid-json\n\n",
          'event: done\ndata: {"runId":"r1","data":{"mode":"standard","solution_1":"Hello *world*","solution_2":"","generationTimeMs":{"solution_1":120,"solution_2":0},"judge_recommendation":{"winner":"solution_1","solution_1_score":9.2,"solution_2_score":0,"verdict":"Model A answered cleanly."}}}\n\n',
        ]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } }
      )
    );

    const updates: ArenaBattleSession[] = [];
    const stagesHistory: ArenaPipelineStages[] = [];
    const controller = new AbortController();

    const finalSession = await realArenaAdapter.runBattle({
      mode: "standard",
      modelAId: "model-a",
      modelBId: "model-b",
      judgeModel: "groq-gpt-oss-120b",
      problem: dummyProblem,
      promptText: dummyProblem.prompt,
      positionSwap: false,
      signal: controller.signal,
      onStagesChange: (s) => stagesHistory.push({ ...s }),
      onSessionUpdate: (s) => updates.push(s),
    });

    fetchSpy.mockRestore();

    // (a) Tokens appeared in Model A before battle completion
    expect(
      updates.some((u) => u.leg1.leftModel.rawText === "Hello *world*")
    ).toBe(true);
    // (b) Judge section unlocked mid-battle before final done
    expect(
      updates.some(
        (u) => u.leg1.verdict === "Judge summary " && u.leg1.status === "running"
      )
    ).toBe(true);
    // (d) Pane error surfaced on Model B without crashing Model A
    expect(
      updates.some(
        (u) =>
          u.leg1.rightModel.status === "error" &&
          u.leg1.rightModel.errorMessage === "timeout"
      )
    ).toBe(true);
    expect(finalSession.leg1.leftModel.judgeScore).toBe(9.2);
    expect(stagesHistory.at(-1)?.judgeAudit).toBe("done");
  });

  it("preserves Leg 1 state while streaming Leg 2 in Position-Swap mode", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          createSseStream([
            'event: done\ndata: {"runId":"r1","data":{"mode":"standard","solution_1":"Leg1 A","solution_2":"Leg1 B","generationTimeMs":{"solution_1":100,"solution_2":150},"judge_recommendation":{"winner":"solution_1","solution_1_score":9.0,"solution_2_score":7.0,"verdict":"A wins leg 1"}}}\n\n',
          ]),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          createSseStream([
            'event: token\ndata: {"solver":"solver1","delta":"Leg2 B streaming"}\n\n',
            'event: done\ndata: {"runId":"r2","data":{"mode":"standard","solution_1":"Leg2 B","solution_2":"Leg2 A","generationTimeMs":{"solution_1":140,"solution_2":110},"judge_recommendation":{"winner":"solution_2","solution_1_score":7.2,"solution_2_score":9.1,"verdict":"A wins leg 2"}}}\n\n',
          ]),
          { status: 200 }
        )
      );

    const updates: ArenaBattleSession[] = [];
    const controller = new AbortController();

    const finalSession = await realArenaAdapter.runBattle({
      mode: "standard",
      modelAId: "model-a",
      modelBId: "model-b",
      judgeModel: "groq-gpt-oss-120b",
      problem: dummyProblem,
      promptText: dummyProblem.prompt,
      positionSwap: true,
      signal: controller.signal,
      onStagesChange: () => {},
      onSessionUpdate: (s) => updates.push(s),
    });

    fetchSpy.mockRestore();

    const midLeg2 = updates.find(
      (u) =>
        u.leg2?.status === "running" &&
        u.leg2.leftModel.rawText === "Leg2 B streaming"
    );
    expect(midLeg2).toBeDefined();
    expect(midLeg2?.leg1.leftModel.rawText).toBe("Leg1 A");
    expect(midLeg2?.leg2?.leftModel.rawText).toBe("Leg2 B streaming");
    expect(finalSession.swapSummary).toBe("won_both");
    expect(finalSession.overallWinnerModelId).toBe("model-a");
  });
});
