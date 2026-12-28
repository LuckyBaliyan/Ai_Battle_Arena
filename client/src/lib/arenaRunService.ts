import type {
  ArenaBattleSession,
  ArenaLegResult,
  ArenaMode,
  ArenaPipelineStages,
  ArenaProblemSpec,
} from "@/types/arena.types";
import type { LlmCatalogItem } from "@/types/analytics.types";
import { resolveModelName } from "@/lib/modelResolver";

export interface RunBattleInput {
  mode: ArenaMode;
  modelAId: string;
  modelBId: string;
  judgeModel: string;
  problem: ArenaProblemSpec;
  promptText: string;
  positionSwap: boolean;
  catalog?: LlmCatalogItem[];
  signal: AbortSignal;
  onStagesChange: (stages: ArenaPipelineStages) => void;
  onLegCompleted?: (legIndex: 1 | 2, leg: ArenaLegResult) => void;
  onSessionUpdate?: (session: ArenaBattleSession) => void;
}

// Safely formats a nullable 0..1 rate or returns "—" without mixing scales.
export function formatRateOrDash(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return value.toFixed(2);
}

// Safely formats a nullable 0..10 judge score or returns "—".
export function formatJudgeOrDash(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return `${value.toFixed(1)} / 10`;
}

// Counts unique [n] citations or URLs in model output; returns null when none are present.
export function countCitedSources(text: string): number | null {
  if (!text || !text.trim()) return null;
  const bracketMatches = text.match(/\[\d+\]/g) ?? [];
  const urlMatches = text.match(/https?:\/\/[^\s)>\]]+/g) ?? [];
  const unique = new Set<string>([...bracketMatches, ...urlMatches]);
  return unique.size > 0 ? unique.size : null;
}

// Validates a raw JSON string into an ArenaProblemSpec, returning parsed spec or explicit errors.
export function validateCodingJson(rawJson: string): {
  valid: boolean;
  spec: ArenaProblemSpec | null;
  errors: string[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      valid: false,
      spec: null,
      errors: [err instanceof Error ? err.message : "Invalid JSON syntax."],
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      valid: false,
      spec: null,
      errors: ["JSON root must be an object."],
    };
  }

  const obj = parsed as Partial<ArenaProblemSpec>;
  const errors: string[] = [];

  if (!obj.title || typeof obj.title !== "string" || !obj.title.trim()) {
    errors.push("title is required.");
  }
  if (!obj.prompt || typeof obj.prompt !== "string" || !obj.prompt.trim()) {
    errors.push("prompt is required.");
  }
  if (!Array.isArray(obj.testCases) || obj.testCases.length === 0) {
    errors.push("testCases must be a non-empty array.");
  } else {
    obj.testCases.forEach((tc, idx) => {
      if (!tc || typeof tc !== "object") {
        errors.push(`testCases[${idx}] must be an object.`);
        return;
      }
      if (typeof tc.input !== "string" || !tc.input.trim()) {
        errors.push(`testCases[${idx}].input is required.`);
      }
      if (typeof tc.expectedOutput !== "string" || !tc.expectedOutput.trim()) {
        errors.push(`testCases[${idx}].expectedOutput is required.`);
      }
    });
  }

  if (errors.length > 0) {
    return { valid: false, spec: null, errors };
  }

  const normalizedSpec: ArenaProblemSpec = {
    scenarioId:
      typeof obj.scenarioId === "string" && obj.scenarioId.trim()
        ? obj.scenarioId.trim()
        : `custom_${Date.now().toString(36)}`,
    title: String(obj.title).trim(),
    language:
      obj.language === "python" ||
      obj.language === "typescript" ||
      obj.language === "java" ||
      obj.language === "cpp"
        ? obj.language
        : "javascript",
    entrypoint:
      typeof obj.entrypoint === "string" && obj.entrypoint.trim()
        ? obj.entrypoint.trim()
        : "solve",
    complexityHint:
      typeof obj.complexityHint === "string" ? obj.complexityHint : "",
    prompt: String(obj.prompt).trim(),
    timeLimitMs:
      typeof obj.timeLimitMs === "number" && obj.timeLimitMs >= 200
        ? obj.timeLimitMs
        : 3000,
    memoryLimitMb:
      typeof obj.memoryLimitMb === "number" && obj.memoryLimitMb >= 32
        ? obj.memoryLimitMb
        : 256,
    isBenchmark: Boolean(obj.isBenchmark),
    testCases: (obj.testCases ?? []).map((tc, idx) => ({
      id:
        typeof tc.id === "string" && tc.id.trim()
          ? tc.id.trim()
          : `tc_${idx + 1}`,
      input: String(tc.input),
      expectedOutput: String(tc.expectedOutput),
      isEdgeCase: Boolean(tc.isEdgeCase),
      source:
        tc.source === "generated" || tc.source === "adversarial"
          ? tc.source
          : tc.isEdgeCase
            ? "adversarial"
            : "provided",
    })),
  };

  return {
    valid: true,
    spec: normalizedSpec,
    errors: [],
  };
}

// Resolves the overall winner across Leg 1 and optional Leg 2 by matching model IDs, never left/right slots.
export function resolvePositionSwapWinner(params: {
  modelAId: string;
  modelBId: string;
  leg1: Pick<ArenaLegResult, "status" | "winnerModelId" | "leftModel" | "rightModel">;
  leg2?: Pick<ArenaLegResult, "status" | "winnerModelId" | "leftModel" | "rightModel">;
}): {
  overallWinnerModelId: string | null;
  swapSummary: ArenaBattleSession["swapSummary"];
} {
  const { modelAId, modelBId, leg1, leg2 } = params;

  if (!leg2 || leg2.status === "running") {
    return {
      overallWinnerModelId: leg1.status === "completed" ? leg1.winnerModelId : null,
      swapSummary: leg1.status === "failed" ? "one_failed" : "single_leg",
    };
  }

  if (leg1.status === "failed" && leg2.status === "failed") {
    return { overallWinnerModelId: null, swapSummary: "one_failed" };
  }

  if (leg1.status === "failed") {
    return { overallWinnerModelId: leg2.winnerModelId, swapSummary: "one_failed" };
  }

  if (leg2.status === "failed") {
    return { overallWinnerModelId: leg1.winnerModelId, swapSummary: "one_failed" };
  }

  if (leg1.winnerModelId && leg1.winnerModelId === leg2.winnerModelId) {
    return {
      overallWinnerModelId: leg1.winnerModelId,
      swapSummary: "won_both",
    };
  }

  // Split decision: sum judge scores by model ID across both legs.
  const scoreByModel = new Map<string, number>([
    [modelAId, 0],
    [modelBId, 0],
  ]);

  for (const leg of [leg1, leg2]) {
    for (const side of [leg.leftModel, leg.rightModel]) {
      if (side.judgeScore !== null && Number.isFinite(side.judgeScore)) {
        scoreByModel.set(
          side.modelId,
          (scoreByModel.get(side.modelId) ?? 0) + side.judgeScore
        );
      }
    }
  }

  const scoreA = scoreByModel.get(modelAId) ?? 0;
  const scoreB = scoreByModel.get(modelBId) ?? 0;

  return {
    overallWinnerModelId:
      scoreA > scoreB ? modelAId : scoreB > scoreA ? modelBId : null,
    swapSummary: "split_decision",
  };
}

// Formats a solution payload (plain string or 5-stage reasoning object) into readable markdown text.
function serializeArtifactText(value: unknown): string {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  const obj = value as Record<string, unknown>;
  if (typeof obj.code === "string" && obj.code.trim()) return obj.code;
  if (typeof obj.rawResponse === "string" && obj.rawResponse.trim()) {
    return obj.rawResponse;
  }
  const sections = [
    ["Understanding", obj.understanding],
    ["Approach", obj.approach],
    ["Reasoning", obj.reasoning],
    ["Verification", obj.verification],
    ["Final Answer", obj.final_answer],
  ].filter(([, v]) => typeof v === "string" && String(v).trim().length > 0);

  if (sections.length > 0) {
    return sections.map(([k, v]) => `### ${k}\n${String(v)}`).join("\n\n");
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

// Creates an initial streaming ArenaLegResult shell so both panes mount immediately on battle_started.
function createStreamingLeg(params: {
  legIndex: 1 | 2;
  positionSwapped: boolean;
  swapGroupId?: string;
  leftModelId: string;
  rightModelId: string;
  leftName: string;
  rightName: string;
  judgeModel: string;
}): ArenaLegResult {
  const emptyModel = (id: string, name: string) => ({
    modelId: id,
    modelName: name,
    status: "streaming" as const,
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
    judgeScore: null,
    verificationScore: null,
    sandboxRuntimeMs: null,
    reasoningText: "",
    caseResults: [],
    sourcesCount: null,
  });

  return {
    legIndex: params.legIndex,
    runId: null,
    status: "running",
    positionSwapped: params.positionSwapped,
    swapGroupId: params.swapGroupId,
    winnerModelId: null,
    verdict: "",
    judgeModel: params.judgeModel,
    suspiciousPasses: 0,
    leaksDetected: false,
    prepTimeMs: null,
    sandboxTimeMs: null,
    judgeTimeMs: null,
    totalTimeMs: null,
    criteria: [],
    leftModel: emptyModel(params.leftModelId, params.leftName),
    rightModel: emptyModel(params.rightModelId, params.rightName),
  };
}

// Executes a single SSE leg against /api/coding/stream or /api/battle/invoke with progressive updates.
async function executeSingleRealLeg(params: {
  legIndex: 1 | 2;
  positionSwapped: boolean;
  swapGroupId?: string;
  mode: ArenaMode;
  leftModelId: string;
  rightModelId: string;
  judgeModel: string;
  problem: ArenaProblemSpec;
  promptText: string;
  catalog?: LlmCatalogItem[];
  signal: AbortSignal;
  onStagesChange: (stages: ArenaPipelineStages) => void;
  onLegUpdate?: (leg: ArenaLegResult) => void;
}): Promise<ArenaLegResult> {
  const {
    legIndex,
    positionSwapped,
    swapGroupId,
    mode,
    leftModelId,
    rightModelId,
    judgeModel,
    problem,
    promptText,
    catalog,
    signal,
    onStagesChange,
    onLegUpdate,
  } = params;

  const token =
    typeof window !== "undefined"
      ? window.localStorage.getItem("codearena-token")
      : null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const endpoint =
    mode === "coding" ? "/api/coding/stream" : "/api/battle/invoke";

  const body =
    mode === "coding"
      ? {
          model_1: leftModelId,
          model_2: rightModelId,
          judgeModel,
          language: problem.language,
          scenarioId: problem.scenarioId,
          title: problem.title,
          difficulty: "unknown",
          category: "coding",
          isBenchmark: problem.isBenchmark,
          timeLimitMs: problem.timeLimitMs,
          memoryLimitMb: problem.memoryLimitMb,
          entrypoint: problem.entrypoint,
          prompt: problem.prompt,
          testCases: problem.testCases.map((tc) => ({
            id: tc.id,
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            isEdgeCase: Boolean(tc.isEdgeCase),
            source: tc.source ?? "provided",
          })),
          ...(swapGroupId ? { swapGroupId } : {}),
          ...(typeof positionSwapped === "boolean" ? { positionSwapped } : {}),
        }
      : {
          input: promptText,
          model1: leftModelId,
          model2: rightModelId,
          mode,
          scenarioId: problem.scenarioId || undefined,
          title: problem.title?.trim() || undefined,
          category: mode,
          isBenchmark: problem.isBenchmark,
          swapGroupId,
          positionSwapped,
        };

  let stages: ArenaPipelineStages = {
    prep: "active",
    generation: "idle",
    sandbox: mode === "coding" ? "idle" : "skipped",
    judgeAudit: "idle",
  };
  onStagesChange(stages);

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    credentials: "include",
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      errText || `Battle request failed with status ${response.status}`
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let legResult: ArenaLegResult | null = null;

  const patchStages = (patch: Partial<ArenaPipelineStages>) => {
    stages = { ...stages, ...patch };
    onStagesChange(stages);
  };

  const leftName = resolveModelName(leftModelId, catalog);
  const rightName = resolveModelName(rightModelId, catalog);

  let liveLeg: ArenaLegResult = createStreamingLeg({
    legIndex,
    positionSwapped,
    swapGroupId,
    leftModelId,
    rightModelId,
    leftName,
    rightName,
    judgeModel,
  });

  const emitLiveLeg = (next: ArenaLegResult) => {
    liveLeg = next;
    onLegUpdate?.(liveLeg);
  };

  // Emit initial streaming leg immediately so panes mount without waiting for EOF.
  emitLiveLeg(liveLeg);

  const resolveTargetSide = (parsed: Record<string, any>): "leftModel" | "rightModel" | null => {
    const rawKey = String(
      parsed.solverKey ?? parsed.solver ?? parsed.agent ?? parsed.side ?? ""
    ).toLowerCase();
    if (
      rawKey === "solution_1" ||
      rawKey === "solver1" ||
      rawKey === "modela" ||
      rawKey === "left"
    ) {
      return "leftModel";
    }
    if (
      rawKey === "solution_2" ||
      rawKey === "solver2" ||
      rawKey === "modelb" ||
      rawKey === "right"
    ) {
      return "rightModel";
    }
    return null;
  };

  const handleEvent = (eventName: string, rawData: string) => {
    let parsed: Record<string, any> = {};
    try {
      parsed = rawData ? JSON.parse(rawData) : {};
    } catch {
      console.warn("[Arena SSE] Ignoring malformed JSON frame:", eventName);
      return;
    }

    if (
      eventName === "coding_problem_ready" ||
      eventName === "battle_started"
    ) {
      patchStages({ prep: "done", generation: "active" });
      if (parsed.runId) {
        emitLiveLeg({ ...liveLeg, runId: String(parsed.runId) });
      } else {
        emitLiveLeg({ ...liveLeg });
      }
      return;
    }

    if (eventName === "solver_started" || eventName === "reasoning_solver_started") {
      const side = resolveTargetSide(parsed);
      if (side) {
        emitLiveLeg({
          ...liveLeg,
          [side]: { ...liveLeg[side], status: "streaming" },
        });
      }
      return;
    }

    if (eventName === "token" || eventName === "token_delta") {
      const delta = String(parsed.delta ?? parsed.token ?? parsed.text ?? "");
      const side = resolveTargetSide(parsed);
      if (side && delta) {
        const current = liveLeg[side];
        const nextRaw = current.rawText + delta;
        emitLiveLeg({
          ...liveLeg,
          [side]: {
            ...current,
            status: "streaming",
            rawText: nextRaw,
            codeText: nextRaw,
            charLength: nextRaw.length,
          },
        });
      }
      return;
    }

    if (eventName === "judge_token" || eventName === "judge_delta") {
      const delta = String(parsed.delta ?? parsed.token ?? parsed.text ?? "");
      if (delta) {
        patchStages({
          prep: "done",
          generation: "done",
          sandbox: mode === "coding" ? "done" : "skipped",
          judgeAudit: "active",
        });
        emitLiveLeg({
          ...liveLeg,
          verdict: liveLeg.verdict + delta,
        });
      }
      return;
    }

    if (
      eventName === "solver_completed" ||
      eventName === "reasoning_solver_completed"
    ) {
      const side = resolveTargetSide(parsed);
      let nextLeg = { ...liveLeg };
      if (side) {
        const solText = serializeArtifactText(parsed.solution);
        const genMs =
          typeof parsed.generationTimeMs === "number"
            ? parsed.generationTimeMs
            : liveLeg[side].generationTimeMs;
        nextLeg = {
          ...nextLeg,
          [side]: {
            ...liveLeg[side],
            status: "completed",
            rawText: solText || liveLeg[side].rawText,
            codeText: solText || liveLeg[side].codeText,
            generationTimeMs: genMs,
            charLength:
              typeof parsed.charLength === "number"
                ? parsed.charLength
                : solText.length || liveLeg[side].charLength,
            sourcesCount:
              mode === "standard"
                ? countCitedSources(solText)
                : liveLeg[side].sourcesCount,
          },
        };
      }
      const bothDone =
        nextLeg.leftModel.status === "completed" &&
        nextLeg.rightModel.status === "completed";
      if (bothDone) {
        patchStages({
          prep: "done",
          generation: "done",
          sandbox: mode === "coding" ? "active" : "skipped",
          judgeAudit: mode === "coding" ? stages.judgeAudit : "active",
        });
      }
      emitLiveLeg(nextLeg);
      return;
    }

    if (eventName === "solver_error" || eventName === "pane_error") {
      const side = resolveTargetSide(parsed);
      const errMsg = String(
        parsed.error ?? parsed.message ?? "Model execution failed."
      );
      if (side) {
        emitLiveLeg({
          ...liveLeg,
          [side]: {
            ...liveLeg[side],
            status: "error",
            errorMessage: errMsg,
          },
        });
      }
      return;
    }

    if (eventName === "sandbox_started") {
      patchStages({ prep: "done", generation: "done", sandbox: "active" });
      return;
    }

    if (eventName === "sandbox_completed") {
      patchStages({ sandbox: "done", judgeAudit: "active" });
      const sb1 = parsed.solution_1 ?? {};
      const sb2 = parsed.solution_2 ?? {};
      emitLiveLeg({
        ...liveLeg,
        sandboxTimeMs:
          typeof parsed.sandboxTimeMs === "number"
            ? parsed.sandboxTimeMs
            : liveLeg.sandboxTimeMs,
        leftModel: {
          ...liveLeg.leftModel,
          passRate:
            typeof sb1.passRate === "number"
              ? sb1.passRate
              : liveLeg.leftModel.passRate,
          edgeCasePassRate:
            typeof sb1.edgeCasePassRate === "number"
              ? sb1.edgeCasePassRate
              : liveLeg.leftModel.edgeCasePassRate,
        },
        rightModel: {
          ...liveLeg.rightModel,
          passRate:
            typeof sb2.passRate === "number"
              ? sb2.passRate
              : liveLeg.rightModel.passRate,
          edgeCasePassRate:
            typeof sb2.edgeCasePassRate === "number"
              ? sb2.edgeCasePassRate
              : liveLeg.rightModel.edgeCasePassRate,
        },
      });
      return;
    }

    if (eventName === "judge_started" || eventName === "reasoning_judge_started") {
      patchStages({
        prep: "done",
        generation: "done",
        sandbox: mode === "coding" ? "done" : "skipped",
        judgeAudit: "active",
      });
      return;
    }

    if (
      eventName === "judge_completed" ||
      eventName === "reasoning_judge_completed"
    ) {
      patchStages({
        prep: "done",
        generation: "done",
        sandbox: mode === "coding" ? "done" : "skipped",
        judgeAudit: "done",
      });
      const judgeObj = parsed.judge_recommendation ?? parsed.judge ?? {};
      const isReasoning = mode === "reasoning";
      const winnerSlot =
        judgeObj.winner === "solution_2"
          ? "solution_2"
          : judgeObj.winner === "solution_1"
            ? "solution_1"
            : null;
      const criteria = isReasoning
        ? [
            {
              label: "Correctness",
              modelAScore: judgeObj.solution_1?.correctness ?? null,
              modelBScore: judgeObj.solution_2?.correctness ?? null,
            },
            {
              label: "Reasoning quality",
              modelAScore: judgeObj.solution_1?.reasoning_quality ?? null,
              modelBScore: judgeObj.solution_2?.reasoning_quality ?? null,
            },
            {
              label: "Verification",
              modelAScore: judgeObj.solution_1?.verification_quality ?? null,
              modelBScore: judgeObj.solution_2?.verification_quality ?? null,
            },
            {
              label: "Completeness",
              modelAScore: judgeObj.solution_1?.completeness ?? null,
              modelBScore: judgeObj.solution_2?.completeness ?? null,
            },
          ]
        : liveLeg.criteria;

      emitLiveLeg({
        ...liveLeg,
        winnerModelId:
          winnerSlot === "solution_1"
            ? leftModelId
            : winnerSlot === "solution_2"
              ? rightModelId
              : liveLeg.winnerModelId,
        verdict: judgeObj.verdict ?? liveLeg.verdict,
        judgeTimeMs:
          typeof parsed.judgeTimeMs === "number"
            ? parsed.judgeTimeMs
            : liveLeg.judgeTimeMs,
        criteria,
        leftModel: {
          ...liveLeg.leftModel,
          judgeScore: isReasoning
            ? judgeObj.solution_1?.overall_score ?? liveLeg.leftModel.judgeScore
            : judgeObj.solution_1_score ?? liveLeg.leftModel.judgeScore,
          verificationScore: isReasoning
            ? judgeObj.solution_1?.verification_quality ??
              liveLeg.leftModel.verificationScore
            : liveLeg.leftModel.verificationScore,
          reasoningText: isReasoning
            ? liveLeg.leftModel.reasoningText
            : judgeObj.solution_1_reasoning ?? liveLeg.leftModel.reasoningText,
        },
        rightModel: {
          ...liveLeg.rightModel,
          judgeScore: isReasoning
            ? judgeObj.solution_2?.overall_score ?? liveLeg.rightModel.judgeScore
            : judgeObj.solution_2_score ?? liveLeg.rightModel.judgeScore,
          verificationScore: isReasoning
            ? judgeObj.solution_2?.verification_quality ??
              liveLeg.rightModel.verificationScore
            : liveLeg.rightModel.verificationScore,
          reasoningText: isReasoning
            ? liveLeg.rightModel.reasoningText
            : judgeObj.solution_2_reasoning ?? liveLeg.rightModel.reasoningText,
        },
      });
      return;
    }

    if (eventName === "coding_battle_error" || eventName === "error") {
      throw new Error(
        parsed.error || parsed.message || "Battle execution failed."
      );
    }

    if (eventName === "coding_battle_completed") {
      patchStages({
        prep: "done",
        generation: "done",
        sandbox: "done",
        judgeAudit: "done",
      });
      const payload = parsed.payload ?? {};
      const codingEval = payload.codingEval ?? {};
      const timings = payload.timings ?? parsed.timings ?? {};
      const s1 = payload.solutions?.solution_1 ?? {};
      const s2 = payload.solutions?.solution_2 ?? {};
      const sb1 = codingEval.sandbox?.solution_1;
      const sb2 = codingEval.sandbox?.solution_2;
      const audit = codingEval.audit ?? {};

      const winnerSlot =
        codingEval.winner === "solution_2"
          ? "solution_2"
          : codingEval.winner === "solution_1"
            ? "solution_1"
            : null;

      legResult = {
        legIndex,
        runId: parsed.runId ? String(parsed.runId) : null,
        status: "completed",
        positionSwapped,
        swapGroupId,
        winnerModelId:
          winnerSlot === "solution_1"
            ? leftModelId
            : winnerSlot === "solution_2"
              ? rightModelId
              : null,
        verdict: codingEval.verdict ?? "",
        judgeModel,
        suspiciousPasses:
          (audit.solution_1_suspicious_pass ? 1 : 0) +
          (audit.solution_2_suspicious_pass ? 1 : 0),
        leaksDetected: Boolean(audit.solution_leak_detected),
        prepTimeMs: null,
        sandboxTimeMs:
          sb1?.avgRuntimeMs || sb2?.avgRuntimeMs
            ? Math.round(
                ((sb1?.avgRuntimeMs ?? 0) + (sb2?.avgRuntimeMs ?? 0)) / 2
              )
            : null,
        judgeTimeMs: timings.judgeTimeMs ?? null,
        totalTimeMs: timings.totalTimeMs ?? null,
        criteria: [],
        leftModel: {
          modelId: leftModelId,
          modelName: leftName,
          status: "completed",
          rawText: s1.rawResponse ?? s1.code ?? codingEval.solution_1_code ?? "",
          codeText: s1.code ?? codingEval.solution_1_code ?? "",
          generationTimeMs:
            s1.generationTimeMs ?? timings.generationTimeMs?.solution_1 ?? null,
          charLength: s1.charLength ?? (s1.code ?? "").length,
          passedCount: sb1?.passedCount ?? null,
          totalCount: sb1?.totalCount ?? null,
          edgePassedCount: sb1?.edgeCasesPassed ?? null,
          edgeTotalCount: sb1?.edgeCasesTotal ?? null,
          passRate: codingEval.solution_1_pass_rate ?? sb1?.passRate ?? null,
          edgeCasePassRate:
            codingEval.edge_case_pass_rate?.solution_1 ??
            sb1?.edgeCasePassRate ??
            null,
          judgeScore: codingEval.solution_1_score ?? null,
          sandboxRuntimeMs: sb1?.avgRuntimeMs ?? null,
          reasoningText: codingEval.solution_1_reasoning ?? "",
          caseResults: sb1?.caseResults ?? [],
          sourcesCount: null,
        },
        rightModel: {
          modelId: rightModelId,
          modelName: rightName,
          status: "completed",
          rawText: s2.rawResponse ?? s2.code ?? codingEval.solution_2_code ?? "",
          codeText: s2.code ?? codingEval.solution_2_code ?? "",
          generationTimeMs:
            s2.generationTimeMs ?? timings.generationTimeMs?.solution_2 ?? null,
          charLength: s2.charLength ?? (s2.code ?? "").length,
          passedCount: sb2?.passedCount ?? null,
          totalCount: sb2?.totalCount ?? null,
          edgePassedCount: sb2?.edgeCasesPassed ?? null,
          edgeTotalCount: sb2?.edgeCasesTotal ?? null,
          passRate: codingEval.solution_2_pass_rate ?? sb2?.passRate ?? null,
          edgeCasePassRate:
            codingEval.edge_case_pass_rate?.solution_2 ??
            sb2?.edgeCasePassRate ??
            null,
          judgeScore: codingEval.solution_2_score ?? null,
          sandboxRuntimeMs: sb2?.avgRuntimeMs ?? null,
          reasoningText: codingEval.solution_2_reasoning ?? "",
          caseResults: sb2?.caseResults ?? [],
          sourcesCount: null,
        },
      };
      return;
    }

    if (eventName === "done") {
      patchStages({
        prep: "done",
        generation: "done",
        sandbox: "skipped",
        judgeAudit: "done",
      });
      const data = parsed.data?.data ?? parsed.data ?? {};
      const isReasoning = mode === "reasoning";
      const judgeObj = isReasoning
        ? data.judge ?? {}
        : data.judge_recommendation ?? {};
      const winnerSlot =
        judgeObj.winner === "solution_2"
          ? "solution_2"
          : judgeObj.winner === "solution_1"
            ? "solution_1"
            : null;
      const s1Text = serializeArtifactText(data.solution_1);
      const s2Text = serializeArtifactText(data.solution_2);

      const criteria = isReasoning
        ? [
            {
              label: "Correctness",
              modelAScore: judgeObj.solution_1?.correctness ?? null,
              modelBScore: judgeObj.solution_2?.correctness ?? null,
            },
            {
              label: "Reasoning quality",
              modelAScore: judgeObj.solution_1?.reasoning_quality ?? null,
              modelBScore: judgeObj.solution_2?.reasoning_quality ?? null,
            },
            {
              label: "Verification",
              modelAScore: judgeObj.solution_1?.verification_quality ?? null,
              modelBScore: judgeObj.solution_2?.verification_quality ?? null,
            },
            {
              label: "Completeness",
              modelAScore: judgeObj.solution_1?.completeness ?? null,
              modelBScore: judgeObj.solution_2?.completeness ?? null,
            },
          ]
        : [];

      legResult = {
        legIndex,
        runId: parsed.runId ? String(parsed.runId) : null,
        status: "completed",
        positionSwapped,
        swapGroupId,
        winnerModelId:
          winnerSlot === "solution_1"
            ? leftModelId
            : winnerSlot === "solution_2"
              ? rightModelId
              : null,
        verdict: judgeObj.verdict ?? "",
        judgeModel,
        suspiciousPasses: 0,
        leaksDetected: false,
        prepTimeMs: null,
        sandboxTimeMs: null,
        judgeTimeMs: data.judgeTimeMs ?? null,
        totalTimeMs: data.totalTimeMs ?? null,
        criteria,
        leftModel: {
          modelId: leftModelId,
          modelName: leftName,
          rawText: s1Text,
          codeText: s1Text,
          generationTimeMs: data.generationTimeMs?.solution_1 ?? null,
          charLength: data.responseCharLengths?.solution_1 ?? s1Text.length,
          passedCount: null,
          totalCount: null,
          edgePassedCount: null,
          edgeTotalCount: null,
          passRate: null,
          edgeCasePassRate: null,
          judgeScore: isReasoning
            ? judgeObj.solution_1?.overall_score ?? null
            : judgeObj.solution_1_score ?? null,
          verificationScore: isReasoning
            ? judgeObj.solution_1?.verification_quality ?? null
            : null,
          sandboxRuntimeMs: null,
          reasoningText: isReasoning ? "" : judgeObj.solution_1_reasoning ?? "",
          caseResults: [],
          sourcesCount: isReasoning ? null : countCitedSources(s1Text),
        },
        rightModel: {
          modelId: rightModelId,
          modelName: rightName,
          rawText: s2Text,
          codeText: s2Text,
          generationTimeMs: data.generationTimeMs?.solution_2 ?? null,
          charLength: data.responseCharLengths?.solution_2 ?? s2Text.length,
          passedCount: null,
          totalCount: null,
          edgePassedCount: null,
          edgeTotalCount: null,
          passRate: null,
          edgeCasePassRate: null,
          judgeScore: isReasoning
            ? judgeObj.solution_2?.overall_score ?? null
            : judgeObj.solution_2_score ?? null,
          verificationScore: isReasoning
            ? judgeObj.solution_2?.verification_quality ?? null
            : null,
          sandboxRuntimeMs: null,
          reasoningText: isReasoning ? "" : judgeObj.solution_2_reasoning ?? "",
          caseResults: [],
          sourcesCount: isReasoning ? null : countCitedSources(s2Text),
        },
      };
    }
  };

  const processSseFrame = (frame: string) => {
    if (!frame.trim() || frame.startsWith(":")) return;
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of frame.split(/\r?\n/)) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    handleEvent(eventName, dataLines.join("\n"));
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      if (buffer.trim()) {
        processSseFrame(buffer);
        buffer = "";
      }
      break;
    }
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      processSseFrame(frame);
    }
  }

  if (!legResult) {
    throw new Error("Battle stream closed before returning a completed result.");
  }

  return legResult;
}

// Real backend SSE adapter supporting single-leg and two-leg Position-Swap battles.
export const realArenaAdapter = {
  async runBattle(input: RunBattleInput): Promise<ArenaBattleSession> {
    const swapGroupId = input.positionSwap
      ? `swap_${Date.now().toString(36)}`
      : undefined;

    const emitSession = (
      currentLeg1: ArenaLegResult,
      currentLeg2?: ArenaLegResult
    ) => {
      const { overallWinnerModelId, swapSummary } = resolvePositionSwapWinner({
        modelAId: input.modelAId,
        modelBId: input.modelBId,
        leg1: currentLeg1,
        leg2: currentLeg2,
      });
      input.onSessionUpdate?.({
        mode: input.mode,
        isMock: false,
        primaryModelId: input.modelAId,
        secondaryModelId: input.modelBId,
        judgeModel: input.judgeModel,
        positionSwapEnabled: input.positionSwap,
        swapGroupId,
        leg1: currentLeg1,
        leg2: currentLeg2,
        overallWinnerModelId,
        swapSummary,
      });
    };

    let latestLeg1: ArenaLegResult | null = null;
    const leg1 = await executeSingleRealLeg({
      legIndex: 1,
      positionSwapped: false,
      swapGroupId,
      mode: input.mode,
      leftModelId: input.modelAId,
      rightModelId: input.modelBId,
      judgeModel: input.judgeModel,
      problem: input.problem,
      promptText: input.promptText,
      catalog: input.catalog,
      signal: input.signal,
      onStagesChange: input.onStagesChange,
      onLegUpdate: (partialLeg1) => {
        latestLeg1 = partialLeg1;
        emitSession(partialLeg1);
      },
    });
    latestLeg1 = leg1;
    emitSession(leg1);
    input.onLegCompleted?.(1, leg1);

    let leg2: ArenaLegResult | undefined;
    if (input.positionSwap && !input.signal.aborted) {
      try {
        leg2 = await executeSingleRealLeg({
          legIndex: 2,
          positionSwapped: true,
          swapGroupId,
          mode: input.mode,
          leftModelId: input.modelBId,
          rightModelId: input.modelAId,
          judgeModel: input.judgeModel,
          problem: input.problem,
          promptText: input.promptText,
          catalog: input.catalog,
          signal: input.signal,
          onStagesChange: input.onStagesChange,
          onLegUpdate: (partialLeg2) => {
            emitSession(latestLeg1 ?? leg1, partialLeg2);
          },
        });
      } catch (err) {
        if ((err as Error).name === "AbortError") throw err;
        leg2 = {
          legIndex: 2,
          runId: null,
          status: "failed",
          errorMessage:
            err instanceof Error ? err.message : "Leg 2 evaluation failed.",
          positionSwapped: true,
          swapGroupId,
          winnerModelId: null,
          verdict: "",
          judgeModel: input.judgeModel,
          suspiciousPasses: 0,
          leaksDetected: false,
          prepTimeMs: null,
          sandboxTimeMs: null,
          judgeTimeMs: null,
          totalTimeMs: null,
          criteria: [],
          leftModel: {
            ...leg1.rightModel,
            judgeScore: null,
          },
          rightModel: {
            ...leg1.leftModel,
            judgeScore: null,
          },
        };
      }
      input.onLegCompleted?.(2, leg2);
    }

    const { overallWinnerModelId, swapSummary } = resolvePositionSwapWinner({
      modelAId: input.modelAId,
      modelBId: input.modelBId,
      leg1,
      leg2,
    });

    return {
      mode: input.mode,
      isMock: false,
      primaryModelId: input.modelAId,
      secondaryModelId: input.modelBId,
      judgeModel: input.judgeModel,
      positionSwapEnabled: input.positionSwap,
      swapGroupId,
      leg1,
      leg2,
      overallWinnerModelId,
      swapSummary,
    };
  },
};

// Clearly marked offline mock adapter for deterministic UI verification without backend calls.
export const mockArenaAdapter = {
  async runBattle(input: RunBattleInput): Promise<ArenaBattleSession> {
    const modelAName = resolveModelName(input.modelAId, input.catalog);
    const modelBName = resolveModelName(input.modelBId, input.catalog);

    input.onStagesChange({
      prep: "done",
      generation: "done",
      sandbox: input.mode === "coding" ? "done" : "skipped",
      judgeAudit: "done",
    });

    const leg1: ArenaLegResult = {
      legIndex: 1,
      runId: "mock_run_leg1",
      status: "completed",
      positionSwapped: false,
      swapGroupId: input.positionSwap ? "mock_swap_group" : undefined,
      winnerModelId: input.modelAId,
      verdict: `[MOCK] ${modelAName} completed evaluation cleanly.`,
      judgeModel: input.judgeModel,
      suspiciousPasses: 0,
      leaksDetected: false,
      prepTimeMs: 120,
      sandboxTimeMs: input.mode === "coding" ? 310 : null,
      judgeTimeMs: 420,
      totalTimeMs: 1950,
      criteria: [],
      leftModel: {
        modelId: input.modelAId,
        modelName: modelAName,
        rawText: "// [MOCK] Solution A",
        codeText: "// [MOCK] Solution A",
        generationTimeMs: 1100,
        charLength: 20,
        passedCount: input.mode === "coding" ? input.problem.testCases.length : null,
        totalCount: input.mode === "coding" ? input.problem.testCases.length : null,
        edgePassedCount:
          input.mode === "coding"
            ? input.problem.testCases.filter((t) => t.isEdgeCase).length
            : null,
        edgeTotalCount:
          input.mode === "coding"
            ? input.problem.testCases.filter((t) => t.isEdgeCase).length
            : null,
        passRate: input.mode === "coding" ? 1 : null,
        edgeCasePassRate: input.mode === "coding" ? 1 : null,
        judgeScore: 9.1,
        sandboxRuntimeMs: input.mode === "coding" ? 14 : null,
        reasoningText: "[MOCK] Clean implementation.",
        caseResults: [],
        sourcesCount: null,
      },
      rightModel: {
        modelId: input.modelBId,
        modelName: modelBName,
        rawText: "// [MOCK] Solution B",
        codeText: "// [MOCK] Solution B",
        generationTimeMs: 1280,
        charLength: 20,
        passedCount: input.mode === "coding" ? 2 : null,
        totalCount: input.mode === "coding" ? input.problem.testCases.length : null,
        edgePassedCount: input.mode === "coding" ? 0 : null,
        edgeTotalCount:
          input.mode === "coding"
            ? input.problem.testCases.filter((t) => t.isEdgeCase).length
            : null,
        passRate: input.mode === "coding" ? 0.67 : null,
        edgeCasePassRate: input.mode === "coding" ? 0 : null,
        judgeScore: 7.4,
        sandboxRuntimeMs: input.mode === "coding" ? 18 : null,
        reasoningText: "[MOCK] Missed edge case.",
        caseResults: [],
        sourcesCount: null,
      },
    };

    return {
      mode: input.mode,
      isMock: true,
      primaryModelId: input.modelAId,
      secondaryModelId: input.modelBId,
      judgeModel: input.judgeModel,
      positionSwapEnabled: input.positionSwap,
      leg1,
      overallWinnerModelId: input.modelAId,
      swapSummary: "single_leg",
    };
  },
};
