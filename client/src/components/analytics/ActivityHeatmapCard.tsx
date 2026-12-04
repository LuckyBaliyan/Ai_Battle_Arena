import { useMemo, useState } from "react";
import { Globe } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/utils";
import type { ActivityHeatmapData, AnalyticsData } from "@/types/analytics.types";

interface ActivityHeatmapCardProps {
  data: AnalyticsData | undefined;
  isLoading: boolean;
  scope: "user" | "global";
}

// Maps a daily battle count to a theme-aware intensity background class.
function getIntensityClass(count: number): string {
  if (count <= 0) return "bg-muted border border-border/60";
  if (count === 1) return "bg-primary/25";
  if (count === 2) return "bg-primary/50";
  if (count <= 4) return "bg-primary/75";
  return "bg-primary";
}

// Organizes flat daily records into 7-row week columns for a 52-week contribution grid.
function buildHeatmapColumns(days: ActivityHeatmapData["days"]) {
  const recent = days.slice(-364);
  const columns: Array<Array<{ date: string; count: number }>> = [];
  for (let i = 0; i < recent.length; i += 7) {
    columns.push(recent.slice(i, i + 7));
  }
  return columns;
}

// Renders either the 52-week user Coding Activity heatmap or the Global Arena Activity fallback card.
export function ActivityHeatmapCard({
  data,
  isLoading,
  scope,
}: ActivityHeatmapCardProps) {
  const [hoveredDay, setHoveredDay] = useState<{
    date: string;
    count: number;
  } | null>(null);

  const columns = useMemo(() => {
    if (!data?.activityHeatmap?.days) return [];
    return buildHeatmapColumns(data.activityHeatmap.days);
  }, [data?.activityHeatmap?.days]);

  if (isLoading || !data) {
    return (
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
        {columns.length === 0 ? (
          <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
            No daily battle activity recorded yet.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto pb-2">
              <div className="inline-flex gap-1">
                {columns.map((week, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-1">
                    {week.map((day) => (
                      <button
                        key={day.date}
                        type="button"
                        onMouseEnter={() => setHoveredDay(day)}
                        onFocus={() => setHoveredDay(day)}
                        onMouseLeave={() => setHoveredDay(null)}
                        aria-label={`${day.date}: ${day.count} battles`}
                        className={`h-3 w-3 cursor-pointer rounded-[3px] transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${getIntensityClass(
                          day.count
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
                  ? `${hoveredDay.date}: ${hoveredDay.count} ${
                      hoveredDay.count === 1 ? "battle" : "battles"
                    }`
                  : "Hover a cell to inspect daily battle count"}
              </span>

              <div className="flex items-center gap-1.5">
                <span>Less</span>
                <span className="h-2.5 w-2.5 rounded-[2px] border border-border/60 bg-muted" />
                <span className="h-2.5 w-2.5 rounded-[2px] bg-primary/25" />
                <span className="h-2.5 w-2.5 rounded-[2px] bg-primary/50" />
                <span className="h-2.5 w-2.5 rounded-[2px] bg-primary/75" />
                <span className="h-2.5 w-2.5 rounded-[2px] bg-primary" />
                <span>More</span>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
