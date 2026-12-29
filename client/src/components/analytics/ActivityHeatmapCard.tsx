import { useMemo, useState } from "react";
import { Globe } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/utils";
import type { ActivityHeatmapData, AnalyticsData } from "@/types/analytics.types";

interface ActivityHeatmapCardProps {
  data: AnalyticsData | undefined;
  isLoading: boolean;
  scope: "user" | "global";
}

interface HeatmapCell {
  date: string;
  count: number;
  isFuture: boolean;
}

const TOTAL_WEEKS = 52;
const DAYS_PER_WEEK = 7;
const TOTAL_CELLS = TOTAL_WEEKS * DAYS_PER_WEEK;

// Shifts a YYYY-MM-DD date string by a given number of days in UTC.
function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

// Maps a daily battle count and future flag to a theme-aware cell style for light and dark modes.
function getCellClass(count: number, isFuture: boolean): string {
  if (isFuture) {
    return "border border-border bg-black/[0.03] dark:bg-white/[0.04]";
  }
  if (count <= 0) {
    return "border border-black/10 bg-black/[0.06] dark:border-white/10 dark:bg-white/[0.08]";
  }
  if (count === 1) return "bg-primary/25";
  if (count === 2) return "bg-primary/50";
  if (count <= 4) return "bg-primary/75";
  return "bg-primary";
}

// Builds a full 52-week (364-day) grid with empty dots for future days so no blank card space remains.
function buildHeatmapColumns(days: ActivityHeatmapData["days"]): HeatmapCell[][] {
  const todayStr = new Date().toISOString().slice(0, 10);
  const countMap = new Map<string, number>();

  for (const item of days) {
    if (item.date) {
      countMap.set(item.date, (countMap.get(item.date) ?? 0) + item.count);
    }
  }

  const sortedDates = Array.from(countMap.keys()).sort();
  const earliest = sortedDates[0];
  const latest = sortedDates[sortedDates.length - 1];

  let startDate = todayStr;
  if (earliest && latest) {
    const diffDays = Math.round(
      (new Date(`${latest}T00:00:00Z`).getTime() -
        new Date(`${earliest}T00:00:00Z`).getTime()) /
      86400000
    );
    startDate =
      diffDays >= TOTAL_CELLS ? shiftDateStr(latest, -(TOTAL_CELLS - 1)) : earliest;
  }

  const cells: HeatmapCell[] = [];
  for (let i = 0; i < TOTAL_CELLS; i++) {
    const date = shiftDateStr(startDate, i);
    const isFuture = date > todayStr;
    cells.push({
      date,
      count: isFuture ? 0 : countMap.get(date) ?? 0,
      isFuture,
    });
  }

  const columns: HeatmapCell[][] = [];
  for (let w = 0; w < TOTAL_WEEKS; w++) {
    columns.push(cells.slice(w * DAYS_PER_WEEK, (w + 1) * DAYS_PER_WEEK));
  }
  return columns;
}

// Renders either the 52-week user Coding Activity heatmap or the Global Arena Activity fallback card.
export function ActivityHeatmapCard({
  data,
  isLoading,
  scope,
}: ActivityHeatmapCardProps) {
  const [hoveredDay, setHoveredDay] = useState<HeatmapCell | null>(null);

  const columns = useMemo(() => {
    return buildHeatmapColumns(data?.activityHeatmap?.days ?? []);
  }, [data?.activityHeatmap?.days]);

  const skeletonCard = (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3.5 w-64" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-28 w-full" />
      </CardContent>
    </Card>
  );

  const renderContent = () => {
    if (!data) {
      return (
        <Card>
          <CardHeader>
            <CardTitle>Activity Heatmap</CardTitle>
            <CardDescription>No activity data available.</CardDescription>
          </CardHeader>
        </Card>
      );
    }

    if (scope === "global" || !data.activityHeatmap) {
      const activeModels = data.modelMatrix?.length ?? 0;
      return (
        <Card className="dash-reveal">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-primary" />
                <span>Global Arena Activity</span>
              </CardTitle>
              <CardDescription>
                Platform-wide evaluation volume across all registered models.
              </CardDescription>
            </div>
            <div className="font-mono-nums flex flex-wrap gap-4 text-xs">
            <div>
              <span className="text-muted-foreground">Runs: </span>
              <span className="font-semibold text-foreground">
                {formatNumber(data.totalRunsAnalyzed)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Coding: </span>
              <span className="font-semibold text-foreground">
                {formatNumber(data.codingStats?.codingRunsCount)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Active Models: </span>
              <span className="font-semibold text-foreground">
                {formatNumber(activeModels)}
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex min-h-[112px] flex-col justify-center rounded-xl border border-dashed border-border bg-muted/30 px-5 py-4">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Platform-wide daily heatmap aggregation is connected to global
              evaluation totals. Switch to{" "}
              <span className="font-semibold text-foreground">User</span> scope
              to inspect your personal 52-week battle grid, active days, and
              current streak.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const heatmap = data.activityHeatmap;

  return (
    <Card className="dash-reveal">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Coding Activity</CardTitle>
          <CardDescription>
            Daily battle volume over the last 52 weeks.
          </CardDescription>
        </div>

        <div className="font-mono-nums flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
          <div>
            <span className="text-muted-foreground">Total Battles: </span>
            <span className="font-semibold text-foreground">
              {formatNumber(heatmap.totalBattles)}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Active Days: </span>
            <span className="font-semibold text-foreground">
              {formatNumber(heatmap.activeDaysCount)}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Current Streak: </span>
            <span className="font-semibold text-foreground">
              {formatNumber(heatmap.currentStreakDays)} days
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Longest Streak: </span>
            <span className="font-semibold text-foreground">
              {formatNumber(heatmap.longestStreakDays)} days
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="overflow-x-auto pb-2">
          <div className="grid min-w-[680px] grid-flow-col auto-cols-fr gap-1">
            {columns.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1">
                {week.map((day) => (
                  <button
                    key={day.date}
                    type="button"
                    onMouseEnter={() => setHoveredDay(day)}
                    onFocus={() => setHoveredDay(day)}
                    onMouseLeave={() => setHoveredDay(null)}
                    aria-label={
                      day.isFuture
                        ? `${day.date}: Upcoming`
                        : `${day.date}: ${day.count} battles`
                    }
                    className={`aspect-square w-full cursor-pointer rounded-[3px] transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${getCellClass(
                      day.count,
                      day.isFuture
                    )}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="font-mono-nums min-h-[16px]">
            {hoveredDay
              ? hoveredDay.isFuture
                ? `${hoveredDay.date}: Upcoming`
                : `${hoveredDay.date}: ${hoveredDay.count} ${hoveredDay.count === 1 ? "battle" : "battles"
                }`
              : "Hover a cell to inspect daily battle count"}
          </span>

          <div className="flex items-center gap-1.5">
            <span>Future</span>
            <span className="h-2.5 w-2.5 rounded-[2px] border border-dashed border-black/15 bg-black/[0.03] dark:border-white/15 dark:bg-white/[0.04]" />
            <span className="ml-1.5">Less</span>
            <span className="h-2.5 w-2.5 rounded-[2px] border border-black/10 bg-black/[0.06] dark:border-white/10 dark:bg-white/[0.08]" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-primary/25" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-primary/50" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-primary/75" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-primary" />
            <span>More</span>
          </div>
        </div>
      </CardContent>
    </Card>
    );
  };

  return (
    <SkeletonReveal loading={isLoading} skeleton={skeletonCard}>
      {renderContent()}
    </SkeletonReveal>
  );
}
