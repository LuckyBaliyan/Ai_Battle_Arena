import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Copy,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  ARENA_PRESETS,
  REASONING_PROMPTS,
  STANDARD_PROMPTS,
  validateCodingProblem,
} from "@/lib/arenaPresets";
import { validateCodingJson } from "@/lib/arenaRunService";
import { resolveModelName } from "@/lib/modelResolver";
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
  const settingsRef = useRef<HTMLDivElement>(null);

  const modelAName = resolveModelName(modelAId, catalog);
  const modelBName = resolveModelName(modelBId, catalog);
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
    <section className="editorial-reveal mx-auto w-full max-w-[920px] rounded-2xl border border-border bg-card">
      {/* Top Bar: Model A vs Model B + Swap + Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <ModelProviderBadge
              modelName={modelAName}
              modelId={modelAId}
              catalog={catalog}
              size="sm"
            />
            <select
              aria-label="Model A"
              value={modelAId}
              onChange={(e) => onChangeModelA(e.target.value)}
              className="cursor-pointer bg-transparent text-xs font-semibold text-foreground focus-visible:outline-none"
            >
              {catalog.map((m) => (
                <option key={m.id} value={m.id} className="bg-card text-foreground">
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <span className="text-xs text-muted-foreground">vs</span>

          <div className="flex items-center gap-2">
            <ModelProviderBadge
              modelName={modelBName}
              modelId={modelBId}
              catalog={catalog}
              size="sm"
            />
            <select
              aria-label="Model B"
              value={modelBId}
              onChange={(e) => onChangeModelB(e.target.value)}
              className="cursor-pointer bg-transparent text-xs font-semibold text-foreground focus-visible:outline-none"
            >
              {catalog.map((m) => (
                <option key={m.id} value={m.id} className="bg-card text-foreground">
                  {m.name}
                </option>
              ))}
            </select>
          </div>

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
                onClick={() => setActiveTab(key)}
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
                <div className="flex flex-wrap items-center gap-5">
                  {ARENA_PRESETS.map((preset) => {
                    const isSelected = problem.scenarioId === preset.scenarioId;
                    return (
                      <button
                        key={preset.scenarioId}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className={`cursor-pointer text-xs transition-colors ${
                          isSelected
                            ? "font-semibold text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {preset.title}
                      </button>
                    );
                  })}
                </div>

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
                      className="h-9 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      Language
                    </label>
                    <select
                      value={problem.language}
                      onChange={(e) => {
                        syncProblem({
                          ...problem,
                          isBenchmark: false,
                          language: e.target.value as ArenaLanguage,
                        });
                        onChangeIsBenchmark(false);
                      }}
                      className="h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs text-foreground focus-visible:border-foreground/35 focus-visible:outline-none"
                    >
                      <option value="javascript">javascript</option>
                      <option value="typescript">typescript</option>
                      <option value="python">python</option>
                      <option value="java">java</option>
                      <option value="cpp">cpp</option>
                    </select>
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
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-muted-foreground">
                    Prompt
                  </label>
                  <textarea
                    rows={3}
                    value={problem.prompt}
                    onChange={(e) => {
                      syncProblem({
                        ...problem,
                        isBenchmark: false,
                        prompt: e.target.value,
                      });
                      onChangePromptText(e.target.value);
                      onChangeIsBenchmark(false);
                    }}
                    className="w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground focus-visible:border-foreground/35 focus-visible:outline-none"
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
                        <select
                          value={tc.isEdgeCase ? "edge" : "provided"}
                          onChange={(e) => {
                            const isEdge = e.target.value === "edge";
                            handleUpdateCase(idx, {
                              isEdgeCase: isEdge,
                              source: isEdge ? "adversarial" : "provided",
                            });
                          }}
                          className="h-8 rounded-xl border border-border bg-background px-2 text-xs text-foreground focus-visible:border-foreground/35 focus-visible:outline-none"
                        >
                          <option value="provided">Provided</option>
                          <option value="edge">Edge</option>
                        </select>
                        <Input
                          value={tc.input}
                          onChange={(e) =>
                            handleUpdateCase(idx, { input: e.target.value })
                          }
                          placeholder='s = "(()"'
                          className={`h-8 font-mono text-xs ${
                            !tc.input.trim() ? "border-destructive" : ""
                          }`}
                        />
                        <Input
                          value={tc.expectedOutput}
                          onChange={(e) =>
                            handleUpdateCase(idx, {
                              expectedOutput: e.target.value,
                            })
                          }
                          placeholder="2"
                          className={`h-8 font-mono text-xs ${
                            !tc.expectedOutput.trim()
                              ? "border-destructive"
                              : ""
                          }`}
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
              <div className="space-y-2">
                {jsonErrors.length > 0 && (
                  <p className="text-xs text-destructive">
                    {jsonErrors.join(" · ")}
                  </p>
                )}
                <textarea
                  rows={10}
                  value={rawJsonDraft}
                  onChange={(e) => handleJsonEdit(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs text-foreground focus-visible:border-foreground/35 focus-visible:outline-none"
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
            <div className="flex flex-wrap items-center gap-4">
              {(mode === "reasoning"
                ? REASONING_PROMPTS
                : STANDARD_PROMPTS
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onChangePromptText(preset.prompt);
                    syncProblem({ ...problem, scenarioId: preset.id });
                  }}
                  className={`cursor-pointer text-xs transition-colors ${
                    promptText === preset.prompt
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {preset.title}
                </button>
              ))}
            </div>

            <textarea
              rows={4}
              value={promptText}
              onChange={(e) => onChangePromptText(e.target.value)}
              placeholder={`Enter a ${mode} prompt...`}
              className="w-full rounded-xl border border-border bg-background p-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/70 focus-visible:border-foreground/35 focus-visible:outline-none"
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
                <select
                  value={judgeModel}
                  onChange={(e) => onChangeJudgeModel(e.target.value)}
                  className="h-8 w-full rounded-xl border border-border bg-background px-2 text-xs text-foreground focus-visible:border-foreground/35 focus-visible:outline-none"
                >
                  {catalog.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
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
                      className="h-8 text-xs tabular-nums"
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
                      className="h-8 text-xs tabular-nums"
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
