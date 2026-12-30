import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, Check, RotateCcw, Search, X } from "lucide-react";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Button } from "@/components/ui/button";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import { resolveModelName } from "@/lib/modelResolver";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { BattleRunItem, LlmCatalogItem } from "@/types/analytics.types";

type ModeFilter = "all" | "coding" | "standard" | "reasoning";
type TimelineGroupKey = "today" | "yesterday" | "thisWeek" | "older";

const MODE_TABS: Array<{ key: ModeFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "coding", label: "Coding" },
  { key: "standard", label: "Standard" },
  { key: "reasoning", label: "Reasoning" },
];

const GROUP_LABELS: Record<TimelineGroupKey, string> = {
  today: "Today",
  yesterday: "Yesterday",
  thisWeek: "This week",
  older: "Older",
};

const GROUP_ORDER: TimelineGroupKey[] = [
  "today",
  "yesterday",
  "thisWeek",
  "older",
];

interface RecentRunsDrawerProps {
  open: boolean;
  runs: BattleRunItem[] | undefined;
  catalog?: LlmCatalogItem[];
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSelectRun: (run: BattleRunItem) => void;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
}

// Extracts the display title for a saved BattleRun item.
function getRunTitle(run: BattleRunItem): string {
  const scenarioId = run.runMetadata?.scenarioId ?? "";
  const promptSnippet = run.prompt
    ? run.prompt.replace(/\s+/g, " ").trim().slice(0, 60)
    : run.input
      ? run.input.replace(/\s+/g, " ").trim().slice(0, 60)
      : "";
  return (
    run.problem?.title ||
    run.runMetadata?.title ||
    run.runMetadata?.problemTitle ||
    run.codingEvaluation?.problemTitle ||
    promptSnippet ||
    (scenarioId && !scenarioId.startsWith("custom_")
      ? scenarioId
      : "Battle Run")
  );
}

// Classifies an ISO timestamp into Today, Yesterday, This week, or Older.
function getTimelineGroup(createdAt?: string): TimelineGroupKey {
  if (!createdAt) return "older";
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "older";

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfTarget = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();

  const dayDiff = Math.round((startOfToday - startOfTarget) / 86_400_000);
  if (dayDiff <= 0) return "today";
  if (dayDiff === 1) return "yesterday";
  if (dayDiff < 7) return "thisWeek";
  return "older";
}

// Renders a floating right-side sheet with search, mode filter, timeline groups, and keyboard navigation.
export function RecentRunsDrawer({
  open,
  runs,
  catalog,
  triggerRef,
  onClose,
  onSelectRun,
  isLoading = false,
  isError = false,
  onRetry,
}: RecentRunsDrawerProps) {
  const prefersReducedMotion = useReducedMotion();
  const [query, setQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");
  const [focusedIdx, setFocusedIdx] = useState(-1);

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Closes the drawer and restores focus to the trigger button.
  const handleClose = useCallback(() => {
    onClose();
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, [onClose, triggerRef]);

  const filteredRuns = useMemo(() => {
    if (!runs) return [];
    const q = query.trim().toLowerCase();
    return runs.filter((run) => {
      const mode = (run.mode || "coding").toLowerCase();
      if (modeFilter !== "all" && mode !== modeFilter) return false;
      if (!q) return true;
      const title = getRunTitle(run).toLowerCase();
      const m1 = resolveModelName(run.model_1, catalog).toLowerCase();
      const m2 = resolveModelName(run.model_2, catalog).toLowerCase();
      return title.includes(q) || m1.includes(q) || m2.includes(q);
    });
  }, [runs, query, modeFilter, catalog]);

  const groupedRuns = useMemo(() => {
    const groups: Record<TimelineGroupKey, BattleRunItem[]> = {
      today: [],
      yesterday: [],
      thisWeek: [],
      older: [],
    };
    for (const run of filteredRuns) {
      groups[getTimelineGroup(run.createdAt)].push(run);
    }
    return GROUP_ORDER.map((key) => ({
      key,
      label: GROUP_LABELS[key],
      items: groups[key],
    })).filter((g) => g.items.length > 0);
  }, [filteredRuns]);

  // Flat ordered list matching the rendered timeline order for ArrowUp/ArrowDown navigation.
  const orderedRuns = useMemo(
    () => groupedRuns.flatMap((g) => g.items),
    [groupedRuns]
  );

  // Sets initial focus on the close button only once when the sheet opens.
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  // Handles Escape, "/" search focus, and ArrowUp/ArrowDown row navigation while open.
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
        return;
      }

      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (
        event.key === "/" &&
        activeTag !== "INPUT" &&
        activeTag !== "TEXTAREA"
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (orderedRuns.length === 0) return;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setFocusedIdx((prev) => {
          const next = prev < orderedRuns.length - 1 ? prev + 1 : 0;
          rowRefs.current[next]?.focus();
          return next;
        });
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setFocusedIdx((prev) => {
          const next = prev > 0 ? prev - 1 : orderedRuns.length - 1;
          rowRefs.current[next]?.focus();
          return next;
        });
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, handleClose, orderedRuns.length]);

  const hasActiveFilter = query.trim().length > 0 || modeFilter !== "all";
  const totalCount = runs?.length ?? 0;

  // Builds a flat index map so rowRefs align cleanly across timeline groups.
  const flatIndexById = useMemo(() => {
    const map = new Map<string, number>();
    orderedRuns.forEach((r, idx) => map.set(r._id, idx));
    return map;
  }, [orderedRuns]);

  const skeletonList = (
    <div className="space-y-2 p-1">
      <Skeleton className="h-3.5 w-16" />
      {Array.from({ length: 5 }).map((_, idx) => (
        <Skeleton key={idx} className="h-16 w-full rounded-[10px]" />
      ))}
    </div>
  );

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0.14 : 0.24,
              ease: [0.23, 1, 0.32, 1],
            }}
            onClick={handleClose}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Recent Arena Runs"
            initial={
              prefersReducedMotion ? { opacity: 0 } : { x: 28, opacity: 0 }
            }
            animate={
              prefersReducedMotion ? { opacity: 1 } : { x: 0, opacity: 1 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : {
                    x: 24,
                    opacity: 0,
                    transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] },
                  }
            }
            transition={{
              duration: prefersReducedMotion ? 0.15 : 0.35,
              ease: [0.23, 1, 0.32, 1],
            }}
            className="fixed inset-2 z-50 flex flex-col overflow-hidden rounded-[16px] border border-border bg-card text-card-foreground shadow-2xl sm:left-auto sm:w-full sm:max-w-[420px]"
          >
            {/* Fixed Top Header, Search & Segmented Filter */}
            <div className="shrink-0 space-y-3 border-b border-border px-4 pt-4 pb-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-baseline gap-2">
                    <h3 className="font-heading text-base font-bold text-foreground">
                      Recent Runs
                    </h3>
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {totalCount}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Select a saved run to inspect in Arena panes.
                  </p>
                </div>

                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={handleClose}
                  aria-label="Close recent runs drawer"
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border/70 bg-background/60 text-muted-foreground transition-all duration-150 hover:bg-muted hover:text-foreground active:scale-95 focus-visible:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Search Input */}
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setFocusedIdx(-1);
                  }}
                  placeholder="Filter by problem or model..."
                  aria-label="Filter recent runs by problem or model"
                  className="arena-field h-9 w-full pl-8.5 pr-9 text-xs"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="absolute right-2 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : (
                  <kbd
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                  >
                    /
                  </kbd>
                )}
              </div>

              {/* Segmented Mode Filter */}
              <div
                role="tablist"
                aria-label="Filter runs by mode"
                className="grid grid-cols-4 rounded-[var(--radius-pill)] border border-border bg-background/60 p-[3px] text-xs"
              >
                {MODE_TABS.map((tab) => {
                  const isActive = modeFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setModeFilter(tab.key);
                        setFocusedIdx(-1);
                      }}
                      className={cn(
                        "relative cursor-pointer rounded-[var(--radius-pill)] py-1.5 text-center text-xs font-medium transition-colors",
                        isActive
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="recent-runs-mode-pill"
                          aria-hidden="true"
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : { duration: 0.2, ease: [0.23, 1, 0.32, 1] }
                          }
                          className="absolute inset-0 rounded-[var(--radius-pill)] border border-border/80 bg-card shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Timeline List Only */}
            <div
              data-lenis-prevent
              className="min-h-0 flex-1 overflow-y-auto px-3 pt-0 pb-3 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            >
              <SkeletonReveal loading={isLoading} skeleton={skeletonList}>
                {isError ? (
                  <div className="mt-3 flex flex-col items-center justify-center rounded-xl border border-border bg-background/40 px-4 py-10 text-center">
                    <AlertCircle className="mb-2 h-5 w-5 text-destructive" />
                    <p className="text-xs font-medium text-foreground">
                      Unable to load recent runs
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Check your connection and try again.
                    </p>
                    {onRetry && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onRetry}
                        className="mt-3 h-8 gap-1.5 rounded-xl text-xs"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Retry</span>
                      </Button>
                    )}
                  </div>
                ) : !runs || runs.length === 0 ? (
                  <div className="mt-3 flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-border px-4 text-center">
                    <p className="text-xs font-medium text-foreground">
                      No recorded runs yet
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Completed Arena battles will appear here.
                    </p>
                  </div>
                ) : groupedRuns.length === 0 ? (
                  <div className="mt-3 flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-border px-4 text-center">
                    <p className="text-xs font-medium text-foreground">
                      No matching runs
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Try a different problem title, model, or mode.
                    </p>
                    {hasActiveFilter && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setQuery("");
                          setModeFilter("all");
                          searchInputRef.current?.focus();
                        }}
                        className="mt-3 h-8 rounded-xl text-xs"
                      >
                        Clear filters
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {groupedRuns.map((group) => (
                      <section key={group.key} aria-label={group.label}>
                        <div className="sticky top-0 z-10 -mx-1 bg-card px-2 pt-2.5 pb-1.5">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {group.label}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {group.items.map((run) => {
                            const flatIdx = flatIndexById.get(run._id) ?? -1;
                            const m1 = resolveModelName(run.model_1, catalog);
                            const m2 = resolveModelName(run.model_2, catalog);
                            const title = getRunTitle(run);
                            const modeLabel = (run.mode || "coding").toLowerCase();
                            const winnerSlot =
                              run.codingEval?.winner ??
                              run.reasoningEval?.judge?.winner ??
                              run.standardEval?.winner ??
                              null;
                            const m1Won = winnerSlot === "solution_1";
                            const m2Won = winnerSlot === "solution_2";

                            return (
                              <button
                                key={run._id}
                                ref={(el) => {
                                  if (flatIdx >= 0) {
                                    rowRefs.current[flatIdx] = el;
                                  }
                                }}
                                type="button"
                                onFocus={() => setFocusedIdx(flatIdx)}
                                onClick={() => {
                                  onSelectRun(run);
                                  handleClose();
                                }}
                                className={cn(
                                  "w-full cursor-pointer rounded-[10px] bg-muted/35 px-3 py-2.5 text-left transition-colors duration-150 hover:bg-muted/75 focus-visible:bg-muted/75 focus-visible:outline-none",
                                  focusedIdx === flatIdx && "bg-muted/75"
                                )}
                              >
                                {/* Line 1: Title + Mode + Relative Time */}
                                <div className="flex items-baseline justify-between gap-3">
                                  <span className="min-w-0 truncate text-xs font-medium text-foreground">
                                    {title}
                                  </span>
                                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                                    {modeLabel} · {formatRelativeTime(run.createdAt)}
                                  </span>
                                </div>

                                {/* Line 2: Model 1 vs Model 2 with Winner Check */}
                                <div className="mt-1.5 flex items-center gap-1.5 text-[11px]">
                                  <span
                                    className={cn(
                                      "flex min-w-0 items-center gap-1.5",
                                      m1Won
                                        ? "font-medium text-foreground"
                                        : "text-muted-foreground"
                                    )}
                                  >
                                    <ModelProviderBadge
                                      modelName={m1}
                                      catalog={catalog}
                                      size="sm"
                                    />
                                    <span className="truncate">{m1}</span>
                                    {m1Won && (
                                      <Check
                                        className="h-3 w-3 shrink-0 text-foreground"
                                        aria-label="Winner"
                                      />
                                    )}
                                  </span>

                                  <span className="shrink-0 text-muted-foreground/70">
                                    vs
                                  </span>

                                  <span
                                    className={cn(
                                      "flex min-w-0 items-center gap-1.5",
                                      m2Won
                                        ? "font-medium text-foreground"
                                        : "text-muted-foreground"
                                    )}
                                  >
                                    <ModelProviderBadge
                                      modelName={m2}
                                      catalog={catalog}
                                      size="sm"
                                    />
                                    <span className="truncate">{m2}</span>
                                    {m2Won && (
                                      <Check
                                        className="h-3 w-3 shrink-0 text-foreground"
                                        aria-label="Winner"
                                      />
                                    )}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </SkeletonReveal>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
