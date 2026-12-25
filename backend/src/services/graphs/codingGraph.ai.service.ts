import {
      StateSchema,
      ReducedValue,
      START,
      END,
      StateGraph,
      getWriter,
      type GraphNode,
} from "@langchain/langgraph";
import { z } from "zod";
import { modelRegistry } from "../../models/classes/model.registry.js";
import {
      CodingBattleRunPayload,
      CodingJudgeDecision,
      PreparedCodingProblem,
      SandboxExecutionReport,
      SolverCodeArtifact,
} from "../../models/types/coding.types.js";
import { codingJudgeSchema, extractCodeFromResponse } from "../../models/coding/coding.schema.js";
import { loadAndPrepareCodingProblem } from "../coding/problemLoader.service.js";
import { normalizeStdinInput } from "../coding/inputNormalizer.service.js";
import { runSandboxForSolver } from "../coding/sandBoxRunner.service.js";

export type CodingGraphEvent = {
      event: string;
      data?: unknown;
};

export interface CodingInvokeOptions {
      scenarioId?: string;
      category?: string;
      isBenchmark?: boolean;
      swapGroupId?: string;
      positionSwapped?: boolean;
      autoGenerateEdgeCases?: boolean;
      judgeModelName?: string;
}

const codingRunMetadataSchema = z.object({
      mode: z.enum(["standard", "reasoning", "coding"]).default("coding"),
      scenarioId: z.string().default(""),
      category: z.string().default("coding"),
      isBenchmark: z.boolean().default(false),
      swapGroupId: z.string().optional(),
      positionSwapped: z.boolean().optional(),
});

const CodingState = new StateSchema({
      rawInput: new ReducedValue(z.unknown(), {
            reducer: (_, next) => next,
      }),

      preparedProblem: new ReducedValue(z.custom<PreparedCodingProblem | null>().nullable().default(null), {
            reducer: (_, next) => next,
      }),

      runMetadata: new ReducedValue(
            codingRunMetadataSchema.default({
                  mode: "coding",
                  scenarioId: "",
                  category: "coding",
                  isBenchmark: false,
            }),
            {
                  reducer: (current, next) => ({ ...current, ...next }),
            }
      ),

      model_1: new ReducedValue(z.string().default("groq-gpt-oss-120b"), {
            reducer: (_, next) => next,
      }),

      model_2: new ReducedValue(z.string().default("cohere"), {
            reducer: (_, next) => next,
      }),

      judgeModelName: new ReducedValue(z.string().default("groq-gpt-oss-120b"), {
            reducer: (_, next) => next,
      }),

      autoGenerateEdgeCases: new ReducedValue(z.boolean().default(true), {
            reducer: (_, next) => next,
      }),

      solution_1: new ReducedValue(z.custom<SolverCodeArtifact | null>().nullable().default(null), {
            reducer: (current, next) => next ?? current,
      }),

      solution_2: new ReducedValue(z.custom<SolverCodeArtifact | null>().nullable().default(null), {
            reducer: (current, next) => next ?? current,
      }),

      sandbox_1: new ReducedValue(z.custom<SandboxExecutionReport | null>().nullable().default(null), {
            reducer: (current, next) => next ?? current,
      }),

      sandbox_2: new ReducedValue(z.custom<SandboxExecutionReport | null>().nullable().default(null), {
            reducer: (current, next) => next ?? current,
      }),

      judgeDecision: new ReducedValue(
            z.custom<CodingJudgeDecision | null>().nullable().default(null),
            {
                  reducer: (_, next) => next,
            }
      ),

      prepTimeMs: new ReducedValue(z.number().default(0), {
            reducer: (_, next) => next,
      }),

      sandboxTimeMs: new ReducedValue(z.number().default(0), {
            reducer: (_, next) => next,
      }),

      judgeTimeMs: new ReducedValue(z.number().default(0), {
            reducer: (_, next) => next,
      }),
});

function looksLikePseudocode(code: string, language: string): boolean {
      const trimmed = code.trim();
      if (!trimmed) return true;

      const lang = language.trim().toLowerCase();
      if (lang === "javascript" || lang === "js" || lang === "node") {
            const hasJsSyntax =
                  /\b(const|let|var|function|require|process\.stdin|readline|=>)\b/.test(trimmed);
            const hasPseudocodeMarkers =
                  /(^|\n)\s*(read\s+\w+|#\s*\d+\.|←|→|end\s+if|end\s+for)/i.test(trimmed);
            if (!hasJsSyntax && hasPseudocodeMarkers) return true;
      }

      return false;
}

function extractExecutableCode(
      rawResponse: string,
      extractedCode: string | undefined,
      language: string
): string {
      const lang = language.trim().toLowerCase();
      const fencedRegex = /```([a-zA-Z0-9_-]*)\s*\n([\s\S]*?)```/g;
      const blocks: Array<{ lang: string; content: string }> = [];

      let match: RegExpExecArray | null;
      while ((match = fencedRegex.exec(rawResponse)) !== null) {
            blocks.push({
                  lang: (match[1] ?? "").trim().toLowerCase(),
                  content: (match[2] ?? "").trim(),
            });
      }

      const targetLangs =
            lang === "javascript" || lang === "js"
                  ? ["javascript", "js", "node"]
                  : [lang];

      const preferredBlock = blocks.find(
            (b) => targetLangs.includes(b.lang) && !looksLikePseudocode(b.content, lang)
      );
      if (preferredBlock) {
            return preferredBlock.content;
      }

      const anyNonPseudoBlock = blocks.find(
            (b) => b.content.length > 0 && !looksLikePseudocode(b.content, lang)
      );
      if (anyNonPseudoBlock) {
            return anyNonPseudoBlock.content;
      }

      const fallback = (extractedCode ?? "").trim();
      if (fallback && !looksLikePseudocode(fallback, lang)) {
            return fallback;
      }

      const rawTrimmed = rawResponse.trim();
      if (blocks.length === 0 && rawTrimmed && !looksLikePseudocode(rawTrimmed, lang)) {
            return rawTrimmed;
      }

      return "";
}

function buildCodingSolverPrompt(problem: PreparedCodingProblem): string {
      const sampleCase = problem.testCases[0];
      const normalizedSampleInput = sampleCase
            ? normalizeStdinInput(sampleCase.input)
            : "";

      return [
            `Solve the following ${problem.language} programming problem cleanly and efficiently.`,
            `Time limit: ${problem.timeLimitMs}ms | Memory limit: ${problem.memoryLimitMb}MB`,
            `Return ONLY runnable ${problem.language} code inside a single fenced code block (do not put pseudocode like 'read ...' or '# 1.' inside the code block).`,
            "",
            `Problem: ${problem.title}`,
            problem.prompt,
            ...(normalizedSampleInput
                  ? [
                          "",
                          `Sample runner stdin format (one test case per execution):\n${normalizedSampleInput}`,
                    ]
                  : []),
      ].join("\n");
}

function extractTextFromModelResult(result: unknown): string {
      if (typeof result === "string") return result;
      if (result && typeof result === "object") {
            const r = result as { text?: unknown; content?: unknown };
            if (typeof r.text === "string") return r.text;
            if (typeof r.content === "string") return r.content;
      }
      return String(result ?? "");
}

const prepareProblemNode: GraphNode<typeof CodingState> = async (state) => {
      const writer = getWriter();
      const start = performance.now();

      writer?.({
            event: "coding_problem_loading",
            data: { mode: "coding" },
      });

      const prepared = await loadAndPrepareCodingProblem(state.rawInput);
      const prepTimeMs = Math.round(performance.now() - start);

      writer?.({
            event: "coding_problem_ready",
            data: {
                  scenarioId: prepared.scenarioId,
                  language: prepared.language,
                  difficulty: prepared.difficulty,
                  testCaseCount: prepared.testCases.length,
                  solutionLeakDetected: prepared.solutionLeakDetected,
                  afterModelCutoff: prepared.afterModelCutoff,
                  prepTimeMs,
            },
      });

      const prepMeta = prepared as PreparedCodingProblem & {
            isBenchmark?: boolean;
            swapGroupId?: string;
            positionSwapped?: boolean;
      };

      const resolvedIsBenchmark = Boolean(
            prepMeta.isBenchmark ?? state.runMetadata.isBenchmark ?? false
      );
      const resolvedSwapGroupId =
            prepMeta.swapGroupId ?? state.runMetadata.swapGroupId;
      const resolvedPositionSwapped =
            typeof prepMeta.positionSwapped === "boolean"
                  ? prepMeta.positionSwapped
                  : state.runMetadata.positionSwapped;

      return {
            preparedProblem: prepared,
            runMetadata: {
                  mode: "coding",
                  scenarioId: prepared.scenarioId,
                  category: prepared.category ?? state.runMetadata.category,
                  isBenchmark: resolvedIsBenchmark,
                  ...(resolvedSwapGroupId ? { swapGroupId: resolvedSwapGroupId } : {}),
                  ...(typeof resolvedPositionSwapped === "boolean"
                        ? { positionSwapped: resolvedPositionSwapped }
                        : {}),
            },
            prepTimeMs,
      };
};

async function runSolverBranch(
      solverKey: "solution_1" | "solution_2",
      solverLabel: "solver1" | "solver2",
      modelName: string,
      problem: PreparedCodingProblem
): Promise<SolverCodeArtifact> {
      const writer = getWriter();
      const model = modelRegistry.get(modelName);
      const promptText = buildCodingSolverPrompt(problem);

      writer?.({
            event: "solver_started",
            data: {
                  solver: solverLabel,
                  solverKey,
                  model: model.name,
            },
      });

      const start = performance.now();
      const fnName = problem.entrypoint || "solve";
      const ioInstructions = [
            "Input/Output Rules:",
            "- Each test case is executed in its own run.",
            "- For JavaScript, read ALL of stdin synchronously using `require('fs').readFileSync(0, 'utf8')` (do NOT use `readline` / `rl.on('line')`). For Python, use `sys.stdin.read()`.",
            "- Alternatively, you may define a top-level function named `" + fnName + "(...)` that returns the answer directly.",
            "- If the problem statement mentions `t` test cases, ONLY read `t` if the sample runner stdin format above includes `t` as its first value; otherwise process a single test case.",
            "- Print ONLY the exact required output to stdout (or return it from `" + fnName + "`) with no extra labels or debugging logs.",
            "- Provide runnable code inside a fenced code block, never pseudocode.",
      ].join("\n");

      const rawResult = await model.generate([
            {
                  role: "system",
                  content: [
                        `You are an expert competitive programmer and software engineer. Write accurate, clean, runnable ${problem.language} code.`,
                        ioInstructions,
                  ].join("\n\n"),
            },
            {
                  role: "user",
                  content: `${promptText}\n\n${ioInstructions}`,
            },
      ]);

      const generationTimeMs = Math.round(performance.now() - start);
      const rawText = extractTextFromModelResult(rawResult);
      const extracted = extractCodeFromResponse(rawText);
      const code = extractExecutableCode(rawText, extracted, problem.language);

      const artifact: SolverCodeArtifact = {
            solverKey,
            modelName: model.name,
            code,
            rawResponse: rawText,
            generationTimeMs,
            charLength: code.length,
      };

      writer?.({
            event: "solver_completed",
            data: {
                  solver: solverLabel,
                  solverKey,
                  model: model.name,
                  solution: code,
                  charLength: code.length,
                  generationTimeMs,
            },
      });

      return artifact;
}

const solver1Node: GraphNode<typeof CodingState> = async (state) => {
      if (!state.preparedProblem) {
            throw new Error("Prepared coding problem is missing before solver1");
      }
      const artifact = await runSolverBranch(
            "solution_1",
            "solver1",
            state.model_1,
            state.preparedProblem
      );
      return { solution_1: artifact };
};

const solver2Node: GraphNode<typeof CodingState> = async (state) => {
      if (!state.preparedProblem) {
            throw new Error("Prepared coding problem is missing before solver2");
      }
      const artifact = await runSolverBranch(
            "solution_2",
            "solver2",
            state.model_2,
            state.preparedProblem
      );
      return { solution_2: artifact };
};

const sandboxAndAuditNode: GraphNode<typeof CodingState> = async (state) => {
      const writer = getWriter();
      if (!state.preparedProblem || !state.solution_1 || !state.solution_2) {
            throw new Error("Missing problem or solver outputs before sandbox execution");
      }

      writer?.({
            event: "sandbox_started",
            data: {
                  scenarioId: state.preparedProblem.scenarioId,
            },
      });

      const start = performance.now();
      const [sb1, sb2] = await Promise.all([
            runSandboxForSolver({
                  problem: state.preparedProblem,
                  artifact: state.solution_1,
                  autoGenerateEdgeCases: state.autoGenerateEdgeCases,
            }),
            runSandboxForSolver({
                  problem: state.preparedProblem,
                  artifact: state.solution_2,
                  autoGenerateEdgeCases: state.autoGenerateEdgeCases,
            }),
      ]);
      const sandboxTimeMs = Math.round(performance.now() - start);

      writer?.({
            event: "sandbox_completed",
            data: {
                  sandboxTimeMs,
                  solution_1: {
                        passRate: sb1.passRate,
                        edgeCasePassRate: sb1.edgeCasePassRate,
                        suspiciousPass: sb1.suspiciousPass,
                  },
                  solution_2: {
                        passRate: sb2.passRate,
                        edgeCasePassRate: sb2.edgeCasePassRate,
                        suspiciousPass: sb2.suspiciousPass,
                  },
            },
      });

      return {
            sandbox_1: sb1,
            sandbox_2: sb2,
            sandboxTimeMs,
      };
};

const codingJudgeNode: GraphNode<typeof CodingState> = async (state) => {
      const writer = getWriter();
      if (
            !state.preparedProblem ||
            !state.solution_1 ||
            !state.solution_2 ||
            !state.sandbox_1 ||
            !state.sandbox_2
      ) {
            throw new Error("Missing required state before coding judge evaluation");
      }

      const judge = modelRegistry.get(state.judgeModelName || "groq-gpt-oss-120b");

      writer?.({
            event: "judge_started",
            data: {
                  judge: judge.name,
            },
      });

      const sandboxSummary = JSON.stringify(
            {
                  solution_1: {
                        passRate: state.sandbox_1.passRate,
                        edgeCasePassRate: state.sandbox_1.edgeCasePassRate,
                        passedCount: `${state.sandbox_1.passedCount}/${state.sandbox_1.totalCount}`,
                        maxRuntimeMs: state.sandbox_1.maxRuntimeMs,
                        suspiciousPass: state.sandbox_1.suspiciousPass,
                        suspiciousReasons: state.sandbox_1.suspiciousReasons,
                  },
                  solution_2: {
                        passRate: state.sandbox_2.passRate,
                        edgeCasePassRate: state.sandbox_2.edgeCasePassRate,
                        passedCount: `${state.sandbox_2.passedCount}/${state.sandbox_2.totalCount}`,
                        maxRuntimeMs: state.sandbox_2.maxRuntimeMs,
                        suspiciousPass: state.sandbox_2.suspiciousPass,
                        suspiciousReasons: state.sandbox_2.suspiciousReasons,
                  },
            },
            null,
            2
      );

      const start = performance.now();
      const rawJudge = await judge.generateStructured(
            [
                  {
                        role: "system",
                        content: `You are an objective coding battle judge. Evaluate correctness, edge-case handling, time/space complexity, and audit/sandbox findings. Do not favor Solution 1 or Solution 2 based on length alone. Return only structured JSON matching the schema.`,
                  },
                  {
                        role: "user",
                        content: [
                              `Problem (${state.preparedProblem.language}):`,
                              state.preparedProblem.prompt,
                              "",
                              "Sandbox & Audit Summary:",
                              sandboxSummary,
                              "",
                              "=== SOLUTION 1 ===",
                              state.solution_1.code,
                              "",
                              "=== SOLUTION 2 ===",
                              state.solution_2.code,
                        ].join("\n"),
                  },
            ],
            codingJudgeSchema
      );

      const parsed = codingJudgeSchema.parse(rawJudge);
      const judgeTimeMs = Math.round(performance.now() - start);

      const decision: CodingJudgeDecision = {
            ...parsed,
            judgeTimeMs,
      };

      writer?.({
            event: "judge_completed",
            data: {
                  judge: judge.name,
                  judgeTimeMs,
                  judge_recommendation: decision,
            },
      });

      return {
            judgeDecision: decision,
            judgeTimeMs,
      };
};

const codingGraph = new StateGraph(CodingState)
      .addNode("prepareProblem", prepareProblemNode)
      .addNode("solver1", solver1Node)
      .addNode("solver2", solver2Node)
      .addNode("sandboxAndAudit", sandboxAndAuditNode)
      .addNode("judge", codingJudgeNode)
      .addEdge(START, "prepareProblem")
      .addEdge("prepareProblem", "solver1")
      .addEdge("prepareProblem", "solver2")
      .addEdge(["solver1", "solver2"], "sandboxAndAudit")
      .addEdge("sandboxAndAudit", "judge")
      .addEdge("judge", END)
      .compile();

export default async function graphCodingInvoke(
      rawInput: unknown,
      model1: string = "groq-gpt-oss-120b",
      model2: string = "cohere",
      onEvent?: (event: CodingGraphEvent) => void,
      options?: CodingInvokeOptions
): Promise<CodingBattleRunPayload> {
      const resolvedModel1 = model1 || "groq-gpt-oss-120b";
      const resolvedModel2 = model2 || "cohere";
      const judgeModelName = options?.judgeModelName || "groq-gpt-oss-120b";

      const runMetadata = {
            mode: "coding" as const,
            scenarioId: options?.scenarioId ?? "",
            category: options?.category ?? "coding",
            isBenchmark: options?.isBenchmark ?? false,
            swapGroupId: options?.swapGroupId,
            positionSwapped: options?.positionSwapped,
      };

      const startedAtMs = Date.now();
      const startPerf = performance.now();

      onEvent?.({
            event: "battle_started",
            data: {
                  mode: "coding",
                  model1: resolvedModel1,
                  model2: resolvedModel2,
                  runMetadata,
            },
      });

      const stream = await codingGraph.stream(
            {
                  rawInput,
                  runMetadata,
                  model_1: resolvedModel1,
                  model_2: resolvedModel2,
                  judgeModelName,
                  autoGenerateEdgeCases: options?.autoGenerateEdgeCases ?? true,
            },
            {
                  streamMode: ["updates", "custom"],
            }
      );

      let accumulated: Partial<{
            preparedProblem: PreparedCodingProblem | null;
            runMetadata: typeof runMetadata;
            solution_1: SolverCodeArtifact | null;
            solution_2: SolverCodeArtifact | null;
            sandbox_1: SandboxExecutionReport | null;
            sandbox_2: SandboxExecutionReport | null;
            judgeDecision: CodingJudgeDecision | null;
            prepTimeMs: number;
            sandboxTimeMs: number;
            judgeTimeMs: number;
      }> = {
            runMetadata,
            prepTimeMs: 0,
            sandboxTimeMs: 0,
            judgeTimeMs: 0,
      };

      for await (const chunk of stream) {
            if (Array.isArray(chunk) && chunk[0] === "custom") {
                  onEvent?.(chunk[1] as CodingGraphEvent);
                  continue;
            }

            if (Array.isArray(chunk) && chunk[0] === "updates") {
                  const update = chunk[1] as Record<string, unknown>;
                  for (const nodePatch of Object.values(update)) {
                        if (nodePatch && typeof nodePatch === "object") {
                              accumulated = {
                                    ...accumulated,
                                    ...(nodePatch as Record<string, unknown>),
                              };
                        }
                  }
            }
      }

      const totalTimeMs = Math.round(performance.now() - startPerf);

      if (
            !accumulated.preparedProblem ||
            !accumulated.solution_1 ||
            !accumulated.solution_2 ||
            !accumulated.sandbox_1 ||
            !accumulated.sandbox_2 ||
            !accumulated.judgeDecision
      ) {
            throw new Error("Coding graph completed with incomplete state");
      }

      const sol1 = accumulated.solution_1;
      const sol2 = accumulated.solution_2;
      const sb1 = accumulated.sandbox_1;
      const sb2 = accumulated.sandbox_2;
      const judgeDecision = accumulated.judgeDecision;
      const prep = accumulated.preparedProblem;
      const finalMeta = accumulated.runMetadata ?? runMetadata;

      const payload: CodingBattleRunPayload = {
            prompt: prep.prompt,
            mode: "coding",
            model_1: sol1.modelName,
            model_2: sol2.modelName,
            judgeModel: judgeModelName,
            runMetadata: {
                  ...finalMeta,
                  scenarioId: prep.scenarioId,
                  category: prep.category ?? finalMeta.category,
                  isBenchmark: Boolean(finalMeta.isBenchmark),
            },
            solutions: {
                  solution_1: sol1,
                  solution_2: sol2,
            },
            codingEval: {
                  solution_1_code: sol1.code,
                  solution_2_code: sol2.code,
                  solution_1_pass_rate: sb1.passRate,
                  solution_2_pass_rate: sb2.passRate,
                  edge_case_pass_rate: {
                        solution_1: sb1.edgeCasePassRate,
                        solution_2: sb2.edgeCasePassRate,
                  },
                  winner: judgeDecision.winner,
                  verdict: judgeDecision.verdict,
                  solution_1_score: judgeDecision.solution_1_score,
                  solution_2_score: judgeDecision.solution_2_score,
                  solution_1_reasoning: judgeDecision.solution_1_reasoning,
                  solution_2_reasoning: judgeDecision.solution_2_reasoning,
                  sandbox: {
                        solution_1: sb1,
                        solution_2: sb2,
                  },
                  audit: {
                        solution_1_suspicious_pass: sb1.suspiciousPass,
                        solution_2_suspicious_pass: sb2.suspiciousPass,
                        solution_1_suspicious_reasons: sb1.suspiciousReasons,
                        solution_2_suspicious_reasons: sb2.suspiciousReasons,
                        solution_leak_detected: prep.solutionLeakDetected,
                        leak_signals: prep.leakSignals,
                        after_model_cutoff: prep.afterModelCutoff,
                  },
                  costMetrics: {
                        solution_1_cost_usd: sol1.estimatedCostUsd,
                        solution_2_cost_usd: sol2.estimatedCostUsd,
                        total_cost_usd:
                              sol1.estimatedCostUsd !== undefined || sol2.estimatedCostUsd !== undefined
                                    ? Number(
                                          ((sol1.estimatedCostUsd ?? 0) + (sol2.estimatedCostUsd ?? 0)).toFixed(6)
                                    )
                                    : undefined,
                  },
            },
            responseCharLengths: {
                  solution_1: sol1.charLength,
                  solution_2: sol2.charLength,
            },
            timings: {
                  generationTimeMs: {
                        solution_1: sol1.generationTimeMs,
                        solution_2: sol2.generationTimeMs,
                  },
                  judgeTimeMs: judgeDecision.judgeTimeMs,
                  totalTimeMs,
                  observedEndToEndTiming: true,
                  timingNote: `prep=${accumulated.prepTimeMs ?? 0}ms, sandbox=${accumulated.sandboxTimeMs ?? 0}ms, judge=${judgeDecision.judgeTimeMs}ms (startedAt=${startedAtMs})`,
            },
      };

      onEvent?.({
            event: "battle_completed",
            data: {
                  mode: "coding",
                  totalTimeMs,
                  observedEndToEndTiming: true,
                  payload,
            },
      });

      return payload;
}