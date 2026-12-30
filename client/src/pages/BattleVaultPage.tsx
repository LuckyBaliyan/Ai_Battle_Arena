import { useEffect, useMemo, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Flag,
  HelpCircle,
  LayoutGrid,
  List,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { DashboardHeader } from "@/components/analytics/DashboardHeader";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatRelativeTime } from "@/lib/utils";
import {
  applyVaultCardMove,
  buildVaultBoardColumns,
  loadVaultStore,
  mapRunsToVaultItems,
  saveVaultStore,
  VAULT_COLUMN_LIMIT,
  VAULT_COLUMNS,
  type VaultBattleItem,
  type VaultColumnKey,
  type VaultIntegrityFlag,
  type VaultPersistedStore,
  type VaultScopeKey,
} from "@/lib/vaultAdapter";
import {
  useDeleteBattleRunMutation,
  useGetLlmsQuery,
  useGetRecentRunsQuery,
} from "@/store/apiSlice";

type VaultViewMode = "recent" | "all";
type VerdictFilter = "all" | "winner" | "tie";
type IntegrityFilter = "all" | "clean" | "flagged";

const PAGE_STEP = 10;

/**
 * Tracks the user's prefers-reduced-motion media query preference.
 */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

/**
 * Formats a 0..1 sandbox pass rate to 2 decimal places or returns "—" when unavailable.
 */
function formatPassRate(passRate: number | null): string {
  if (passRate === null || !Number.isFinite(passRate)) return "—";
  return passRate.toFixed(2);
}

/**
 * Formats a 0..10 judge score to 1 decimal place or returns "—" when unavailable.
 */
function formatJudgeScore(judgeScore: number | null): string {
  if (judgeScore === null || !Number.isFinite(judgeScore)) return "—";
  return judgeScore.toFixed(1);
}

/**
 * Formats latency in milliseconds into seconds (e.g. 3.7s) or "—" when missing.
 */
function formatLatencySeconds(latencyMs: number | null): string {
  if (latencyMs === null || !Number.isFinite(latencyMs) || latencyMs <= 0) return "—";
  return `${(latencyMs / 1000).toFixed(1)}s`;
}

/**
 * Returns the visual icon for a given Battle Vault column header.
 */
function renderColumnIcon(key: VaultColumnKey) {
  if (key === "pinned") return <Star className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />;
  if (key === "recent") return <Clock className="h-3.5 w-3.5 text-primary" />;
  if (key === "flagged") return <Flag className="h-3.5 w-3.5 text-destructive" />;
  return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />;
}

/**
 * Returns theme-aware badge classes for integrity status pills.
 */
function getIntegrityBadgeClass(integrity: VaultIntegrityFlag): string {
  if (integrity === "Clean") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
  }
  return "border-destructive/35 bg-destructive/10 text-destructive";
}

/**
 * Renders the Battle Vault page with Recent (capped 5-slot per-mode Kanban) and All (audit table + expander) views.
 */
export function BattleVaultPage() {
  const prefersReducedMotion = usePrefersReducedMotion();

  const [viewMode, setViewMode] = useState<VaultViewMode>("recent");
  const [modeFilter, setModeFilter] = useState<VaultScopeKey>("all");
  const [modelFilter, setModelFilter] = useState<string>("all");
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>("all");
  const [integrityFilter, setIntegrityFilter] = useState<IntegrityFilter>("all");
  const [pinnedOnly, setPinnedOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_STEP);

  const [vaultStore, setVaultStore] = useState<VaultPersistedStore>(() => loadVaultStore());
  const [dragState, setDragState] = useState<{ id: string; sourceCol: VaultColumnKey } | null>(
    null,
  );
  const [dragOverColumn, setDragOverColumn] = useState<VaultColumnKey | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<VaultBattleItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { data: runsData, isLoading: isRunsLoading, isError: isRunsError } = useGetRecentRunsQuery({
    scope: "user",
    limit: 200,
  });
  const { data: llmsData } = useGetLlmsQuery();
  const [deleteBattleRun, { isLoading: isDeleting }] = useDeleteBattleRunMutation();
  const catalog = useMemo(() => llmsData?.models ?? [], [llmsData]);

  // Closes the delete confirmation popup on Escape when not actively deleting.
  useEffect(() => {
    if (!pendingDelete || isDeleting) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPendingDelete(null);
        setDeleteError(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pendingDelete, isDeleting]);

  /**
   * Deletes the selected battle run via the backend API and cleans any persisted column overrides.
   */
  const handleConfirmDelete = async () => {
    if (!pendingDelete || isDeleting) return;
    setDeleteError(null);
    const targetId = pendingDelete.id;
    try {
      await deleteBattleRun(targetId).unwrap();
      setVaultStore((prev) => {
        const scopes: VaultScopeKey[] = ["all", "coding", "standard", "reasoning"];
        const nextStore = { ...prev };
        for (const s of scopes) {
          nextStore[s] = {
            pinned: prev[s].pinned.filter((id) => id !== targetId),
            flagged: prev[s].flagged.filter((id) => id !== targetId),
            verified: prev[s].verified.filter((id) => id !== targetId),
          };
        }
        saveVaultStore(nextStore);
        return nextStore;
      });
      setPendingDelete(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Failed to delete battle log. Please try again.",
      );
    }
  };

  const activeScopeStore = vaultStore[modeFilter];

  const allItems = useMemo(
    () => mapRunsToVaultItems(runsData?.data ?? [], catalog, activeScopeStore),
    [runsData?.data, catalog, activeScopeStore],
  );

  const availableModels = useMemo(() => {
    const names = new Set<string>();
    for (const item of allItems) {
      names.add(item.model1);
      names.add(item.model2);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [allItems]);

  const flaggedCount = useMemo(
    () => allItems.filter((item) => item.isFlagged).length,
    [allItems],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (modeFilter !== "all" && item.mode !== modeFilter) return false;
      if (modelFilter !== "all" && item.model1 !== modelFilter && item.model2 !== modelFilter) {
        return false;
      }
      if (verdictFilter === "winner" && item.isTie) return false;
      if (verdictFilter === "tie" && !item.isTie) return false;
      if (integrityFilter === "clean" && item.isFlagged) return false;
      if (integrityFilter === "flagged" && !item.isFlagged) return false;
      if (pinnedOnly && item.column !== "pinned") return false;
      if (q) {
        const haystack = `${item.title} ${item.model1} ${item.model2} ${item.shortId}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    allItems,
    modeFilter,
    modelFilter,
    verdictFilter,
    integrityFilter,
    pinnedOnly,
    searchQuery,
  ]);

  const boardColumns = useMemo(
    () => buildVaultBoardColumns(filteredItems, activeScopeStore),
    [filteredItems, activeScopeStore],
  );

  const pinnedCount = boardColumns.pinned.length;

  // Clamp visible count during render so filter/search changes never leave stale overflow counts
  const effectiveVisibleCount = Math.min(visibleLimit, filteredItems.length);
  const visibleTableItems = useMemo(
    () => filteredItems.slice(0, effectiveVisibleCount),
    [filteredItems, effectiveVisibleCount],
  );
  const remainingCount = Math.max(0, filteredItems.length - effectiveVisibleCount);

  /**
   * Moves or swaps a battle card within the active mode scope and persists the updated store.
   */
  const moveCard = (
    sourceId: string,
    sourceCol: VaultColumnKey,
    targetCol: VaultColumnKey,
    targetCardId?: string | null,
  ) => {
    setVaultStore((prev) => {
      const updatedScope = applyVaultCardMove(prev[modeFilter], {
        sourceId,
        sourceCol,
        targetCol,
        targetCardId,
      });
      const nextStore = { ...prev, [modeFilter]: updatedScope };
      saveVaultStore(nextStore);
      return nextStore;
    });
  };

  /**
   * Moves a battle card one step left or right in the column order for keyboard accessibility.
   */
  const stepCardColumn = (item: VaultBattleItem, direction: -1 | 1) => {
    const idx = VAULT_COLUMNS.findIndex((c) => c.key === item.column);
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= VAULT_COLUMNS.length) return;
    moveCard(item.id, item.column, VAULT_COLUMNS[nextIdx].key, null);
  };

  /**
   * Resets pagination back to the initial 10-row window whenever a filter changes.
   */
  const resetVisibleLimit = () => {
    setVisibleLimit(PAGE_STEP);
  };

  /**
   * Handles drag start on a Vault Kanban card.
   */
  const handleDragStart = (
    event: DragEvent<HTMLElement>,
    id: string,
    sourceCol: VaultColumnKey,
  ) => {
    event.dataTransfer.setData("text/plain", id);
    event.dataTransfer.effectAllowed = "move";
    setDragState({ id, sourceCol });
  };

  /**
   * Handles drag end cleanup on a Vault Kanban card.
   */
  const handleDragEnd = () => {
    setDragState(null);
    setDragOverColumn(null);
    setDragOverCardId(null);
  };

  /**
   * Handles drag over on a Kanban column to enable dropping and show the drop placeholder.
   */
  const handleColumnDragOver = (event: DragEvent<HTMLElement>, columnKey: VaultColumnKey) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dragOverColumn !== columnKey) {
      setDragOverColumn(columnKey);
    }
  };

  /**
   * Handles dropping a dragged card into a target Kanban column.
   */
  const handleColumnDrop = (event: DragEvent<HTMLElement>, columnKey: VaultColumnKey) => {
    event.preventDefault();
    if (dragState) {
      moveCard(dragState.id, dragState.sourceCol, columnKey, null);
    }
    setDragState(null);
    setDragOverColumn(null);
    setDragOverCardId(null);
  };

  /**
   * Handles drag over on an existing card to preview a slot swap.
   */
  const handleCardDragOver = (
    event: DragEvent<HTMLElement>,
    columnKey: VaultColumnKey,
    targetCardId: string,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    if (dragOverColumn !== columnKey) setDragOverColumn(columnKey);
    if (dragOverCardId !== targetCardId) setDragOverCardId(targetCardId);
  };

  /**
   * Handles dropping onto an existing card to swap slots directly.
   */
  const handleCardDrop = (
    event: DragEvent<HTMLElement>,
    columnKey: VaultColumnKey,
    targetCardId: string,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    if (dragState) {
      moveCard(dragState.id, dragState.sourceCol, columnKey, targetCardId);
    }
    setDragState(null);
    setDragOverColumn(null);
    setDragOverCardId(null);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <DashboardHeader />

      <main className="mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Breadcrumb & Title Row */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-1">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Link to="/arena" className="transition-colors hover:text-foreground">
                Arena
              </Link>
              <span>/</span>
              <span className="text-foreground">Battle Vault</span>
            </nav>
            <div className="flex flex-wrap items-baseline gap-3">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
                Battle Vault
              </h1>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {allItems.length} battles · {flaggedCount} flagged
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Recent | All Segmented Toggle */}
            <div
              role="tablist"
              aria-label="Battle Vault view"
              className="inline-flex items-center rounded-[var(--radius-pill)] border border-border bg-card p-[3px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "recent"}
                onClick={() => setViewMode("recent")}
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === "recent"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Recent
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "all"}
                onClick={() => setViewMode("all")}
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === "all"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                All
              </button>
            </div>

            <Link
              to="/arena"
              className={cn(
                buttonVariants({ variant: "normal", size: "sm" }),
                "h-8 min-w-[136px] gap-1.5 rounded-xl px-4 text-xs"
              )}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New battle</span>
            </Link>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Pills */}
            <div className="inline-flex items-center rounded-[var(--radius-pill)] border border-border bg-card p-[3px]">
              {(["all", "coding", "standard", "reasoning"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setModeFilter(mode);
                    resetVisibleLimit();
                  }}
                  className={`rounded-[var(--radius-pill)] px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                    modeFilter === mode
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {mode === "all" ? "All" : mode}
                </button>
              ))}
            </div>

            {/* Model Filter */}
            <div className="relative">
              <select
                aria-label="Filter by model"
                value={modelFilter}
                onChange={(e) => {
                  setModelFilter(e.target.value);
                  resetVisibleLimit();
                }}
                className="h-8 appearance-none rounded-lg border border-border bg-card pl-3 pr-8 text-xs text-foreground outline-none focus:border-border"
              >
                <option value="all">All models</option>
                {availableModels.map((modelName) => (
                  <option key={modelName} value={modelName}>
                    {modelName}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            </div>

            {/* Verdict Filter */}
            <div className="relative">
              <select
                aria-label="Filter by verdict"
                value={verdictFilter}
                onChange={(e) => {
                  setVerdictFilter(e.target.value as VerdictFilter);
                  resetVisibleLimit();
                }}
                className="h-8 appearance-none rounded-lg border border-border bg-card pl-3 pr-8 text-xs text-foreground outline-none focus:border-border"
              >
                <option value="all">All verdicts</option>
                <option value="winner">Winner</option>
                <option value="tie">Tie</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            </div>

            {/* Integrity Filter */}
            <div className="relative">
              <select
                aria-label="Filter by integrity"
                value={integrityFilter}
                onChange={(e) => {
                  setIntegrityFilter(e.target.value as IntegrityFilter);
                  resetVisibleLimit();
                }}
                className="h-8 appearance-none rounded-lg border border-border bg-card pl-3 pr-8 text-xs text-foreground outline-none focus:border-border"
              >
                <option value="all">All integrity</option>
                <option value="clean">Clean</option>
                <option value="flagged">Flagged</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            </div>

            {/* Pinned Toggle */}
            <button
              type="button"
              onClick={() => {
                setPinnedOnly((prev) => !prev);
                resetVisibleLimit();
              }}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                pinnedOnly
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Star className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
              Pinned ({pinnedCount})
            </button>
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                resetVisibleLimit();
              }}
              placeholder="Search task or model..."
              aria-label="Search task or model"
              className="h-8 w-full rounded-lg border border-border bg-card pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-border"
            />
          </div>
        </div>

        {/* Loading / Error / Content */}
        <SkeletonReveal
          loading={isRunsLoading}
          skeleton={
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((col) => (
                <div key={col} className="space-y-3">
                  <Skeleton className="h-6 w-36" />
                  <Skeleton className="h-40 w-full rounded-xl" />
                  <Skeleton className="h-40 w-full rounded-xl" />
                </div>
              ))}
            </div>
          }
        >
          {isRunsError ? (
            <div className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center text-sm text-destructive">
              Failed to load your battle runs. Refresh or try again shortly.
            </div>
          ) : viewMode === "recent" ? (
          /* Recent Kanban View directly on plain page background (max 5 per column + empty slot placeholders) */
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
            {VAULT_COLUMNS.map((col, colIndex) => {
              const colItems = boardColumns[col.key];
              const emptySlotCount = Math.max(0, VAULT_COLUMN_LIMIT - colItems.length);
              const isDropTarget = dragOverColumn === col.key && dragState !== null;

              return (
                <section
                  key={col.key}
                  aria-label={col.label}
                  onDragOver={(e) => handleColumnDragOver(e, col.key)}
                  onDrop={(e) => handleColumnDrop(e, col.key)}
                  className="flex flex-col"
                >
                  {/* Column Header with micro ? tooltip */}
                  <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
                    <div className="flex items-center gap-1.5">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={`${col.label} info`}
                            className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus:outline-none"
                          >
                            <HelpCircle className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-[230px] leading-relaxed">
                          {col.helpText}
                        </TooltipContent>
                      </Tooltip>
                      {renderColumnIcon(col.key)}
                      <h2 className="font-heading text-xs font-semibold text-foreground">
                        {col.label}
                      </h2>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {colItems.length}/{VAULT_COLUMN_LIMIT}
                    </span>
                  </div>

                  {/* Column Cards + Empty Slot Skeleton Placeholders */}
                  <div className="flex flex-col gap-3">
                    {colItems.map((item) => {
                      const isDragging = dragState?.id === item.id;
                      const isSwapTarget =
                        dragOverCardId === item.id && dragState !== null && dragState.id !== item.id;
                      const isVerified = item.column === "verified";
                      const transitionClass = prefersReducedMotion
                        ? ""
                        : "transition-all duration-200";
                      const tiltClass =
                        isDragging && !prefersReducedMotion ? "rotate-2 opacity-75 scale-[0.98]" : "";

                      return (
                        <article
                          key={item.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, item.id, col.key)}
                          onDragEnd={handleDragEnd}
                          onDragOver={(e) => handleCardDragOver(e, col.key, item.id)}
                          onDrop={(e) => handleCardDrop(e, col.key, item.id)}
                          className={`min-h-[164px] rounded-xl border bg-card p-3.5 ${transitionClass} ${tiltClass} ${
                            isSwapTarget
                              ? "border-primary/70 ring-1 ring-primary/40"
                              : "border-border"
                          } ${
                            isVerified ? "opacity-75 hover:opacity-100" : ""
                          } cursor-grab active:cursor-grabbing`}
                        >
                          {/* Card Title + Move Controls */}
                          <div className="flex items-start justify-between gap-2">
                            <h3
                              className="line-clamp-1 font-heading text-sm font-semibold text-foreground"
                              title={item.title}
                            >
                              {item.title}
                            </h3>
                            <div className="flex shrink-0 items-center gap-0.5">
                              {colIndex > 0 && (
                                <button
                                  type="button"
                                  onClick={() => stepCardColumn(item, -1)}
                                  aria-label={`Move ${item.title} left`}
                                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  <ChevronLeft className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {colIndex < VAULT_COLUMNS.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => stepCardColumn(item, 1)}
                                  aria-label={`Move ${item.title} right`}
                                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteError(null);
                                  setPendingDelete(item);
                                }}
                                aria-label={`Delete ${item.title}`}
                                title="Delete battle log"
                                className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* ID · Mode + Verified indicator */}
                          <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
                            <span>
                              {item.shortId} · {item.mode}
                            </span>
                            {isVerified && (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="h-3 w-3" />
                                Verified
                              </span>
                            )}
                          </div>

                          {/* Matchup Row */}
                          <div className="mt-2.5 flex items-center gap-1.5 text-xs text-foreground">
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <ModelProviderBadge
                                modelName={item.model1}
                                catalog={catalog}
                                size="sm"
                              />
                              <span className="truncate">{item.model1}</span>
                            </span>
                            <span className="shrink-0 text-[11px] text-muted-foreground">vs</span>
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <ModelProviderBadge
                                modelName={item.model2}
                                catalog={catalog}
                                size="sm"
                              />
                              <span className="truncate">{item.model2}</span>
                            </span>
                          </div>

                          {/* Winner */}
                          <div className="mt-1.5 text-xs">
                            <span className="text-muted-foreground">Winner: </span>
                            <span
                              className={`font-medium ${
                                item.isTie
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-foreground"
                              }`}
                            >
                              {item.winner}
                            </span>
                          </div>

                          {/* Separated Telemetry (0-1 Pass vs 0-10 Judge) + Integrity */}
                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                            <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                              <span>
                                <span className="text-muted-foreground">Pass </span>
                                <span className="font-medium text-foreground">
                                  {formatPassRate(item.passRate)}
                                </span>
                              </span>
                              <span>
                                <span className="text-muted-foreground">Judge </span>
                                <span className="font-medium text-foreground">
                                  {formatJudgeScore(item.judgeScore)}
                                </span>
                              </span>
                            </div>

                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${getIntegrityBadgeClass(
                                item.integrity,
                              )}`}
                            >
                              {item.integrity}
                            </span>
                          </div>

                          {/* Footer Meta + Explicit Actions */}
                          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-muted-foreground tabular-nums">
                              {item.createdAt ? formatRelativeTime(item.createdAt) : "—"} ·{" "}
                              {formatLatencySeconds(item.latencyMs)}
                            </span>
                            <div className="flex items-center gap-2.5">
                              <Link
                                to={item.arenaHref}
                                className="font-medium text-primary hover:underline"
                              >
                                Inspect in Arena
                              </Link>
                              <Link
                                to={item.labsHref}
                                className="text-muted-foreground hover:text-foreground hover:underline"
                              >
                                Labs
                              </Link>
                            </div>
                          </div>
                        </article>
                      );
                    })}

                    {/* Empty Slot Placeholders (up to 5 slots per column) */}
                    {Array.from({ length: emptySlotCount }).map((_, idx) => {
                      const isFirstEmpty = idx === 0 && isDropTarget;
                      return (
                        <div
                          key={`${col.key}-empty-${idx}`}
                          aria-hidden="true"
                          className={`flex min-h-[164px] items-center justify-center rounded-xl border transition-colors ${
                            isFirstEmpty
                              ? "border-primary/60 bg-primary/5 text-primary shadow-sm"
                              : "border-border/60 bg-card/45 text-muted-foreground/50 shadow-[0_1px_3px_rgba(14,20,43,0.06)] dark:shadow-[0_1px_4px_rgba(0,0,0,0.45)]"
                          }`}
                        >
                          <Plus className="h-5 w-5 stroke-[1.75]" />
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          /* All Audits Table View directly on main background with Pagination Expander */
          <div className="mt-6">
            <div className="overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                    <th className="py-3 pl-0 pr-4">Battle</th>
                    <th className="px-3 py-3">Mode</th>
                    <th className="px-3 py-3">Column</th>
                    <th className="px-3 py-3">Matchup</th>
                    <th className="px-3 py-3">Telemetry</th>
                    <th className="px-3 py-3">Integrity</th>
                    <th className="px-3 py-3">Latency</th>
                    <th className="py-3 pl-4 pr-0 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70 border-b border-border/70">
                  {visibleTableItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-xs text-muted-foreground">
                        No battles match the active filters.
                      </td>
                    </tr>
                  ) : (
                    visibleTableItems.map((item) => {
                      const colLabel =
                        VAULT_COLUMNS.find((c) => c.key === item.column)?.label ?? item.column;
                      return (
                        <tr key={item.id} className="align-middle">
                          <td className="max-w-[220px] py-3.5 pl-0 pr-4">
                            <div className="truncate font-medium text-foreground" title={item.title}>
                              {item.title}
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                              {item.shortId} ·{" "}
                              {item.createdAt ? formatRelativeTime(item.createdAt) : "—"}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 capitalize text-foreground">{item.mode}</td>
                          <td className="px-3 py-3.5 text-muted-foreground">{colLabel}</td>
                          <td className="px-3 py-3.5">
                            <div className="flex items-center gap-1.5 text-foreground">
                              <ModelProviderBadge
                                modelName={item.model1}
                                catalog={catalog}
                                size="sm"
                              />
                              <span className="max-w-[130px] truncate">{item.model1}</span>
                              <span className="text-muted-foreground">vs</span>
                              <ModelProviderBadge
                                modelName={item.model2}
                                catalog={catalog}
                                size="sm"
                              />
                              <span className="max-w-[130px] truncate">{item.model2}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                              Winner:{" "}
                              <span
                                className={
                                  item.isTie
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-foreground"
                                }
                              >
                                {item.winner}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3.5 font-mono tabular-nums">
                            <div>Pass {formatPassRate(item.passRate)}</div>
                            <div className="text-muted-foreground">
                              Judge {formatJudgeScore(item.judgeScore)}
                            </div>
                          </td>
                          <td className="px-3 py-3.5">
                            <span
                              className={`text-xs font-medium ${
                                item.integrity === "Clean"
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-destructive"
                              }`}
                            >
                              {item.integrity}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 font-mono text-muted-foreground tabular-nums">
                            {formatLatencySeconds(item.latencyMs)}
                          </td>
                          <td className="py-3.5 pl-4 pr-0 text-right">
                            <div className="inline-flex items-center gap-2.5">
                              <Link
                                to={item.arenaHref}
                                className="inline-flex h-7 items-center justify-center rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                              >
                                Inspect in Arena
                              </Link>
                              <Link
                                to={item.labsHref}
                                className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                              >
                                Labs
                              </Link>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setPendingDelete(item);
                                }}
                                aria-label={`Delete ${item.title}`}
                                title="Delete battle log"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Expander ("Dragger") */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="font-mono tabular-nums">
                Showing {effectiveVisibleCount} of {filteredItems.length} battles
              </span>

              <div className="flex items-center gap-2">
                {effectiveVisibleCount > PAGE_STEP && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setVisibleLimit(PAGE_STEP)}
                    className="h-8 gap-1 text-xs"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                    Collapse to 10
                  </Button>
                )}

                {remainingCount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setVisibleLimit((prev) => prev + PAGE_STEP)}
                    className="h-8 gap-1.5 font-mono text-xs tabular-nums"
                  >
                    Show next {Math.min(PAGE_STEP, remainingCount)} ({remainingCount} left)
                    <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
        </SkeletonReveal>
      </main>

      {/* Delete Battle Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 backdrop-blur-[2px]"
          onClick={() => {
            if (!isDeleting) {
              setPendingDelete(null);
              setDeleteError(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm delete battle log"
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-border bg-card px-6 py-6 text-center text-card-foreground shadow-2xl"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-destructive/30 bg-destructive/10 text-destructive">
              <Trash2 className="h-4 w-4" />
            </div>

            <p className="mt-3.5 text-sm leading-relaxed text-foreground">
              Are you sure you want to delete this battle log?
            </p>

            {deleteError && (
              <p className="mt-2.5 text-xs text-destructive">{deleteError}</p>
            )}

            <div className="mt-5 flex items-center justify-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDeleting}
                onClick={() => {
                  setPendingDelete(null);
                  setDeleteError(null);
                }}
                className="h-8 min-w-[84px] text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="h-8 min-w-[104px] text-xs"
              >
                {isDeleting ? "Deleting..." : "Sure, Delete"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
