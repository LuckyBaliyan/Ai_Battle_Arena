import { useMemo } from "react";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import type { LeaderboardMode, LeaderboardRow } from "@/lib/leaderboardAdapter";
import { formatNumber } from "@/lib/utils";
import type { LlmCatalogItem } from "@/types/analytics.types";

export type EntityView = "models" | "labs";

interface EloConfidenceChartProps {
  rows: LeaderboardRow[];
  mode: LeaderboardMode;
  entityView: EntityView;
  catalog?: LlmCatalogItem[];
  selectedModel: string | null;
  onSelectModel: (row: LeaderboardRow) => void;
  isLoading: boolean;
}

type BarMetricMode = "elo" | "judge" | "winRate";

interface BarPoint {
  key: string;
  label: string;
  providerBadgeName: string;
  row: LeaderboardRow;
  value: number;
  displayValue: string;
  spread: number;
}

// Truncates long model or lab names cleanly for chart x-axis labels.
function shortLabel(name: string): string {
  return name.length > 16 ? `${name.slice(0, 15)}…` : name;
}

// Groups model rows by provider lab when the Labs segmented view is active.
function buildLabRows(rows: LeaderboardRow[]): LeaderboardRow[] {
  const byLab = new Map<string, LeaderboardRow[]>();
  for (const row of rows) {
    const list = byLab.get(row.providerLabel) ?? [];
    list.push(row);
    byLab.set(row.providerLabel, list);
  }

  return Array.from(byLab.entries())
    .map(([lab, group]) => {
      const sorted = [...group].sort(
        (a, b) => (b.elo ?? -1) - (a.elo ?? -1) || b.winRate - a.winRate
      );
      const lead = sorted[0];
      const eloItems = group.filter((g) => g.elo !== null);
      const avgElo =
        eloItems.length > 0
          ? Math.round(
              eloItems.reduce((acc, g) => acc + (g.elo ?? 0), 0) /
                eloItems.length
            )
          : null;
      const judgeItems = group.filter((g) => g.judgeScore !== null);
      const avgJudge =
        judgeItems.length > 0
          ? judgeItems.reduce((acc, g) => acc + (g.judgeScore ?? 0), 0) /
            judgeItems.length
          : null;
      const totalMatches = group.reduce((acc, g) => acc + g.matches, 0);
      const totalWins = group.reduce((acc, g) => acc + g.wins, 0);

      return {
        ...lead,
        model: lab,
        providerLabel: lab,
        matches: totalMatches,
        wins: totalWins,
        winRate: totalMatches > 0 ? (totalWins / totalMatches) * 100 : lead.winRate,
        elo: avgElo,
        judgeScore: avgJudge,
        ci95: avgElo !== null ? Math.max(8, Math.round(48 / Math.sqrt(Math.max(1, totalMatches)))) : null,
      };
    })
    .sort((a, b) => (b.elo ?? -1) - (a.elo ?? -1) || b.winRate - a.winRate);
}

// Resolves which metric, heading, and scale the bar chart should render for the active mode.
function resolveChartMetric(
  rows: LeaderboardRow[],
  mode: LeaderboardMode,
  entityView: EntityView
): {
  title: string;
  metricMode: BarMetricMode;
  points: BarPoint[];
  minVal: number;
  maxVal: number;
  midVal: number;
  formatTick: (val: number) => string;
} {
  const sourceRows = entityView === "labs" ? buildLabRows(rows) : rows;
  const suffix = entityView === "labs" ? " (BY LAB)" : "";

  const eloRows = sourceRows.filter((r) => r.elo !== null);
  if ((mode === "all" || mode === "coding") && eloRows.length > 0) {
    const vals = eloRows.slice(0, 12).map((r) => r.elo ?? 1000);
    const minVal = Math.floor((Math.min(...vals) - 60) / 50) * 50;
    const maxVal = Math.ceil((Math.max(...vals) + 60) / 50) * 50;
    const span = Math.max(100, maxVal - minVal);
    return {
      title: `ELO & 95% CONFIDENCE INTERVAL${suffix}`,
      metricMode: "elo",
      points: eloRows.slice(0, 12).map((row) => ({
        key: row.model,
        label: row.model,
        providerBadgeName: row.model,
        row,
        value: row.elo ?? minVal,
        displayValue: formatNumber(row.elo),
        spread: row.ci95 ?? 15,
      })),
      minVal,
      maxVal,
      midVal: Math.round(minVal + span / 2),
      formatTick: (v) => formatNumber(v),
    };
  }

  const judgeRows = sourceRows.filter((r) => r.judgeScore !== null);
  if (judgeRows.length > 0) {
    return {
      title:
        mode === "reasoning"
          ? `VERIFICATION / JUDGE SCORE & SPREAD (0–10)${suffix}`
          : `JUDGE SCORE & SPREAD (0–10)${suffix}`,
      metricMode: "judge",
      points: judgeRows.slice(0, 12).map((row) => ({
        key: row.model,
        label: row.model,
        providerBadgeName: row.model,
        row,
        value: row.judgeScore ?? 0,
        displayValue: (row.judgeScore ?? 0).toFixed(1),
        spread: Math.max(0.3, 1.4 / Math.sqrt(Math.max(1, row.matches))),
      })),
      minVal: 0,
      maxVal: 10,
      midVal: 5,
      formatTick: (v) => v.toFixed(1),
    };
  }

  return {
    title: `WIN RATE & 95% CONFIDENCE INTERVAL${suffix}`,
    metricMode: "winRate",
    points: sourceRows.slice(0, 12).map((row) => ({
      key: row.model,
      label: row.model,
      providerBadgeName: row.model,
      row,
      value: row.winRate,
      displayValue: `${row.winRate.toFixed(0)}%`,
      spread: Math.max(4, 24 / Math.sqrt(Math.max(1, row.matches))),
    })),
    minVal: 0,
    maxVal: 100,
    midVal: 50,
    formatTick: (v) => `${Math.round(v)}%`,
  };
}

// Renders the mode-aware electric-blue bar + 95% whisker chart inside the unified Leaderboard showcase card.
export function EloConfidenceChart({
  rows,
  mode,
  entityView,
  catalog,
  selectedModel,
  onSelectModel,
  isLoading,
}: EloConfidenceChartProps) {
  const resolved = useMemo(
    () => resolveChartMetric(rows, mode, entityView),
    [rows, mode, entityView]
  );

  const { title, metricMode, points, minVal, maxVal, midVal, formatTick } =
    resolved;
  const span = Math.max(1, maxVal - minVal);

  const skeletonChart = (
    <div className="min-h-[260px] p-5">
      <Skeleton className="mb-4 h-4 w-56" />
      <Skeleton className="h-[200px] w-full" />
    </div>
  );

  return (
    <SkeletonReveal loading={isLoading} skeleton={skeletonChart}>
      <div className="min-h-[260px] p-5">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          {title}
        </span>
        <span className="text-[11px] text-muted-foreground">
          Click any bar to inspect
        </span>
      </div>

      {points.length === 0 ? (
        <div className="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-border text-xs tabular-nums text-muted-foreground">
          {mode === "reasoning"
            ? "0 runs · Pending export"
            : "No evaluated runs available for the active filter."}
        </div>
      ) : (
        <div className="flex h-[205px] gap-4">
          {/* Y-Axis Ticks */}
          <div className="flex flex-col justify-between pb-10 text-right text-[11px] tabular-nums text-muted-foreground">
            <span>{formatTick(maxVal)}</span>
            <span>{formatTick(midVal)}</span>
            <span>{formatTick(minVal)}</span>
          </div>

          {/* Bars + Whiskers Area */}
          <div className="relative flex flex-1 items-end justify-around gap-3 border-b border-border pb-10">
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-10 flex flex-col justify-between">
              <div className="w-full border-t border-dashed border-border/60" />
              <div className="w-full border-t border-dashed border-border/60" />
              <div className="w-full border-t border-transparent" />
            </div>

            {points.map((pt) => {
              const heightPct = Math.max(
                14,
                Math.min(94, ((pt.value - minVal) / span) * 100)
              );
              const ciPx =
                metricMode === "elo"
                  ? Math.min(20, Math.max(8, pt.spread * 0.42))
                  : Math.min(18, Math.max(8, (pt.spread / span) * 110));
              const isSelected = selectedModel === pt.row.model;

              return (
                <button
                  key={pt.key}
                  type="button"
                  onClick={() => onSelectModel(pt.row)}
                  title={`${pt.label}: ${pt.displayValue}`}
                  className="group relative flex h-full max-w-[104px] flex-1 cursor-pointer flex-col items-center justify-end focus-visible:outline-none"
                >
                  <div
                    className="relative flex w-full max-w-[58px] flex-col items-center justify-end"
                    style={{ height: `${heightPct}%` }}
                  >
                    <span className="mb-1.5 text-xs font-semibold tabular-nums text-foreground">
                      {pt.displayValue}
                    </span>

                    <div
                      className="pointer-events-none absolute z-10 flex flex-col items-center"
                      style={{
                        top: `calc(18px - ${ciPx / 2}px)`,
                        height: `${ciPx}px`,
                      }}
                    >
                      <div className="h-px w-2.5 bg-foreground/75" />
                      <div className="w-px flex-1 bg-foreground/75" />
                      <div className="h-px w-2.5 bg-foreground/75" />
                    </div>

                    <div
                      className={`w-full flex-1 rounded-t-[3px] transition-colors ${
                        isSelected
                          ? "bg-[#2563eb] ring-2 ring-ring"
                          : "bg-[#2563eb] group-hover:bg-[#3b82f6]"
                      }`}
                    />
                  </div>

                  <div className="absolute -bottom-9 flex w-full flex-col items-center gap-0.5">
                    <ModelProviderBadge
                      modelName={pt.providerBadgeName}
                      provider={entityView === "labs" ? pt.label : undefined}
                      catalog={catalog}
                      size="sm"
                    />
                    <span className="max-w-full truncate text-[10px] text-muted-foreground">
                      {shortLabel(pt.label)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
      </div>
    </SkeletonReveal>
  );
}
