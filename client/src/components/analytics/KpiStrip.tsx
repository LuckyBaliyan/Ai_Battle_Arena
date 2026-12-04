import { Activity, Award, CheckCircle2, Flame, Trophy } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMs, formatNumber, formatPercent } from "@/lib/utils";
import type { AnalyticsData } from "@/types/analytics.types";

interface KpiStripProps {
  data: AnalyticsData | undefined;
  isLoading: boolean;
  scope: "user" | "global";
}

// Renders the 4-card KPI summary strip with null-safe formatting and loading skeletons.
export function KpiStrip({ data, isLoading, scope }: KpiStripProps) {
  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Card key={idx}>
            <CardContent className="p-5">
              <Skeleton className="mb-3 h-4 w-28" />
              <Skeleton className="mb-2 h-8 w-24" />
              <Skeleton className="h-3 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const topEloItem = data.codingElo?.leaderboard?.[0];
  const streakDays = data.activityHeatmap?.currentStreakDays ?? 0;
  const activeDays = data.activityHeatmap?.activeDaysCount ?? 0;

  const cards = [
    {
      label: "Total Runs Analyzed",
      value: formatNumber(data.totalRunsAnalyzed),
      sub: `${formatNumber(data.codingStats?.codingRunsCount)} coding runs`,
      icon: Activity,
      accent: "text-primary",
    },
    {
      label: "Avg Pass Rate",
      value: formatPercent(data.codingStats?.avgPassRate, true, 1),
      sub: `${formatPercent(data.codingStats?.avgEdgeCasePassRate, true, 1)} edge-case pass`,
      icon: CheckCircle2,
      accent: "text-chart-2",
    },
    {
      label: "Avg Judge Score",
      value:
        data.codingStats?.avgCodingJudgeScore !== null &&
        data.codingStats?.avgCodingJudgeScore !== undefined
          ? `${data.codingStats.avgCodingJudgeScore.toFixed(1)} / 10`
          : "—",
      sub: `${formatMs(data.codingStats?.avgSandboxRuntimeMs)} avg sandbox`,
      icon: Award,
      accent: "text-chart-4",
    },
    scope === "user"
      ? {
          label: "Current Streak",
          value: `${formatNumber(streakDays)} days`,
          sub: `${formatNumber(activeDays)} active days`,
          icon: Flame,
          accent: "text-chart-1",
        }
      : {
          label: "Top Coding Elo",
          value: topEloItem ? formatNumber(topEloItem.elo) : "—",
          sub: topEloItem ? topEloItem.model : "No rated models yet",
          icon: Trophy,
          accent: "text-chart-1",
        },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card key={card.label} className="dash-reveal">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  {card.label}
                </span>
                <Icon className={`h-4 w-4 ${card.accent}`} aria-hidden="true" />
              </div>
              <div className="font-mono-nums mt-2 text-2xl font-bold tracking-tight text-foreground">
                {card.value}
              </div>
              <p className="font-mono-nums mt-1 truncate text-xs text-muted-foreground">
                {card.sub}
              </p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
