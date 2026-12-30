import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink } from "lucide-react";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import type {
  LeaderboardRow,
  LeaderboardSortKey,
} from "@/lib/leaderboardAdapter";
import { formatNumber } from "@/lib/utils";
import type { LlmCatalogItem } from "@/types/analytics.types";

interface RankingsSectionProps {
  rows: LeaderboardRow[];
  catalog?: LlmCatalogItem[];
  selectedModel: string | null;
  onSelectModel: (row: LeaderboardRow) => void;
  isLoading: boolean;
}

type ViewTab = "table" | "pareto";

// Computes the Pareto-optimal subset maximizing quality score while minimizing latency.
function computeParetoFrontier(rows: LeaderboardRow[]): LeaderboardRow[] {
  const valid = rows
    .filter((r) => r.meanLatencyMs !== null && r.meanLatencyMs > 0)
    .sort((a, b) => (a.meanLatencyMs ?? 0) - (b.meanLatencyMs ?? 0));

  const frontier: LeaderboardRow[] = [];
  let bestScore = -Infinity;
  for (const row of valid) {
    const score = row.elo ?? row.judgeScore ?? row.winRate;
    if (score >= bestScore) {
      frontier.push(row);
      bestScore = score;
    }
  }
  return frontier;
}

// Formats milliseconds into seconds for compact latency display.
function formatSeconds(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return "—";
  return `${(ms / 1000).toFixed(2)} s`;
}

// Truncates model names cleanly for compact Pareto plot labels.
function shortParetoLabel(name: string): string {
  return name.length > 18 ? `${name.slice(0, 17)}…` : name;
}

// Returns Gold, Silver, or Bronze badge classes for ranks 1-3 and muted styling for lower ranks.
function getRankBadgeClass(rank: number): string {
  if (rank === 1) {
    return "border border-amber-400/60 bg-amber-400/15 text-amber-600 dark:text-amber-300";
  }
  if (rank === 2) {
    return "border border-slate-400/60 bg-slate-400/15 text-slate-600 dark:border-slate-300/50 dark:text-slate-200";
  }
  if (rank === 3) {
    return "border border-orange-600/55 bg-orange-500/15 text-orange-700 dark:border-amber-700/70 dark:bg-amber-700/20 dark:text-amber-500";
  }
  return "text-muted-foreground";
}

// Renders the Rankings section with hidden-scrollbar Table and interactive Pareto Frontier views.
export function RankingsSection({
  rows,
  catalog,
  selectedModel,
  onSelectModel,
  isLoading,
}: RankingsSectionProps) {
  const [view, setView] = useState<ViewTab>("table");
  const [sortKey, setSortKey] = useState<LeaderboardSortKey>("elo");
  const [sortDesc, setSortDesc] = useState(true);
  const [hoveredParetoModel, setHoveredParetoModel] = useState<string | null>(
    null
  );
  const [pinnedParetoModel, setPinnedParetoModel] = useState<string | null>(
    null
  );
  const plotRef = useRef<HTMLDivElement>(null);

  // Dismisses any pinned Pareto marker popup on Escape or outside click.
  useEffect(() => {
    if (!pinnedParetoModel) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPinnedParetoModel(null);
      }
    }
    function handlePointerDown(event: MouseEvent) {
      if (plotRef.current && !plotRef.current.contains(event.target as Node)) {
        setPinnedParetoModel(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [pinnedParetoModel]);

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      if (valA === null && valB === null) return 0;
      if (valA === null) return 1;
      if (valB === null) return -1;
      const diff = (valA as number) - (valB as number);
      return sortDesc ? -diff : diff;
    });
    return copy;
  }, [rows, sortKey, sortDesc]);

  const maxLatencyMs = useMemo(() => {
    const vals = rows
      .map((r) => r.meanLatencyMs ?? 0)
      .filter((v) => v > 0);
    return vals.length > 0 ? Math.max(...vals) : 1;
  }, [rows]);

  const maxElo = useMemo(() => {
    const vals = rows.map((r) => r.elo ?? 1000);
    return vals.length > 0 ? Math.max(...vals, 1200) : 1500;
  }, [rows]);

  // Toggles sort direction or switches the active sort column cleanly.
  function handleSort(key: LeaderboardSortKey) {
    if (sortKey === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortDesc(key !== "meanLatencyMs");
    }
  }

  // Renders a sort direction indicator icon next to sortable column headers.
  function renderSortIcon(key: LeaderboardSortKey) {
    if (sortKey !== key) {
      return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    }
    return sortDesc ? (
      <ArrowDown className="h-3 w-3 text-primary" />
    ) : (
      <ArrowUp className="h-3 w-3 text-primary" />
    );
  }

  const paretoData = useMemo(() => {
    const valid = rows.filter(
      (r) => r.meanLatencyMs !== null && r.meanLatencyMs > 0
    );
    const unplotted = rows.filter(
      (r) => r.meanLatencyMs === null || r.meanLatencyMs <= 0
    );
    const frontierRows = computeParetoFrontier(valid);
    const frontierSet = new Set(frontierRows.map((r) => r.model));

    const lats = valid.map((r) => r.meanLatencyMs ?? 0);
    const minLatRaw = lats.length ? Math.min(...lats) : 500;
    const maxLatRaw = lats.length ? Math.max(...lats) : 3000;
    const latPad = (maxLatRaw - minLatRaw) * 0.14 || 300;
    const minLat = Math.max(0, minLatRaw - latPad);
    const maxLat = maxLatRaw + latPad;

    const usesElo = valid.some((r) => r.elo !== null);
    const usesJudge = !usesElo && valid.some((r) => r.judgeScore !== null);
    const getScore = (r: LeaderboardRow) =>
      usesElo ? r.elo ?? 1000 : usesJudge ? r.judgeScore ?? 0 : r.winRate;

    const scores = valid.map(getScore);
    const minScoreRaw = scores.length ? Math.min(...scores) : 0;
    const maxScoreRaw = scores.length ? Math.max(...scores) : 100;
    const scorePad = (maxScoreRaw - minScoreRaw) * 0.2 || 10;
    const minScore = Math.max(0, minScoreRaw - scorePad);
    const maxScore = usesJudge
      ? Math.min(10, maxScoreRaw + scorePad)
      : maxScoreRaw + scorePad;

    const points = valid.map((row) => {
      const lat = row.meanLatencyMs ?? minLat;
      const score = getScore(row);
      const xPct = 8 + ((lat - minLat) / (maxLat - minLat || 1)) * 84;
      const yPct = 86 - ((score - minScore) / (maxScore - minScore || 1)) * 70;
      return {
        row,
        xPct,
        yPct,
        score,
        isFrontier: frontierSet.has(row.model),
      };
    });

    const frontierPoints = frontierRows
      .map((fr) => points.find((p) => p.row.model === fr.model))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    let stepPath = "";
    if (frontierPoints.length > 0) {
      const toX = (xp: number) => (xp / 100) * 1000;
      const toY = (yp: number) => (yp / 100) * 340;
      stepPath = `M ${toX(frontierPoints[0].xPct).toFixed(1)} ${toY(
        frontierPoints[0].yPct
      ).toFixed(1)}`;
      for (let i = 1; i < frontierPoints.length; i++) {
        const curr = frontierPoints[i];
        stepPath += ` H ${toX(curr.xPct).toFixed(1)} V ${toY(curr.yPct).toFixed(
          1
        )}`;
      }
    }

    const formatScore = (row: LeaderboardRow) =>
      usesElo && row.elo !== null
        ? `${formatNumber(row.elo)} Elo`
        : usesJudge && row.judgeScore !== null
          ? `${row.judgeScore.toFixed(1)} / 10`
          : `${row.winRate.toFixed(1)}% Win`;

    return {
      points,
      unplotted,
      frontierPoints,
      stepPath,
      yAxisLabel: usesElo ? "Coding Elo" : usesJudge ? "Judge (0–10)" : "Win Rate %",
      formatScore,
    };
  }, [rows]);

  const activeParetoModel = pinnedParetoModel ?? hoveredParetoModel;
  const activePoint =
    paretoData.points.find((p) => p.row.model === activeParetoModel) ?? null;

  return (
    <section className="space-y-3">
      {/* Section Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-heading text-xl font-bold tracking-tight text-foreground">
            Rankings
          </h2>
          <span className="text-xs tabular-nums text-muted-foreground">
            {formatNumber(rows.length)}{" "}
            {rows.length === 1 ? "model" : "models"}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Click any row or point to inspect
          </span>
          <div
            role="tablist"
            aria-label="Rankings display view"
            className="inline-flex rounded-[var(--radius-pill)] border border-border bg-card p-[3px]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "table"}
              onClick={() => setView("table")}
              className={`cursor-pointer rounded-[var(--radius-pill)] px-3 py-1 text-xs font-medium transition-colors ${view === "table"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
                }`}
            >
              Table
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "pareto"}
              onClick={() => setView("pareto")}
              className={`cursor-pointer rounded-[var(--radius-pill)] px-3 py-1 text-xs font-medium transition-colors ${view === "pareto"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
                }`}
            >
              Pareto Frontier
            </button>
          </div>
        </div>
      </div>

      {/* Fixed-Height Content Container (Zero Layout Shift) */}
      <SkeletonReveal
        loading={isLoading}
        skeleton={
          <Card className="relative min-h-[460px]">
            <div className="space-y-3 p-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-12 w-full" />
              ))}
            </div>
          </Card>
        }
      >
        {rows.length === 0 ? (
          <Card className="relative min-h-[460px]">
            <div className="flex h-[460px] items-center justify-center p-6 text-xs text-muted-foreground">
              No models match the active mode or filter criteria.
            </div>
          </Card>
        ) : view === "table" ? (
        <div className="relative min-h-[460px]">
          <div className="relative min-h-0 overflow-hidden">
            <div
              data-lenis-prevent
              className="max-h-[460px] min-h-0 overflow-x-auto overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            >
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-10 border-b border-border bg-background">
                  <tr className="text-[11px] font-medium text-muted-foreground">
                    <th className="px-4 py-3 text-left">RANK</th>
                    <th className="px-3 py-3 text-left">MODEL</th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("elo")}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                      >
                        <span>Elo</span>
                        {renderSortIcon("elo")}
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("winRate")}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                      >
                        <span>Win Rate</span>
                        {renderSortIcon("winRate")}
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("passRate")}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                      >
                        <span>Pass (0–1)</span>
                        {renderSortIcon("passRate")}
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("edgeCasePassRate")}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                      >
                        <span>Edge-Case (0–1)</span>
                        {renderSortIcon("edgeCasePassRate")}
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("judgeScore")}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                      >
                        <span>Judge (0–10)</span>
                        {renderSortIcon("judgeScore")}
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("meanLatencyMs")}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                      >
                        <span>Mean Latency</span>
                        {renderSortIcon("meanLatencyMs")}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">RECENT FORM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {sortedRows.map((row, idx) => {
                    const rank = idx + 1;
                    const isSelected = selectedModel === row.model;
                    const eloPct = row.elo
                      ? Math.min(100, Math.max(12, (row.elo / maxElo) * 100))
                      : 0;
                    const latPct = row.meanLatencyMs
                      ? Math.min(
                        100,
                        Math.max(8, (row.meanLatencyMs / maxLatencyMs) * 100)
                      )
                      : 0;

                    return (
                      <tr
                        key={row.model}
                        onClick={() => onSelectModel(row)}
                        className={`cursor-pointer ${isSelected ? "bg-primary/10" : ""
                          }`}
                      >
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold tabular-nums ${getRankBadgeClass(
                              rank
                            )}`}
                          >
                            {rank}
                          </span>
                        </td>

                        <td className="px-3 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <ModelProviderBadge
                              modelName={row.model}
                              catalog={catalog}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="max-w-[180px] truncate font-semibold text-foreground"
                                  title={row.model}
                                >
                                  {row.model}
                                </span>
                                {row.lowSample && (
                                  <Badge
                                    variant="secondary"
                                    className="px-1.5 py-0 text-[9px]"
                                  >
                                    Low n
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[11px] text-muted-foreground">
                                {row.providerLabel}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3.5 text-right tabular-nums">
                          <div className="inline-flex items-center gap-2.5">
                            <div>
                              <span className="block font-semibold text-foreground">
                                {row.elo !== null ? formatNumber(row.elo) : "—"}
                              </span>
                              <span className="block text-[10px] text-muted-foreground">
                                {row.ci95 !== null ? `±${row.ci95}` : "—"}
                              </span>
                            </div>
                            <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:block">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${eloPct}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3.5 text-right tabular-nums">
                          <span className="block font-semibold text-foreground">
                            {row.winRate.toFixed(1)}%
                          </span>
                          <span className="block text-[10px] text-muted-foreground">
                            {row.wins}W · {row.draws}D ({row.matches})
                          </span>
                        </td>

                        <td className="px-3 py-3.5 text-right font-medium tabular-nums text-foreground">
                          {row.passRate !== null
                            ? row.passRate.toFixed(2)
                            : "—"}
                        </td>

                        <td className="px-3 py-3.5 text-right font-medium tabular-nums text-foreground">
                          {row.edgeCasePassRate !== null
                            ? row.edgeCasePassRate.toFixed(2)
                            : "—"}
                        </td>

                        <td className="px-3 py-3.5 text-right font-semibold tabular-nums text-foreground">
                          {row.judgeScore !== null
                            ? `${row.judgeScore.toFixed(1)} / 10`
                            : "—"}
                        </td>

                        <td className="px-3 py-3.5 text-right tabular-nums">
                          <div className="inline-flex items-center gap-2.5">
                            <div>
                              <span className="block font-semibold text-foreground">
                                {formatSeconds(row.meanLatencyMs)}
                              </span>
                              <span className="block text-[10px] text-muted-foreground">
                                Gen {formatSeconds(row.genLatencyMs)}
                              </span>
                            </div>
                            <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-muted md:block">
                              <div
                                className="h-full rounded-full bg-muted-foreground/60"
                                style={{ width: `${latPct}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-right tabular-nums">
                          {row.recentForm.length === 0 ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1">
                              {row.recentForm.map((result, fIdx) => (
                                <span
                                  key={fIdx}
                                  title={
                                    result === "W"
                                      ? "Win"
                                      : result === "L"
                                        ? "Loss"
                                        : "Draw"
                                  }
                                  className={`inline-flex h-5 w-5 items-center justify-center rounded-md border text-[10px] font-semibold ${result === "W"
                                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                    : result === "L"
                                      ? "border-destructive/35 bg-destructive/15 text-destructive"
                                      : "border-border bg-muted text-muted-foreground"
                                    }`}
                                >
                                  {result}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {sortedRows.length > 6 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-background to-transparent" />
            )}
          </div>
        </div>
      ) : (
        <Card className="relative min-h-[460px]">
          {/* Pareto Frontier Step-Line + Interactive Popups + On-the-Frontier Rail */}
          <div className="flex min-h-[460px] flex-col lg:flex-row">
            <div className="relative flex flex-1 flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {paretoData.yAxisLabel} vs. Mean Latency
                </span>
                {paretoData.unplotted.length > 0 && (
                  <Badge variant="secondary" className="text-[10px] tabular-nums">
                    Unplotted / Missing latency: {paretoData.unplotted.length}
                  </Badge>
                )}
              </div>

              {paretoData.points.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
                  Latency and score data required for Pareto Frontier.
                </div>
              ) : (
                <div ref={plotRef} className="relative my-3 h-[340px] w-full">
                  <svg
                    viewBox="0 0 1000 340"
                    preserveAspectRatio="none"
                    className="h-full w-full"
                    role="img"
                    aria-label="Pareto Frontier step-line plot"
                  >
                    {[20, 42, 64, 86].map((yPct) => (
                      <line
                        key={yPct}
                        x1="40"
                        y1={(yPct / 100) * 340}
                        x2="960"
                        y2={(yPct / 100) * 340}
                        stroke="var(--border)"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                      />
                    ))}
                    {paretoData.stepPath && (
                      <path
                        d={paretoData.stepPath}
                        fill="none"
                        stroke="#3b82f6"
                        strokeWidth="2.5"
                      />
                    )}
                  </svg>

                  {/* Non-frontier muted slate square markers with interactive popup */}
                  {paretoData.points
                    .filter((pt) => !pt.isFrontier)
                    .map((pt) => {
                      const isActive = activeParetoModel === pt.row.model;
                      return (
                        <button
                          key={pt.row.model}
                          type="button"
                          onClick={() =>
                            setPinnedParetoModel((prev) =>
                              prev === pt.row.model ? null : pt.row.model
                            )
                          }
                          onMouseEnter={() =>
                            setHoveredParetoModel(pt.row.model)
                          }
                          onMouseLeave={() => setHoveredParetoModel(null)}
                          aria-label={`${pt.row.model} (non-frontier)`}
                          style={{
                            left: `${pt.xPct}%`,
                            top: `${pt.yPct}%`,
                          }}
                          className={`absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-[3px] border transition-transform hover:scale-125 ${isActive
                            ? "border-primary bg-primary scale-125"
                            : "border-white/30 bg-[#525866]"
                            }`}
                        />
                      );
                    })}

                  {/* Frontier ModelProviderBadge markers with collision-free alternating labels */}
                  {paretoData.frontierPoints.map((pt, idx) => {
                    const placeBelow = idx % 2 === 1;
                    const isSelected = selectedModel === pt.row.model;
                    return (
                      <button
                        key={pt.row.model}
                        type="button"
                        onClick={() =>
                          setPinnedParetoModel((prev) =>
                            prev === pt.row.model ? null : pt.row.model
                          )
                        }
                        onMouseEnter={() => setHoveredParetoModel(pt.row.model)}
                        onMouseLeave={() => setHoveredParetoModel(null)}
                        style={{
                          left: `${pt.xPct}%`,
                          top: `${pt.yPct}%`,
                        }}
                        className="group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer focus-visible:outline-none"
                      >
                        <ModelProviderBadge
                          modelName={pt.row.model}
                          catalog={catalog}
                          size="md"
                          className={
                            isSelected
                              ? "ring-2 ring-primary"
                              : "ring-1 ring-[#3b82f6]/60 group-hover:ring-2"
                          }
                        />
                        <span
                          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-popover/90 px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow-sm ${placeBelow ? "top-6" : "-top-6"
                            }`}
                        >
                          {shortParetoLabel(pt.row.model)}
                        </span>
                      </button>
                    );
                  })}

                  {/* Edge-Safe Interactive Model Inspection Popup */}
                  {activePoint && (
                    <div
                      onMouseEnter={() =>
                        setHoveredParetoModel(activePoint.row.model)
                      }
                      onMouseLeave={() => setHoveredParetoModel(null)}
                      style={{
                        left: `${Math.min(72, Math.max(12, activePoint.xPct))}%`,
                        top: `${activePoint.yPct > 55
                          ? activePoint.yPct - 6
                          : activePoint.yPct + 6
                          }%`,
                        transform:
                          activePoint.yPct > 55
                            ? "translate(-50%, -100%)"
                            : "translate(-50%, 0%)",
                      }}
                      className="absolute z-30 w-64 rounded-2xl border border-border bg-popover p-3 text-xs text-popover-foreground shadow-xl"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <ModelProviderBadge
                            modelName={activePoint.row.model}
                            catalog={catalog}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">
                              {activePoint.row.model}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {activePoint.row.providerLabel} ·{" "}
                              {activePoint.isFrontier
                                ? "Frontier"
                                : "Non-frontier"}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border/70 pt-2 text-[11px] tabular-nums">
                        <div>
                          <span className="block text-[10px] text-muted-foreground">
                            Quality
                          </span>
                          <span className="font-semibold text-foreground">
                            {paretoData.formatScore(activePoint.row)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-muted-foreground">
                            Mean Latency
                          </span>
                          <span className="font-semibold text-foreground">
                            {formatSeconds(activePoint.row.meanLatencyMs)} (Gen{" "}
                            {formatSeconds(activePoint.row.genLatencyMs)})
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-muted-foreground">
                            Matches
                          </span>
                          <span className="font-semibold text-foreground">
                            n = {formatNumber(activePoint.row.matches)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-muted-foreground">
                            Integrity
                          </span>
                          <span className="font-semibold text-foreground">
                            {activePoint.row.suspiciousPasses} susp ·{" "}
                            {activePoint.row.leaks} leaks
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setPinnedParetoModel(null);
                          onSelectModel(activePoint.row);
                        }}
                        className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary/15 py-1.5 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/25"
                      >
                        <span>Open Inspector</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>← Faster latency</span>
                <span>Higher quality ↑</span>
              </div>
            </div>

            {/* Right-hand "On the frontier" Vertical Rail */}
            <aside className="flex flex-col justify-between border-t border-border bg-background/40 p-4 lg:w-64 lg:shrink-0 lg:border-t-0 lg:border-l">
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    On the frontier
                  </span>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {paretoData.frontierPoints.length}
                  </span>
                </div>

                {paretoData.frontierPoints.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No frontier models yet.
                  </p>
                ) : (
                  <div className="relative space-y-2.5 pl-3">
                    <div
                      className="absolute top-2 bottom-2 left-1 w-0.5 rounded-full bg-[#3b82f6]/60"
                      aria-hidden="true"
                    />
                    {paretoData.frontierPoints.map((pt) => (
                      <button
                        key={pt.row.model}
                        type="button"
                        onClick={() => onSelectModel(pt.row)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-2 text-left text-xs transition-colors hover:border-primary/50"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <ModelProviderBadge
                            modelName={pt.row.model}
                            catalog={catalog}
                            size="sm"
                          />
                          <span className="truncate font-medium text-foreground">
                            {pt.row.model}
                          </span>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <span className="block text-[11px] font-semibold text-foreground">
                            {paretoData.formatScore(pt.row)}
                          </span>
                          <span className="block text-[10px] text-muted-foreground">
                            {formatSeconds(pt.row.meanLatencyMs)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        </Card>
      )}
      </SkeletonReveal>
    </section>
  );
}
