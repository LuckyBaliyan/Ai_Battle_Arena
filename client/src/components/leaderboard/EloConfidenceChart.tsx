import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { LeaderboardMode, LeaderboardRow } from "@/lib/leaderboardAdapter";
import { formatNumber } from "@/lib/utils";
import type { LlmCatalogItem } from "@/types/analytics.types";

interface EloConfidenceChartProps {
  rows: LeaderboardRow[];
  mode: LeaderboardMode;
  catalog?: LlmCatalogItem[];
  selectedModel: string | null;
  onSelectModel: (row: LeaderboardRow) => void;
  isLoading: boolean;
}

type BarMetricMode = "elo" | "judge" | "winRate";

interface BarPoint {
  row: LeaderboardRow;
  value: number;
  displayValue: string;
  spread: number;
}

// Truncates long model names cleanly for chart x-axis labels.
function shortLabel(name: string): string {
  return name.length > 16 ? `${name.slice(0, 15)}…` : name;
}

// Resolves which metric, heading, and scale the bar chart should render for the active mode.
function resolveChartMetric(
  rows: LeaderboardRow[],
  mode: LeaderboardMode
): {
  title: string;
  metricMode: BarMetricMode;
  points: BarPoint[];
  minVal: number;
  maxVal: number;
  midVal: number;
  formatTick: (val: number) => string;
} {
  const eloRows = rows.filter((r) => r.elo !== null);
  if ((mode === "all" || mode === "coding") && eloRows.length > 0) {
    const vals = eloRows.slice(0, 8).map((r) => r.elo ?? 1000);
    const minVal = Math.floor((Math.min(...vals) - 60) / 50) * 50;
    const maxVal = Math.ceil((Math.max(...vals) + 60) / 50) * 50;
    const span = Math.max(100, maxVal - minVal);
    return {
      title: "ELO & 95% CONFIDENCE INTERVAL",
      metricMode: "elo",
      points: eloRows.slice(0, 8).map((row) => ({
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

  const judgeRows = rows.filter((r) => r.judgeScore !== null);
  if (judgeRows.length > 0) {
    return {
      title:
        mode === "reasoning"
          ? "VERIFICATION / JUDGE SCORE & SPREAD (0–10)"
          : "JUDGE SCORE & SPREAD (0–10)",
      metricMode: "judge",
      points: judgeRows.slice(0, 8).map((row) => ({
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
    title: "WIN RATE & 95% CONFIDENCE INTERVAL",
    metricMode: "winRate",
    points: rows.slice(0, 8).map((row) => ({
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

// Renders the mode-aware bar + 95% whisker chart above the Rankings table with fixed height.
export function EloConfidenceChart({
  rows,
  mode,
  catalog,
  selectedModel,
  onSelectModel,
  isLoading,
}: EloConfidenceChartProps) {
  if (isLoading) {
    return (
      <Card className="min-h-[280px]">
        <CardContent className="p-5">
          <Skeleton className="mb-4 h-4 w-56" />
          <Skeleton className="h-[210px] w-full" />
        </CardContent>
      </Card>
    );
  }

  const { title, metricMode, points, minVal, maxVal, midVal, formatTick } =
    resolveChartMetric(rows, mode);
  const span = Math.max(1, maxVal - minVal);

  return (
    <Card className="min-h-[280px]">
      <CardContent className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            {title}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Click any bar to inspect
          </span>
        </div>

        {points.length === 0 ? (
          <div className="flex h-[210px] items-center justify-center rounded-xl border border-dashed border-border text-xs tabular-nums text-muted-foreground">
            {mode === "reasoning"
              ? "0 runs · Pending export"
              : "No evaluated runs available for the active filter."}
          </div>
        ) : (
          <div className="flex h-[210px] gap-4">
            {/* Y-Axis Ticks */}
            <div className="flex flex-col justify-between pb-10 text-right text-[11px] tabular-nums text-muted-foreground">
              <span>{formatTick(maxVal)}</span>
              <span>{formatTick(midVal)}</span>
              <span>{formatTick(minVal)}</span>
            </div>

            {/* Bars + Whiskers Area */}
            <div className="relative flex flex-1 items-end justify-around gap-3 border-b border-border pb-10">
              <div className="pointer-events-none absolute inset-x-0 top-0 bottom-10 flex flex-col justify-between">
                <div className="w-full border-t border-dashed border-border/70" />
                <div className="w-full border-t border-dashed border-border/70" />
                <div className="w-full border-t border-transparent" />
              </div>

              {points.map((pt) => {
                const heightPct = Math.max(
                  14,
                  Math.min(95, ((pt.value - minVal) / span) * 100)
                );
                const ciPx =
                  metricMode === "elo"
                    ? Math.min(22, Math.max(8, pt.spread * 0.45))
                    : Math.min(20, Math.max(8, (pt.spread / span) * 120));
                const isSelected = selectedModel === pt.row.model;

                return (
                  <button
                    key={pt.row.model}
                    type="button"
                    onClick={() => onSelectModel(pt.row)}
                    title={`${pt.row.model}: ${pt.displayValue}`}
                    className="group relative flex h-full max-w-[110px] flex-1 cursor-pointer flex-col items-center justify-end focus-visible:outline-none"
                  >
                    <div
                      className="relative flex w-full max-w-[64px] flex-col items-center justify-end"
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
                        <div className="h-px w-2.5 bg-white/80" />
                        <div className="w-px flex-1 bg-white/80" />
                        <div className="h-px w-2.5 bg-white/80" />
                      </div>

                      <div
                        className={`w-full flex-1 rounded-t-md transition-colors ${
                          isSelected
                            ? "bg-primary ring-2 ring-ring"
                            : "bg-primary/90 group-hover:bg-primary"
                        }`}
                      />
                    </div>

                    <div className="absolute -bottom-9 flex w-full flex-col items-center gap-0.5">
                      <ModelProviderBadge
                        modelName={pt.row.model}
                        catalog={catalog}
                        size="sm"
                      />
                      <span className="max-w-full truncate text-[10px] text-muted-foreground">
                        {shortLabel(pt.row.model)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
