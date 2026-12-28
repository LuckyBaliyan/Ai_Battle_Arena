import { useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";
import { DashboardHeader } from "@/components/analytics/DashboardHeader";
import { ArenaComposer } from "@/components/arena/ArenaComposer";
import { ArenaResponsePanes } from "@/components/arena/ArenaResponsePanes";
import { ArenaRunBar } from "@/components/arena/ArenaRunBar";
import { BattleAnalysis } from "@/components/arena/BattleAnalysis";
import { JudgeVerdict } from "@/components/arena/JudgeVerdict";
import { MatchupSpecRail } from "@/components/arena/MatchupSpecRail";
import { RecentRunsDrawer } from "@/components/arena/RecentRunsDrawer";
import { WinnerHeader } from "@/components/arena/WinnerHeader";
import { Button } from "@/components/ui/button";
import {
  ARENA_PRESETS,
  REASONING_PROMPTS,
  STANDARD_PROMPTS,
} from "@/lib/arenaPresets";
import {
  countCitedSources,
  realArenaAdapter,
  resolvePositionSwapWinner,
} from "@/lib/arenaRunService";
import { resolveModelId, resolveModelName } from "@/lib/modelResolver";
import {
  useGetLlmsQuery,
  useGetRecentRunsQuery,
  useLazyGetBattleRunByIdQuery,
} from "@/store/apiSlice";
import type { BattleRunItem, LlmCatalogItem } from "@/types/analytics.types";
import type {
  ArenaBattleSession,
  ArenaLegResult,
  ArenaMode,
  ArenaPipelineStages,
  ArenaProblemSpec,
} from "@/types/arena.types";

const MODE_LABELS: Record<ArenaMode, string> = {
  coding: "Coding",
  standard: "Standard",
  reasoning: "Reasoning",
};

// Maps a single saved MongoDB BattleRun document into an ArenaLegResult.
function mapRunDocToLeg(
  doc: Record<string, any>,
  catalog: LlmCatalogItem[],
  legIndex: 1 | 2
): ArenaLegResult {
  const mode: ArenaMode =
    doc.mode === "standard" || doc.mode === "reasoning" ? doc.mode : "coding";
  const modelAId = resolveModelId(String(doc.model_1 ?? ""), catalog);
  const modelBId = resolveModelId(String(doc.model_2 ?? ""), catalog);
  const modelAName = resolveModelName(modelAId, catalog);
  const modelBName = resolveModelName(modelBId, catalog);

  const sol1Raw = doc.solutions?.solution_1;
  const sol2Raw = doc.solutions?.solution_2;
  const toText = (v: unknown): string => {
    if (typeof v === "string") return v;
    if (!v || typeof v !== "object") return "";
    const o = v as Record<string, unknown>;
    if (typeof o.code === "string" && o.code.trim()) return o.code;
    if (typeof o.rawResponse === "string" && o.rawResponse.trim()) {
      return o.rawResponse;
    }
    const stages = [
      ["Understanding", o.understanding],
      ["Approach", o.approach],
      ["Reasoning", o.reasoning],
      ["Verification", o.verification],
      ["Final Answer", o.final_answer],
    ].filter(([, val]) => typeof val === "string" && String(val).trim());
    if (stages.length > 0) {
      return stages.map(([k, val]) => `### ${k}\n${String(val)}`).join("\n\n");
    }
    return JSON.stringify(v, null, 2);
  };

  const codingEval = doc.codingEval ?? {};
  const standardEval = doc.standardEval ?? {};
  const reasoningEval = doc.reasoningEval ?? {};
  const timings = doc.timings ?? {};

  const winnerSlot =
    mode === "coding"
      ? codingEval.winner
      : mode === "reasoning"
        ? reasoningEval.judge?.winner
        : standardEval.winner;

  const winnerModelId =
    winnerSlot === "solution_1"
      ? modelAId
      : winnerSlot === "solution_2"
        ? modelBId
        : null;

  const sb1 = codingEval.sandbox?.solution_1;
  const sb2 = codingEval.sandbox?.solution_2;

  const criteria =
    mode === "reasoning" && reasoningEval.judge
      ? [
          {
            label: "Correctness",
            modelAScore: reasoningEval.judge.solution_1?.correctness ?? null,
            modelBScore: reasoningEval.judge.solution_2?.correctness ?? null,
          },
          {
            label: "Reasoning quality",
            modelAScore:
              reasoningEval.judge.solution_1?.reasoning_quality ?? null,
            modelBScore:
              reasoningEval.judge.solution_2?.reasoning_quality ?? null,
          },
          {
            label: "Verification",
            modelAScore:
              reasoningEval.judge.solution_1?.verification_quality ?? null,
            modelBScore:
              reasoningEval.judge.solution_2?.verification_quality ?? null,
          },
          {
            label: "Completeness",
            modelAScore: reasoningEval.judge.solution_1?.completeness ?? null,
            modelBScore: reasoningEval.judge.solution_2?.completeness ?? null,
          },
        ]
      : [];

  return {
    legIndex,
    runId: String(doc._id ?? doc.runId ?? ""),
    status: doc.status === "failed" ? "failed" : "completed",
    positionSwapped: Boolean(doc.runMetadata?.positionSwapped),
    swapGroupId: doc.runMetadata?.swapGroupId || undefined,
    winnerModelId,
    verdict:
      mode === "coding"
        ? codingEval.verdict ?? ""
        : mode === "reasoning"
          ? reasoningEval.judge?.verdict ?? ""
          : "",
    judgeModel: String(doc.judgeModel ?? "groq-gpt-oss-120b"),
    suspiciousPasses:
      (codingEval.audit?.solution_1_suspicious_pass ? 1 : 0) +
      (codingEval.audit?.solution_2_suspicious_pass ? 1 : 0),
    leaksDetected: Boolean(codingEval.audit?.solution_leak_detected),
    prepTimeMs: null,
    sandboxTimeMs: null,
    judgeTimeMs: timings.judgeTimeMs ?? null,
    totalTimeMs: timings.totalTimeMs ?? null,
    criteria,
    leftModel: {
      modelId: modelAId,
      modelName: modelAName,
      rawText: toText(sol1Raw) || codingEval.solution_1_code || "",
      codeText: codingEval.solution_1_code || toText(sol1Raw) || "",
      generationTimeMs: timings.generationTimeMs?.solution_1 ?? null,
      charLength: toText(sol1Raw).length,
      passedCount: sb1?.passedCount ?? null,
      totalCount: sb1?.totalCount ?? null,
      edgePassedCount: sb1?.edgeCasesPassed ?? null,
      edgeTotalCount: sb1?.edgeCasesTotal ?? null,
      passRate: codingEval.solution_1_pass_rate ?? sb1?.passRate ?? null,
      edgeCasePassRate:
        codingEval.edge_case_pass_rate?.solution_1 ??
        sb1?.edgeCasePassRate ??
        null,
      judgeScore:
        mode === "coding"
          ? codingEval.solution_1_score ?? null
          : mode === "reasoning"
            ? reasoningEval.judge?.solution_1?.overall_score ?? null
            : standardEval.solution_1_score ?? null,
      verificationScore:
        mode === "reasoning"
          ? reasoningEval.judge?.solution_1?.verification_quality ?? null
          : null,
      sandboxRuntimeMs: sb1?.avgRuntimeMs ?? null,
      reasoningText:
        mode === "coding"
          ? codingEval.solution_1_reasoning ?? ""
          : mode === "standard"
            ? standardEval.solution_1_reasoning ?? ""
            : "",
      caseResults: sb1?.caseResults ?? [],
      sourcesCount:
        mode === "standard" ? countCitedSources(toText(sol1Raw)) : null,
    },
    rightModel: {
      modelId: modelBId,
      modelName: modelBName,
      rawText: toText(sol2Raw) || codingEval.solution_2_code || "",
      codeText: codingEval.solution_2_code || toText(sol2Raw) || "",
      generationTimeMs: timings.generationTimeMs?.solution_2 ?? null,
      charLength: toText(sol2Raw).length,
      passedCount: sb2?.passedCount ?? null,
      totalCount: sb2?.totalCount ?? null,
      edgePassedCount: sb2?.edgeCasesPassed ?? null,
      edgeTotalCount: sb2?.edgeCasesTotal ?? null,
      passRate: codingEval.solution_2_pass_rate ?? sb2?.passRate ?? null,
      edgeCasePassRate:
        codingEval.edge_case_pass_rate?.solution_2 ??
        sb2?.edgeCasePassRate ??
        null,
      judgeScore:
        mode === "coding"
          ? codingEval.solution_2_score ?? null
          : mode === "reasoning"
            ? reasoningEval.judge?.solution_2?.overall_score ?? null
            : standardEval.solution_2_score ?? null,
      verificationScore:
        mode === "reasoning"
          ? reasoningEval.judge?.solution_2?.verification_quality ?? null
          : null,
      sandboxRuntimeMs: sb2?.avgRuntimeMs ?? null,
      reasoningText:
        mode === "coding"
          ? codingEval.solution_2_reasoning ?? ""
          : mode === "standard"
            ? standardEval.solution_2_reasoning ?? ""
            : "",
      caseResults: sb2?.caseResults ?? [],
      sourcesCount:
        mode === "standard" ? countCitedSources(toText(sol2Raw)) : null,
    },
  };
}

// Maps a saved MongoDB BattleRun document (and optional paired swapRuns) into an ArenaBattleSession.
function mapRunDocToSession(
  doc: Record<string, any>,
  catalog: LlmCatalogItem[],
  swapRuns?: Array<Record<string, any>>
): ArenaBattleSession {
  const mode: ArenaMode =
    doc.mode === "standard" || doc.mode === "reasoning" ? doc.mode : "coding";

  const orderedDocs =
    swapRuns && swapRuns.length >= 2
      ? [...swapRuns].sort(
          (a, b) =>
            Number(Boolean(a.runMetadata?.positionSwapped)) -
            Number(Boolean(b.runMetadata?.positionSwapped))
        )
      : [doc];

  const leg1Doc = orderedDocs[0];
  const leg2Doc = orderedDocs.length >= 2 ? orderedDocs[1] : undefined;

  const leg1 = mapRunDocToLeg(leg1Doc, catalog, 1);
  const leg2 = leg2Doc ? mapRunDocToLeg(leg2Doc, catalog, 2) : undefined;

  const primaryModelId = leg1.leftModel.modelId;
  const secondaryModelId = leg1.rightModel.modelId;

  const { overallWinnerModelId, swapSummary } = resolvePositionSwapWinner({
    modelAId: primaryModelId,
    modelBId: secondaryModelId,
    leg1,
    leg2,
  });

  return {
    mode,
    isMock: false,
    primaryModelId,
    secondaryModelId,
    judgeModel: leg1.judgeModel,
    positionSwapEnabled: Boolean(doc.runMetadata?.swapGroupId) || Boolean(leg2),
    swapGroupId: doc.runMetadata?.swapGroupId || undefined,
    leg1,
    leg2,
    overallWinnerModelId,
    swapSummary,
  };
}

// Reconstructs an ArenaProblemSpec and prompt text from a saved MongoDB BattleRun document.
function buildProblemFromRunDoc(
  doc: Record<string, any>
): { problem: ArenaProblemSpec; promptText: string } {
  const savedPrompt =
    typeof doc.prompt === "string" && doc.prompt.trim()
      ? doc.prompt.trim()
      : typeof doc.input === "string" && doc.input.trim()
        ? doc.input.trim()
        : "";
  const scenarioId =
    typeof doc.runMetadata?.scenarioId === "string" && doc.runMetadata.scenarioId.trim()
      ? doc.runMetadata.scenarioId.trim()
      : `saved_${String(doc._id ?? Date.now())}`;

  const matchedPreset = ARENA_PRESETS.find((p) => p.scenarioId === scenarioId);
  const matchedTextPreset = [...STANDARD_PROMPTS, ...REASONING_PROMPTS].find(
    (p) => p.id === scenarioId || p.prompt === savedPrompt
  );
  const rawTitle =
    doc.problem?.title ||
    doc.runMetadata?.problemTitle ||
    doc.runMetadata?.title ||
    matchedPreset?.title ||
    matchedTextPreset?.title ||
    (savedPrompt
      ? savedPrompt.replace(/\s+/g, " ").trim().slice(0, 64)
      : "Custom battle");

  const savedTestCases =
    Array.isArray(doc.problem?.testCases) && doc.problem.testCases.length > 0
      ? doc.problem.testCases.map((tc: Record<string, any>, idx: number) => ({
          id: String(tc.id || `tc_${idx + 1}`),
          input: typeof tc.input === "string" ? tc.input : String(tc.input ?? ""),
          expectedOutput:
            typeof tc.expectedOutput === "string"
              ? tc.expectedOutput
              : String(tc.expectedOutput ?? ""),
          isEdgeCase: Boolean(tc.isEdgeCase),
          source:
            tc.source === "generated" || tc.source === "adversarial"
              ? (tc.source as "generated" | "adversarial")
              : ("provided" as const),
        }))
      : null;

  const reconstructedTestCases =
    savedTestCases ??
    matchedPreset?.testCases ??
    (Array.isArray(doc.codingEval?.sandbox?.solution_1?.caseResults)
      ? doc.codingEval.sandbox.solution_1.caseResults.map(
          (c: Record<string, any>, idx: number) => ({
            id: String(c.testCaseId ?? `tc_${idx + 1}`),
            input: "",
            expectedOutput: "",
            isEdgeCase: Boolean(c.isEdgeCase),
            source: c.isEdgeCase ? ("adversarial" as const) : ("provided" as const),
          })
        )
      : []);

  const hydratedProblem: ArenaProblemSpec = {
    scenarioId,
    title: rawTitle,
    language: doc.problem?.language ?? matchedPreset?.language ?? "javascript",
    entrypoint: doc.problem?.entrypoint ?? matchedPreset?.entrypoint ?? "solve",
    complexityHint: matchedPreset?.complexityHint ?? "",
    prompt: savedPrompt || matchedPreset?.prompt || "",
    timeLimitMs: doc.problem?.timeLimitMs ?? matchedPreset?.timeLimitMs ?? 3000,
    memoryLimitMb: doc.problem?.memoryLimitMb ?? matchedPreset?.memoryLimitMb ?? 256,
    isBenchmark: Boolean(doc.runMetadata?.isBenchmark),
    testCases: reconstructedTestCases,
  };

  return {
    problem: hydratedProblem,
    promptText: savedPrompt || hydratedProblem.prompt,
  };
}

// Marks any currently active pipeline stage as errored when a battle fails mid-run.
function markActiveStageError(
  prev: ArenaPipelineStages
): ArenaPipelineStages {
  return {
    prep: prev.prep === "active" ? "error" : prev.prep,
    generation: prev.generation === "active" ? "error" : prev.generation,
    sandbox: prev.sandbox === "active" ? "error" : prev.sandbox,
    judgeAudit: prev.judgeAudit === "active" ? "error" : prev.judgeAudit,
  };
}

// Freezes any in-flight legs or streaming panes on error or cancellation so timers and loaders stop immediately.
function stopInFlightSession(
  prev: ArenaBattleSession | null,
  outcome: "failed" | "cancelled",
  errMsg?: string
): ArenaBattleSession | null {
  if (!prev) return null;

  const freezeModel = (
    model: ArenaLegResult["leftModel"]
  ): ArenaLegResult["leftModel"] => {
    if (model.status !== "streaming") return model;
    return {
      ...model,
      status: outcome === "failed" ? "error" : "idle",
      errorMessage:
        outcome === "failed"
          ? model.errorMessage ?? errMsg
          : model.errorMessage,
    };
  };

  const freezeLeg = (leg: ArenaLegResult): ArenaLegResult => ({
    ...leg,
    status: leg.status === "running" ? "failed" : leg.status,
    leftModel: freezeModel(leg.leftModel),
    rightModel: freezeModel(leg.rightModel),
  });

  return {
    ...prev,
    leg1: freezeLeg(prev.leg1),
    leg2: prev.leg2 ? freezeLeg(prev.leg2) : undefined,
  };
}

// Parses a raw SSE/provider error string into a badge label, clean message, and optional external URL.
function parseBattleError(raw: string): {
  badge: string;
  message: string;
  actionUrl: string | null;
} {
  const urlMatch = raw.match(/https?:\/\/\S+/);
  const actionUrl = urlMatch ? urlMatch[0].replace(/[.,;)]+$/, "") : null;
  const message = raw
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .replace(/:\s*$/, "")
    .trim();

  if (/429|rate limit/i.test(raw)) {
    return {
      badge: "429 Rate limit",
      message: message || "Provider rate limit exceeded for this model.",
      actionUrl,
    };
  }
  if (/timeout|timed out/i.test(raw)) {
    return {
      badge: "Timeout",
      message: message || "Model request timed out before completion.",
      actionUrl,
    };
  }
  return {
    badge: "Battle failed",
    message: message || "Battle execution failed.",
    actionUrl,
  };
}

// Renders the unified /arena/:mode workspace with Composer, live SSE RunBar, and results shell.
export function ArenaPage() {
  const { mode: rawMode } = useParams<{ mode?: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialRunId = searchParams.get("runId");
  const mode: ArenaMode | null =
    rawMode === "coding" || rawMode === "standard" || rawMode === "reasoning"
      ? rawMode
      : null;

  const recentTriggerRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const { data: llmsRes } = useGetLlmsQuery();
  const catalog = useMemo(() => llmsRes?.models ?? [], [llmsRes?.models]);

  const { data: recentRunsRes, refetch: refetchRecentRuns } =
    useGetRecentRunsQuery({
      scope: "user",
      limit: 12,
    });
  const [fetchRunById] = useLazyGetBattleRunByIdQuery();

  const [modelAId, setModelAId] = useState("groq-gpt-oss-120b");
  const [modelBId, setModelBId] = useState("cohere");
  const [judgeModel, setJudgeModel] = useState("groq-gpt-oss-120b");
  const [positionSwap, setPositionSwap] = useState(false);
  const [isBenchmark, setIsBenchmark] = useState(true);

  const resolvedModelAId = resolveModelId(modelAId, catalog);
  const resolvedModelBId = resolveModelId(modelBId, catalog);
  const effectiveModelAId =
    catalog.length > 0 && !catalog.some((m) => m.id === resolvedModelAId)
      ? catalog[0].id
      : resolvedModelAId;
  const effectiveModelBId =
    catalog.length > 1 && !catalog.some((m) => m.id === resolvedModelBId)
      ? catalog[1].id
      : resolvedModelBId;

  const [problem, setProblem] = useState<ArenaProblemSpec>(() => {
    if (rawMode === "standard") {
      return {
        ...ARENA_PRESETS[0],
        scenarioId: STANDARD_PROMPTS[0].id,
        title: STANDARD_PROMPTS[0].title,
        prompt: STANDARD_PROMPTS[0].prompt,
        isBenchmark: true,
      };
    }
    if (rawMode === "reasoning") {
      return {
        ...ARENA_PRESETS[0],
        scenarioId: REASONING_PROMPTS[0].id,
        title: REASONING_PROMPTS[0].title,
        prompt: REASONING_PROMPTS[0].prompt,
        isBenchmark: true,
      };
    }
    return ARENA_PRESETS[0];
  });
  const [promptText, setPromptText] = useState(() =>
    rawMode === "standard"
      ? STANDARD_PROMPTS[0].prompt
      : rawMode === "reasoning"
        ? REASONING_PROMPTS[0].prompt
        : ARENA_PRESETS[0].prompt
  );

  const [viewPhase, setViewPhase] = useState<"compose" | "run">("compose");
  const [runStatus, setRunStatus] = useState<
    "running" | "completed" | "cancelled" | "error"
  >("completed");
  const [stages, setStages] = useState<ArenaPipelineStages>({
    prep: "idle",
    generation: "idle",
    sandbox: "idle",
    judgeAudit: "idle",
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [session, setSession] = useState<ArenaBattleSession | null>(null);
  const [activeLegIndex, setActiveLegIndex] = useState<1 | 2>(1);
  const [highlightedLine, setHighlightedLine] = useState<{
    side: "left" | "right";
    line: number;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Cleans up any active SSE stream on unmount.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Loads a run specified in ?runId=... on initial mount.
  useEffect(() => {
    if (!initialRunId) return;
    let active = true;
    fetchRunById(initialRunId)
      .unwrap()
      .then((res) => {
        if (!active || !res?.data) return;
        const mapped = mapRunDocToSession(res.data, catalog, res.swapRuns);
        const hydrated = buildProblemFromRunDoc(res.data);
        setProblem(hydrated.problem);
        setPromptText(hydrated.promptText);
        setJudgeModel(
          resolveModelId(mapped.judgeModel, catalog) || "groq-gpt-oss-120b"
        );
        setPositionSwap(mapped.positionSwapEnabled);
        setIsBenchmark(hydrated.problem.isBenchmark);
        setModelAId(resolveModelId(mapped.primaryModelId, catalog));
        setModelBId(resolveModelId(mapped.secondaryModelId, catalog));
        setSession(mapped);
        setViewPhase("run");
        setRunStatus("completed");
        setStages({
          prep: "done",
          generation: "done",
          sandbox: mapped.mode === "coding" ? "done" : "skipped",
          judgeAudit: "done",
        });
      })
      .catch(() => {
        // Ignore invalid/missing runId on mount.
      });
    return () => {
      active = false;
    };
  }, [initialRunId, fetchRunById, catalog]);

  if (!mode) {
    return <Navigate to="/arena" replace />;
  }

  // Starts a live SSE battle via realArenaAdapter.
  async function handleRunBattle() {
    if (!mode) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setViewPhase("run");
    setRunStatus("running");
    setErrorMsg(null);
    setSession(null);
    setActiveLegIndex(1);
    setHighlightedLine(null);

    try {
      const result = await realArenaAdapter.runBattle({
        mode,
        modelAId: effectiveModelAId,
        modelBId: effectiveModelBId,
        judgeModel,
        problem: { ...problem, isBenchmark },
        promptText,
        positionSwap,
        catalog,
        signal: controller.signal,
        onStagesChange: setStages,
        onSessionUpdate: (partialSession) => {
          setSession(partialSession);
        },
      });
      setSession(result);
      setRunStatus("completed");
      refetchRecentRuns();
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setRunStatus("cancelled");
        setSession((prev) => stopInFlightSession(prev, "cancelled"));
        return;
      }
      const message =
        err instanceof Error ? err.message : "Battle execution failed.";
      setRunStatus("error");
      setErrorMsg(message);
      setStages(markActiveStageError);
      setSession((prev) => stopInFlightSession(prev, "failed", message));
    } finally {
      abortRef.current = null;
    }
  }

  // Cancels an in-flight SSE battle stream.
  function handleCancelBattle() {
    abortRef.current?.abort();
    setRunStatus("cancelled");
    setSession((prev) => stopInFlightSession(prev, "cancelled"));
  }

  // Swaps Model A and Model B positions.
  function handleSwapModels() {
    setModelAId(effectiveModelBId);
    setModelBId(effectiveModelAId);
  }

  // Loads a full saved run from RecentRunsDrawer by fetching /api/runs/:id.
  async function handleSelectRecentRun(run: BattleRunItem) {
    setViewPhase("run");
    setRunStatus("running");
    setErrorMsg(null);
    setSession(null);
    try {
      const res = await fetchRunById(run._id).unwrap();
      if (res?.data) {
        const mapped = mapRunDocToSession(res.data, catalog, res.swapRuns);
        if (mapped.mode !== mode) {
          navigate(`/arena/${mapped.mode}?runId=${run._id}`, { replace: true });
          return;
        }
        const hydrated = buildProblemFromRunDoc(res.data);
        setProblem(hydrated.problem);
        setPromptText(hydrated.promptText);
        setJudgeModel(
          resolveModelId(mapped.judgeModel, catalog) || "groq-gpt-oss-120b"
        );
        setPositionSwap(mapped.positionSwapEnabled);
        setIsBenchmark(hydrated.problem.isBenchmark);
        setModelAId(resolveModelId(mapped.primaryModelId, catalog));
        setModelBId(resolveModelId(mapped.secondaryModelId, catalog));
        setSession(mapped);
        setActiveLegIndex(1);
        setRunStatus("completed");
        setStages({
          prep: "done",
          generation: "done",
          sandbox: mapped.mode === "coding" ? "done" : "skipped",
          judgeAudit: "done",
        });
      }
    } catch (err) {
      setRunStatus("error");
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load saved battle run."
      );
    }
  }

  // Builds a placeholder leg for skeleton loading while a live SSE battle is in progress.
  const loadingLegPlaceholder: ArenaLegResult = {
    legIndex: 1,
    runId: null,
    status: "completed",
    positionSwapped: false,
    winnerModelId: null,
    verdict: "",
    judgeModel,
    suspiciousPasses: 0,
    leaksDetected: false,
    prepTimeMs: null,
    sandboxTimeMs: null,
    judgeTimeMs: null,
    totalTimeMs: null,
    criteria: [],
    leftModel: {
      modelId: effectiveModelAId,
      modelName: resolveModelName(effectiveModelAId, catalog),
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
      sandboxRuntimeMs: null,
      reasoningText: "",
      caseResults: [],
      sourcesCount: null,
    },
    rightModel: {
      modelId: effectiveModelBId,
      modelName: resolveModelName(effectiveModelBId, catalog),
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
      sandboxRuntimeMs: null,
      reasoningText: "",
      caseResults: [],
      sourcesCount: null,
    },
  };

  const activeTitle =
    problem.title?.trim() ||
    promptText.slice(0, 64) ||
    `${MODE_LABELS[mode]} battle`;

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-background text-foreground">
      <DashboardHeader />

      {/* Subtle bottom horizon glow matching /arena */}
      <div
        className="arena-bottom-glow pointer-events-none fixed inset-x-0 bottom-0 z-0 h-56"
        aria-hidden="true"
      />

      <main className="relative z-10 mx-auto w-full max-w-[1480px] flex-1 space-y-6 px-4 py-7 sm:px-6 lg:px-8">
        {/* Header: Breadcrumb + Recent runs (N) + Battle Vault ↗ */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <Link
              to="/arena"
              className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Arena</span>
            </Link>
            <span className="text-muted-foreground/50">/</span>
            <h1 className="font-heading text-lg font-bold text-foreground">
              {MODE_LABELS[mode]}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              ref={recentTriggerRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/70"
            >
              <span>Recent runs</span>
              <span className="font-mono tabular-nums text-muted-foreground">
                ({recentRunsRes?.data?.length ?? 0})
              </span>
            </button>

            <Link
              to="/arena/vault"
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/70"
            >
              <span>Battle Vault</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
          </div>
        </div>

        {viewPhase === "compose" ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-8">
              <ArenaComposer
                mode={mode}
                catalog={catalog}
                modelAId={effectiveModelAId}
                modelBId={effectiveModelBId}
                judgeModel={judgeModel}
                positionSwap={positionSwap}
                isBenchmark={isBenchmark}
                problem={problem}
                promptText={promptText}
                isRunning={runStatus === "running" && viewPhase !== "compose"}
                hasExistingResult={Boolean(session)}
                onChangeModelA={setModelAId}
                onChangeModelB={setModelBId}
                onSwapModels={handleSwapModels}
                onChangeJudgeModel={setJudgeModel}
                onChangePositionSwap={setPositionSwap}
                onChangeIsBenchmark={setIsBenchmark}
                onChangeProblem={setProblem}
                onChangePromptText={setPromptText}
                onBackToResults={() => setViewPhase("run")}
                onRunBattle={handleRunBattle}
              />
            </div>

            <div className="lg:col-span-4">
              <MatchupSpecRail
                mode={mode}
                judgeModel={judgeModel}
                isBenchmark={isBenchmark}
                positionSwap={positionSwap}
                problem={problem}
                catalog={catalog}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <ArenaRunBar
              title={activeTitle}
              modelAName={resolveModelName(effectiveModelAId, catalog)}
              modelBName={resolveModelName(effectiveModelBId, catalog)}
              mode={mode}
              status={runStatus}
              totalTimeMs={session?.leg1.totalTimeMs ?? null}
              stages={stages}
              onEdit={() => setViewPhase("compose")}
              onCancel={handleCancelBattle}
              onRunAgain={handleRunBattle}
              onOpenRecentRuns={() => setDrawerOpen(true)}
              recentTriggerRef={recentTriggerRef}
            />

            {errorMsg && (() => {
              const parsed = parseBattleError(errorMsg);
              return (
                <div
                  role="alert"
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-destructive/25 bg-destructive/10 text-destructive">
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-md border border-destructive/30 bg-destructive/10 px-2 py-0.5 font-mono text-[10px] font-medium text-destructive">
                          {parsed.badge}
                        </span>
                        <span className="text-xs font-semibold text-foreground">
                          Execution stopped
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {parsed.message}
                        {parsed.actionUrl && (
                          <>
                            {" "}
                            <a
                              href={parsed.actionUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 font-medium text-primary underline-offset-4 hover:underline"
                            >
                              <span>Provider settings</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </a>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setViewPhase("compose")}
                      className="cursor-pointer rounded-xl text-xs"
                    >
                      Edit setup
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleRunBattle}
                      className="cursor-pointer gap-1.5 rounded-xl text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Retry</span>
                    </Button>
                  </div>
                </div>
              );
            })()}

            {!session &&
              (runStatus === "running" ||
                runStatus === "error" ||
                runStatus === "cancelled") && (
                <ArenaResponsePanes
                  mode={mode}
                  leg={loadingLegPlaceholder}
                  catalog={catalog}
                  isLoading={runStatus === "running"}
                  runStatus={runStatus}
                  battleError={errorMsg}
                />
              )}

            {session && (() => {
              const activeLeg =
                activeLegIndex === 2 && session.leg2
                  ? session.leg2
                  : session.leg1;
              const isBattleOrLegCompleted = activeLeg.status === "completed";

              return (
                <div className="space-y-6">
                  <WinnerHeader
                    session={session}
                    activeLegIndex={activeLegIndex}
                    onSelectLeg={setActiveLegIndex}
                    catalog={catalog}
                    runStatus={runStatus}
                  />

                  <ArenaResponsePanes
                    mode={mode}
                    leg={activeLeg}
                    catalog={catalog}
                    runStatus={runStatus}
                    battleError={errorMsg}
                    highlightedLine={highlightedLine}
                  />

                  {isBattleOrLegCompleted && (
                    <>
                      <JudgeVerdict
                        mode={mode}
                        leg={activeLeg}
                        catalog={catalog}
                        testCases={problem.testCases}
                        onJumpToLine={(side, line) =>
                          setHighlightedLine({ side, line })
                        }
                      />

                      <BattleAnalysis
                        session={session}
                        activeLegIndex={activeLegIndex}
                        catalog={catalog}
                      />
                    </>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </main>

      <RecentRunsDrawer
        open={drawerOpen}
        runs={recentRunsRes?.data}
        catalog={catalog}
        triggerRef={recentTriggerRef}
        onClose={() => setDrawerOpen(false)}
        onSelectRun={handleSelectRecentRun}
      />
    </div>
  );
}
