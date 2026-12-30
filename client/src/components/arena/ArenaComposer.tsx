import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Copy,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  ARENA_PRESETS,
  REASONING_PROMPTS,
  STANDARD_PROMPTS,
  validateCodingProblem,
} from "@/lib/arenaPresets";
import { validateCodingJson } from "@/lib/arenaRunService";
import type { LlmCatalogItem } from "@/types/analytics.types";
import type {
  ArenaLanguage,
  ArenaMode,
  ArenaProblemSpec,
  ArenaTestCase,
} from "@/types/arena.types";

type ComposerTab = "presets" | "form" | "json";

interface ArenaComposerProps {
  mode: ArenaMode;
  catalog: LlmCatalogItem[];
  modelAId: string;
  modelBId: string;
  judgeModel: string;
  positionSwap: boolean;
  isBenchmark: boolean;
  problem: ArenaProblemSpec;
  promptText: string;
  isRunning: boolean;
  hasExistingResult?: boolean;
  onChangeModelA: (id: string) => void;
  onChangeModelB: (id: string) => void;
  onSwapModels: () => void;
  onChangeJudgeModel: (id: string) => void;
  onChangePositionSwap: (val: boolean) => void;
  onChangeIsBenchmark: (val: boolean) => void;
  onChangeProblem: (next: ArenaProblemSpec) => void;
  onChangePromptText: (next: string) => void;
  onBackToResults?: () => void;
  onRunBattle: () => void;
}

const STANDARD_TOPIC_OPTIONS = [
  "Architecture",
  "Distributed Systems",
  "Database Internals",
  "Security & Auth",
  "Performance",
];

const REASONING_TOPIC_OPTIONS = [
  "Logic & Proofs",
  "Algorithm Analysis",
  "Concurrency",
  "Probability & Math",
  "System Trade-offs",
];

const AI_JSON_PROMPT_TEMPLATE = `Convert the following coding problem into ONLY a valid JSON object matching this exact schema (no markdown fences, no extra text):
{
  "scenarioId": "custom_problem_slug",
  "title": "Problem Title",
  "language": "javascript",
  "entrypoint": "solve",
  "complexityHint": "O(n)",
  "prompt": "Full problem statement including input/output format and constraints.",
  "timeLimitMs": 3000,
  "memoryLimitMb": 256,
  "isBenchmark": false,
  "testCases": [
    {
      "id": "tc_1",
      "input": "exact input string (use \\n for multi-line Codeforces stdin, or JSON/named args like nums = [1,2], target = 3)",
      "expectedOutput": "exact expected output string",
      "isEdgeCase": false,
      "source": "provided"
    }
  ]
}
Include all sample test cases plus 2 edge cases (with "isEdgeCase": true, "source": "adversarial").

Problem:
<PASTE PROBLEM HERE>`;

// Renders a scrollable textarea with hidden scrollbars, vertical-only resize, and top/bottom overflow fades.
const ArenaScrollTextarea = forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
    invalid?: boolean;
    shellClassName?: string;
  }
>(function ArenaScrollTextarea(
  { className, shellClassName, invalid, value, onScroll, onInput, ...props },
  forwardedRef
) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);
  const [fadeTop, setFadeTop] = useState(false);
  const [fadeBottom, setFadeBottom] = useState(false);

  const syncFades = useCallback((el: HTMLTextAreaElement | null) => {
    if (!el) return;
    setFadeTop(el.scrollTop > 4);
    setFadeBottom(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  }, []);

  const setRefs = useCallback(
    (node: HTMLTextAreaElement | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
      syncFades(node);
    },
    [forwardedRef, syncFades]
  );

  useEffect(() => {
    syncFades(innerRef.current);
  }, [value, syncFades]);

  return (
    <div
      data-invalid={invalid ? "true" : undefined}
      className={`arena-textarea-shell ${shellClassName ?? ""}`}
    >
      <textarea
        ref={setRefs}
        data-lenis-prevent
        value={value}
        onScroll={(e) => {
          syncFades(e.currentTarget);
          onScroll?.(e);
        }}
        onInput={(e) => {
          syncFades(e.currentTarget);
          onInput?.(e);
        }}
        className={`arena-textarea ${className ?? ""}`}
        {...props}
      />
      <div
        aria-hidden="true"
        className="arena-fade-top"
        style={{ opacity: fadeTop ? 1 : 0 }}
      />
      <div
        aria-hidden="true"
        className="arena-fade-bottom"
        style={{ opacity: fadeBottom ? 1 : 0 }}
      />
    </div>
  );
});

// Renders the unified Battle Composer card matching the Coding composer reference and supporting Standard/Reasoning.
export function ArenaComposer({
  mode,
  catalog,
  modelAId,
  modelBId,
  judgeModel,
  positionSwap,
  isBenchmark,
  problem,
  promptText,
  isRunning,
  hasExistingResult = false,
  onChangeModelA,
  onChangeModelB,
  onSwapModels,
  onChangeJudgeModel,
  onChangePositionSwap,
  onChangeIsBenchmark,
  onChangeProblem,
  onChangePromptText,
  onBackToResults,
  onRunBattle,
}: ArenaComposerProps) {
  const [activeTab, setActiveTab] = useState<ComposerTab>("presets");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rawJsonDraft, setRawJsonDraft] = useState(() =>
    JSON.stringify(problem, null, 2)
  );
  const [jsonErrors, setJsonErrors] = useState<string[]>([]);
  const [promptCopied, setPromptCopied] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const textPromptRef = useRef<HTMLTextAreaElement>(null);

  const isSameModel = modelAId === modelBId;

  const codingErrors =
    mode === "coding" ? validateCodingProblem(problem) : [];
  const canRun =
    !isRunning &&
    (mode === "coding"
      ? codingErrors.length === 0 && jsonErrors.length === 0
      : promptText.trim().length > 0);

  // Closes the Settings popover on outside click or Escape key.
  useEffect(() => {
    if (!settingsOpen) return;
    function handlePointerDown(event: MouseEvent) {
      if (
        settingsRef.current &&
        !settingsRef.current.contains(event.target as Node)
      ) {
        setSettingsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSettingsOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [settingsOpen]);

  // Copies the AI JSON prompt template to clipboard so users can convert complex problems with an external AI.
  async function handleCopyAiPrompt() {
    try {
      await navigator.clipboard.writeText(AI_JSON_PROMPT_TEMPLATE);
      setPromptCopied(true);
      window.setTimeout(() => setPromptCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  // Synchronizes problem changes into both parent state and the Raw JSON editor.
  function syncProblem(next: ArenaProblemSpec) {
    onChangeProblem(next);
    setRawJsonDraft(JSON.stringify(next, null, 2));
    setJsonErrors([]);
  }

  // Selects a Coding preset and populates its prompt and test cases.
  function handleSelectPreset(preset: ArenaProblemSpec) {
    syncProblem({ ...preset });
    onChangePromptText(preset.prompt);
    onChangeIsBenchmark(preset.isBenchmark);
  }

  // Switches to an editable custom problem template and opens the Form builder.
  function handleSelectCustomProblem() {
    const isAlreadyCustom = !ARENA_PRESETS.some(
      (p) => p.scenarioId === problem.scenarioId
    );
    if (!isAlreadyCustom) {
      const customProblem: ArenaProblemSpec = {
        scenarioId: `custom_${Date.now().toString(36)}`,
        title: "",
        language: problem.language,
        entrypoint: "solve",
        complexityHint: "",
        prompt: "",
        timeLimitMs: problem.timeLimitMs,
        memoryLimitMb: problem.memoryLimitMb,
        isBenchmark: false,
        testCases: [
          {
            id: `tc_${Date.now().toString(36)}`,
            input: "",
            expectedOutput: "",
            isEdgeCase: false,
            source: "provided",
          },
        ],
      };
      syncProblem(customProblem);
      onChangePromptText("");
      onChangeIsBenchmark(false);
    }
    setActiveTab("form");
  }

  // Appends a new test case row and marks custom edits non-benchmark.
  function handleAddCase() {
    const nextCase: ArenaTestCase = {
      id: `tc_${Date.now().toString(36)}`,
      input: "",
      expectedOutput: "",
      isEdgeCase: false,
      source: "provided",
    };
    syncProblem({
      ...problem,
      isBenchmark: false,
      testCases: [...problem.testCases, nextCase],
    });
    onChangeIsBenchmark(false);
  }

  // Duplicates a test case row inline.
  function handleDuplicateCase(idx: number) {
    const target = problem.testCases[idx];
    if (!target) return;
    const copy: ArenaTestCase = {
      ...target,
      id: `tc_${Date.now().toString(36)}`,
    };
    const nextCases = [...problem.testCases];
    nextCases.splice(idx + 1, 0, copy);
    syncProblem({ ...problem, isBenchmark: false, testCases: nextCases });
    onChangeIsBenchmark(false);
  }

  // Removes a test case row by index.
  function handleRemoveCase(idx: number) {
    syncProblem({
      ...problem,
      isBenchmark: false,
      testCases: problem.testCases.filter((_, i) => i !== idx),
    });
    onChangeIsBenchmark(false);
  }

  // Updates an individual test case field inline.
  function handleUpdateCase(idx: number, patch: Partial<ArenaTestCase>) {
    const nextCases = problem.testCases.map((tc, i) =>
      i === idx ? { ...tc, ...patch } : tc
    );
    syncProblem({ ...problem, isBenchmark: false, testCases: nextCases });
    onChangeIsBenchmark(false);
  }

  // Validates Raw JSON edits via validateCodingJson and updates problem state when valid.
  function handleJsonEdit(text: string) {
    setRawJsonDraft(text);
    const res = validateCodingJson(text);
    if (!res.valid || !res.spec) {
      setJsonErrors(res.errors);
      return;
    }
    setJsonErrors([]);
    onChangeProblem({ ...problem, ...res.spec });
  }

  return (
    <section className="editorial-reveal w-full rounded-2xl border border-border bg-card">
      {/* Top Bar: Model A vs Model B + Swap + Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            ariaLabel="Model A"
            value={modelAId}
            onValueChange={onChangeModelA}
            placeholder="Select model"
            options={catalog.map((m) => ({
              value: m.id,
              label: m.name,
              icon: (
                <ModelProviderBadge
                  modelName={m.name}
                  modelId={m.id}
                  catalog={catalog}
                  size="sm"
                />
              ),
            }))}
          />

          <span className="text-xs text-muted-foreground">vs</span>

          <Select
            ariaLabel="Model B"
            value={modelBId}
            onValueChange={onChangeModelB}
            placeholder="Select model"
            options={catalog.map((m) => ({
              value: m.id,
              label: m.name,
              icon: (
                <ModelProviderBadge
                  modelName={m.name}
                  modelId={m.id}
                  catalog={catalog}
                  size="sm"
                />
              ),
            }))}
          />

          <button
            type="button"
            onClick={onSwapModels}
            aria-label="Swap models"
            title="Swap Model A and Model B"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {mode === "coding" && (
          <div
            role="tablist"
            aria-label="Coding composer view"
            className="flex items-center gap-4 text-xs"
          >
            {(
              [
                ["presets", "Presets"],
                ["form", "Form"],
                ["json", "JSON"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => {
                  if (key === "json") {
                    setRawJsonDraft(JSON.stringify(problem, null, 2));
                    setJsonErrors([]);
                  }
                  setActiveTab(key);
                }}
                className={`cursor-pointer border-b-2 pb-1 font-medium transition-colors ${
                  activeTab === key
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Same-Model Self-Play Warning */}
      {isSameModel && (
        <div className="flex items-center gap-2 border-b border-border bg-amber-500/10 px-5 py-2 text-xs text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Model A and Model B are identical (self-play mode).</span>
        </div>
      )}

      {/* Composer Body */}
      <div className="space-y-5 px-5 py-5">
        {mode === "coding" ? (
          <>
            {activeTab === "presets" && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {ARENA_PRESETS.map((preset) => {
                    const isSelected = problem.scenarioId === preset.scenarioId;
                    return (
                      <button
                        key={preset.scenarioId}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className={`inline-flex cursor-pointer items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          isSelected
                            ? "border-foreground/30 bg-muted text-foreground"
                            : "border-border/70 bg-card/50 text-muted-foreground hover:border-border hover:text-foreground"
                        }`}
                      >
                        {preset.title}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleSelectCustomProblem}
                    className={`inline-flex cursor-pointer items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      !ARENA_PRESETS.some(
                        (p) => p.scenarioId === problem.scenarioId
                      )
                        ? "border-primary/45 bg-primary/10 text-primary"
                        : "border-border/70 bg-card/50 text-muted-foreground hover:border-border hover:text-foreground"
                    }`}
                  >
                    + Custom problem
                  </button>
                </div>

                {!ARENA_PRESETS.some(
                  (p) => p.scenarioId === problem.scenarioId
                ) && (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs">
                    <span className="truncate font-medium text-foreground">
                      {problem.title || "Custom problem"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("form")}
                      className="shrink-0 cursor-pointer text-primary hover:underline"
                    >
                      Edit in Form
                    </button>
                  </div>
                )}

                <p className="text-sm leading-relaxed text-foreground/90">
                  {problem.prompt}
                </p>

                <div className="space-y-2 border-t border-border/70 pt-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Test cases</span>
                    <button
                      type="button"
                      onClick={() => {
                        handleAddCase();
                        setActiveTab("form");
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add case</span>
                    </button>
                  </div>

                  <div className="divide-y divide-border/70">
                    {problem.testCases.map((tc, idx) => (
                      <div
                        key={tc.id}
                        className="grid grid-cols-[72px_1fr_auto_24px] items-center gap-3 py-2 text-xs"
                      >
                        <span className="text-muted-foreground">
                          {tc.isEdgeCase ? "Edge" : "Provided"}
                        </span>
                        <span className="truncate font-mono text-foreground">
                          {tc.input || "—"}
                        </span>
                        <span className="font-mono tabular-nums text-foreground">
                          {tc.expectedOutput || "—"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCase(idx)}
                          aria-label={`Remove test case ${idx + 1}`}
                          className="inline-flex cursor-pointer items-center justify-center text-muted-foreground hover:text-destructive"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {activeTab === "form" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
                  <span>
                    Complex multi-input Codeforces or LeetCode problem? Ask your AI to format it as JSON and paste it in the{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setRawJsonDraft(JSON.stringify(problem, null, 2));
                        setJsonErrors([]);
                        setActiveTab("json");
                      }}
                      className="cursor-pointer font-medium text-primary hover:underline"
                    >
                      JSON tab
                    </button>
                    .
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      Title
                    </label>
                    <Input
                      value={problem.title}
                      onChange={(e) => {
                        syncProblem({
                          ...problem,
                          scenarioId: `custom_${Date.now().toString(36)}`,
                          isBenchmark: false,
                          title: e.target.value,
                        });
                        onChangeIsBenchmark(false);
                      }}
                      placeholder="Problem title"
                      className="arena-field h-9 text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      Language
                    </label>
                    <Select
                      ariaLabel="Language"
                      value={problem.language}
                      onValueChange={(val) => {
                        syncProblem({
                          ...problem,
                          isBenchmark: false,
                          language: val as ArenaLanguage,
                        });
                        onChangeIsBenchmark(false);
                      }}
                      showCheckCircle={false}
                      className="w-full"
                      triggerClassName="arena-field h-9 w-full rounded-[8px]"
                      options={[
                        { value: "javascript", label: "javascript" },
                        { value: "typescript", label: "typescript" },
                        { value: "python", label: "python" },
                        { value: "java", label: "java" },
                        { value: "cpp", label: "cpp" },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      Entrypoint
                    </label>
                    <Input
                      value={problem.entrypoint}
                      onChange={(e) => {
                        syncProblem({
                          ...problem,
                          isBenchmark: false,
                          entrypoint: e.target.value,
                        });
                        onChangeIsBenchmark(false);
                      }}
                      className="arena-field h-9 font-mono text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-muted-foreground">
                    Prompt
                  </label>
                  <ArenaScrollTextarea
                    rows={3}
                    value={problem.prompt}
                    placeholder="Describe the coding problem, constraints, and expected I/O..."
                    onChange={(e) => {
                      syncProblem({
                        ...problem,
                        isBenchmark: false,
                        prompt: e.target.value,
                      });
                      onChangePromptText(e.target.value);
                      onChangeIsBenchmark(false);
                    }}
                    className="min-h-[104px] max-h-[320px] p-3 text-xs leading-relaxed"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      Test cases ({problem.testCases.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddCase}
                      className="inline-flex cursor-pointer items-center gap-1 text-muted-foreground hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add case</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {problem.testCases.map((tc, idx) => (
                      <div
                        key={tc.id}
                        className="grid grid-cols-1 gap-2 sm:grid-cols-[100px_1fr_1fr_auto] sm:items-center"
                      >
                        <Select
                          ariaLabel={`Test case ${idx + 1} type`}
                          value={tc.isEdgeCase ? "edge" : "provided"}
                          onValueChange={(val) => {
                            const isEdge = val === "edge";
                            handleUpdateCase(idx, {
                              isEdgeCase: isEdge,
                              source: isEdge ? "adversarial" : "provided",
                            });
                          }}
                          showCheckCircle={false}
                          className="w-full"
                          triggerClassName="arena-field h-8 w-full rounded-[8px]"
                          options={[
                            { value: "provided", label: "Provided" },
                            { value: "edge", label: "Edge" },
                          ]}
                        />
                        <Input
                          value={tc.input}
                          onChange={(e) =>
                            handleUpdateCase(idx, { input: e.target.value })
                          }
                          placeholder='s = "(()"'
                          data-invalid={!tc.input.trim() ? "true" : undefined}
                          className="arena-field h-8 font-mono text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
                        />
                        <Input
                          value={tc.expectedOutput}
                          onChange={(e) =>
                            handleUpdateCase(idx, {
                              expectedOutput: e.target.value,
                            })
                          }
                          placeholder="2"
                          data-invalid={
                            !tc.expectedOutput.trim() ? "true" : undefined
                          }
                          className="arena-field h-8 font-mono text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
                        />
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDuplicateCase(idx)}
                            title="Duplicate test case"
                            className="cursor-pointer rounded p-1.5 text-muted-foreground hover:text-foreground"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveCase(idx)}
                            title="Remove test case"
                            className="cursor-pointer rounded p-1.5 text-muted-foreground hover:text-destructive"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "json" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-muted/30 px-3.5 py-2.5 text-xs">
                  <div className="space-y-0.5">
                    <p className="font-medium text-foreground">
                      Generate JSON with your AI assistant
                    </p>
                    <p className="text-muted-foreground">
                      For multi-input Codeforces or LeetCode problems, copy this prompt to any AI with your question and paste the returned JSON below.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyAiPrompt}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    {promptCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Copied prompt</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>Copy AI prompt</span>
                      </>
                    )}
                  </button>
                </div>
                {jsonErrors.length > 0 && (
                  <p className="text-xs text-destructive">
                    {jsonErrors.join(" · ")}
                  </p>
                )}
                <ArenaScrollTextarea
                  rows={10}
                  wrap="off"
                  invalid={jsonErrors.length > 0}
                  value={rawJsonDraft}
                  placeholder='{"title": "...", "prompt": "...", "testCases": []}'
                  onChange={(e) => handleJsonEdit(e.target.value)}
                  className="min-h-[240px] max-h-[420px] overflow-x-auto p-3 font-mono text-xs leading-relaxed whitespace-pre"
                />
              </div>
            )}

            {codingErrors.length > 0 && (
              <p className="text-xs text-destructive">
                {codingErrors[0]}
              </p>
            )}
          </>
        ) : (
          /* Standard / Reasoning Prompt Composer */
          <div className="space-y-4">
            {(() => {
              const modePresets =
                mode === "reasoning" ? REASONING_PROMPTS : STANDARD_PROMPTS;
              const topicOptions =
                mode === "reasoning"
                  ? REASONING_TOPIC_OPTIONS
                  : STANDARD_TOPIC_OPTIONS;
              const isCustomPrompt = !modePresets.some(
                (p) => p.prompt === promptText
              );
              return (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    {modePresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onChangePromptText(preset.prompt);
                          syncProblem({
                            ...problem,
                            scenarioId: preset.id,
                            title: preset.title,
                            prompt: preset.prompt,
                            isBenchmark: true,
                          });
                          onChangeIsBenchmark(true);
                        }}
                        className={`inline-flex cursor-pointer items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          promptText === preset.prompt
                            ? "border-foreground/30 bg-muted text-foreground"
                            : "border-border/70 bg-card/50 text-muted-foreground hover:border-border hover:text-foreground"
                        }`}
                      >
                        {preset.title}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        if (!isCustomPrompt) {
                          onChangePromptText("");
                        }
                        syncProblem({
                          ...problem,
                          scenarioId: `custom_${Date.now().toString(36)}`,
                          title: isCustomPrompt ? problem.title : "",
                          prompt: isCustomPrompt ? promptText : "",
                          isBenchmark: false,
                        });
                        onChangeIsBenchmark(false);
                        textPromptRef.current?.focus();
                      }}
                      className={`inline-flex cursor-pointer items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        isCustomPrompt
                          ? "border-primary/45 bg-primary/10 text-primary"
                          : "border-border/70 bg-card/50 text-muted-foreground hover:border-border hover:text-foreground"
                      }`}
                    >
                      + Custom prompt
                    </button>
                  </div>

                  {/* Scenario / Problem Title + Quick Topic Capsules */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        Scenario title
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {topicOptions.map((topic) => {
                          const activeTopic = problem.title === topic;
                          return (
                            <button
                              key={topic}
                              type="button"
                              onClick={() => {
                                syncProblem({
                                  ...problem,
                                  title: topic,
                                  isBenchmark: false,
                                });
                                onChangeIsBenchmark(false);
                              }}
                              className={`inline-flex cursor-pointer items-center rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                                activeTopic
                                  ? "border-foreground/30 bg-muted text-foreground"
                                  : "border-border/60 bg-card/40 text-muted-foreground hover:border-border hover:text-foreground"
                              }`}
                            >
                              {topic}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <Input
                      value={problem.title}
                      onChange={(e) => {
                        syncProblem({
                          ...problem,
                          title: e.target.value,
                          isBenchmark: false,
                        });
                        onChangeIsBenchmark(false);
                      }}
                      placeholder={`Enter a ${mode} scenario title or pick a topic above...`}
                      className="arena-field h-9 text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
                    />
                  </div>
                </>
              );
            })()}

            <ArenaScrollTextarea
              ref={textPromptRef}
              rows={4}
              value={promptText}
              onChange={(e) => {
                const nextText = e.target.value;
                onChangePromptText(nextText);
                const modePresets =
                  mode === "reasoning" ? REASONING_PROMPTS : STANDARD_PROMPTS;
                const matched = modePresets.find((p) => p.prompt === nextText);
                if (!matched && problem.isBenchmark) {
                  syncProblem({
                    ...problem,
                    scenarioId: `custom_${Date.now().toString(36)}`,
                    isBenchmark: false,
                  });
                  onChangeIsBenchmark(false);
                }
              }}
              placeholder={`Enter a ${mode} prompt...`}
              className="min-h-[120px] max-h-[340px] p-3 text-sm leading-relaxed"
            />
          </div>
        )}
      </div>

      {/* Bottom Action Bar: Settings Popover + Run Battle */}
      <div className="flex items-center justify-between border-t border-border px-5 py-3.5">
        <div ref={settingsRef} className="relative">
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-expanded={settingsOpen}
            className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Settings</span>
          </button>

          {settingsOpen && (
            <div className="absolute bottom-10 left-0 z-30 w-72 space-y-3 rounded-2xl border border-border bg-popover p-4 text-xs text-popover-foreground shadow-xl">
              <div>
                <label className="mb-1 block text-[11px] text-muted-foreground">
                  Judge model
                </label>
                <Select
                  ariaLabel="Judge model"
                  value={judgeModel}
                  onValueChange={onChangeJudgeModel}
                  showCheckCircle={false}
                  className="w-full"
                  triggerClassName="arena-field h-8 w-full rounded-[8px]"
                  options={catalog.map((m) => ({
                    value: m.id,
                    label: m.name,
                  }))}
                />
              </div>

              {mode === "coding" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      Time limit (ms)
                    </label>
                    <Input
                      type="number"
                      value={problem.timeLimitMs}
                      onChange={(e) =>
                        syncProblem({
                          ...problem,
                          timeLimitMs: Number(e.target.value) || 0,
                        })
                      }
                      className="arena-field h-8 text-xs tabular-nums focus-visible:ring-0 focus-visible:ring-offset-0"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      Memory (MB)
                    </label>
                    <Input
                      type="number"
                      value={problem.memoryLimitMb}
                      onChange={(e) =>
                        syncProblem({
                          ...problem,
                          memoryLimitMb: Number(e.target.value) || 0,
                        })
                      }
                      className="arena-field h-8 text-xs tabular-nums focus-visible:ring-0 focus-visible:ring-offset-0"
                    />
                  </div>
                </div>
              )}

              <label className="flex cursor-pointer items-center justify-between pt-1">
                <span>Position-Swap (2 legs)</span>
                <Switch
                  checked={positionSwap}
                  onCheckedChange={onChangePositionSwap}
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between">
                <span>Benchmark run</span>
                <Switch
                  checked={isBenchmark}
                  onCheckedChange={(val) => {
                    onChangeIsBenchmark(val);
                    syncProblem({ ...problem, isBenchmark: val });
                  }}
                />
              </label>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {hasExistingResult && onBackToResults && (
            <Button
              type="button"
              variant="outline"
              onClick={onBackToResults}
              className="rounded-xl px-4 transition-transform active:scale-[0.98]"
            >
              Back to results
            </Button>
          )}
          <Button
            type="button"
            disabled={!canRun}
            onClick={onRunBattle}
            className="rounded-xl px-5 transition-transform active:scale-[0.98]"
          >
            Run battle
          </Button>
        </div>
      </div>
    </section>
  );
}
