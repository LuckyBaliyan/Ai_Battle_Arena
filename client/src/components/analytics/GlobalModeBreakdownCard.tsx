import { useMemo, useState } from "react";
import { Globe } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import {
  buildGlobalModeBreakdown,
  type BreakdownMode,
} from "@/lib/modeBreakdownAdapter";
import { formatMs, formatNumber, formatPercent } from "@/lib/utils";
import type { AnalyticsData, BattleRunItem } from "@/types/analytics.types";

interface GlobalModeBreakdownCardProps {
  analytics: AnalyticsData | undefined;
  runs: BattleRunItem[] | undefined;
  isLoading: boolean;
}

const MODE_COLORS: Record<"coding" | "standard" | "reasoning", string> = {
  coding: "var(--chart-1)",
  standard: "var(--chart-2)",
  reasoning: "var(--chart-4)",
};

const SELECTOR_TABS: Array<{ key: BreakdownMode; label: string }> = [
  { key: "all", label: "All" },
  { key: "coding", label: "Coding" },
  { key: "standard", label: "Standard" },
  { key: "reasoning", label: "Reasoning" },
];

// Renders the 50/50 split Global Mode & Outcome Breakdown card bound to real analytics and run telemetry.
export function GlobalModeBreakdownCard({
  analytics,
  runs,
  isLoading,
}: GlobalModeBreakdownCardProps) {
  const [selectedMode, setSelectedMode] = useState<BreakdownMode>("all");

  const breakdown = useMemo(
    () => buildGlobalModeBreakdown(analytics, runs),
    [analytics, runs]
  );

  const skeletonCard = (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-56" />
        <Skeleton className="h-3.5 w-72" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-64 w-full" />
      </CardContent>
    </Card>
  );

  const active = breakdown.modes[selectedMode];
  const modeSlices: Array<{
    key: "coding" | "standard" | "reasoning";
    label: string;
    count: number;
    sharePct: number;
    color: string;
  }> = [
    {
      key: "coding",
      label: "Coding",
      count: breakdown.modes.coding.count,
      sharePct: breakdown.modes.coding.sharePct,
      color: MODE_COLORS.coding,
    },
    {
      key: "standard",
      label: "Standard",
      count: breakdown.modes.standard.count,
      sharePct: breakdown.modes.standard.sharePct,
      color: MODE_COLORS.standard,
    },
    {
      key: "reasoning",
      label: "Reasoning",
      count: breakdown.modes.reasoning.count,
      sharePct: breakdown.modes.reasoning.sharePct,
      color: MODE_COLORS.reasoning,
    },
  ];

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const totalForRing = Math.max(1, breakdown.totalRuns);
  let cumulativeOffset = 0;

  return (
    <SkeletonReveal loading={isLoading} skeleton={skeletonCard}>
      {!analytics ? (
        <Card>
          <CardHeader>
            <CardTitle>Mode &amp; Outcome Breakdown</CardTitle>
            <CardDescription>No global breakdown data available.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card className="dash-reveal">
      <CardHeader className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Mode &amp; Outcome Breakdown</CardTitle>
          <CardDescription>
            Distribution of evaluated battles, outcome decisiveness, and latency
            across modes.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="gap-1.5">
            <Globe className="h-3 w-3 text-primary" />
            <span>Global Scope</span>
          </Badge>
          <Badge variant="default" className="tabular-nums">
            Previewing: {active.label}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Left Pane: Mode Coverage Donut & Interactive Mode Rows */}
          <div className="flex flex-col justify-between rounded-2xl border border-border bg-background/50 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h4 className="font-heading text-sm font-semibold text-foreground">
                Mode Coverage
              </h4>
              <span className="text-xs tabular-nums text-muted-foreground">
                {formatNumber(breakdown.totalRuns)} total runs
              </span>
            </div>

            <div className="my-5 flex flex-col items-center gap-6 sm:flex-row">
              <div className="relative h-36 w-36 shrink-0">
                <svg
                  viewBox="0 0 140 140"
                  className="h-full w-full -rotate-90"
                  role="img"
                  aria-label="Global battle mode coverage donut chart"
                >
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="var(--border)"
                    strokeWidth="16"
                  />
                  {breakdown.totalRuns > 0 &&
                    modeSlices.map((slice) => {
                      if (slice.count <= 0) return null;
                      const segLen = (slice.count / totalForRing) * circumference;
                      const dashArray = `${segLen} ${circumference - segLen}`;
                      const dashOffset = -cumulativeOffset;
                      cumulativeOffset += segLen;
                      const isDimmed =
                        selectedMode !== "all" && selectedMode !== slice.key;
                      return (
                        <circle
                          key={slice.key}
                          cx="70"
                          cy="70"
                          r={radius}
                          fill="none"
                          stroke={slice.color}
                          strokeWidth={selectedMode === slice.key ? "19" : "16"}
                          strokeDasharray={dashArray}
                          strokeDashoffset={dashOffset}
                          opacity={isDimmed ? 0.3 : 1}
                          className="cursor-pointer transition-all duration-200"
                          onMouseEnter={() => setSelectedMode(slice.key)}
                          onClick={() =>
                            setSelectedMode((prev) =>
                              prev === slice.key ? "all" : slice.key
                            )
                          }
                        />
                      );
                    })}
                </svg>

                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-2xl font-bold tracking-tight tabular-nums text-foreground">
                    {formatNumber(active.count)}
                  </span>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {active.label}
                  </span>
                </div>
              </div>

              <div className="w-full flex-1 space-y-2">
                {modeSlices.map((slice) => {
                  const isSelected = selectedMode === slice.key;
                  return (
                    <button
                      key={slice.key}
                      type="button"
                      onMouseEnter={() => setSelectedMode(slice.key)}
                      onClick={() =>
                        setSelectedMode((prev) =>
                          prev === slice.key ? "all" : slice.key
                        )
                      }
                      className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs transition-colors ${
                        isSelected
                          ? "border-primary/50 bg-primary/10"
                          : "border-border bg-card hover:bg-muted/70"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="font-medium text-foreground">
                          {slice.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 tabular-nums">
                        <span className="font-semibold text-foreground">
                          {formatNumber(slice.count)}
                        </span>
                        <span className="w-12 text-right text-muted-foreground">
                          {slice.sharePct.toFixed(1)}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground">
              Click or hover a slice or mode row to inspect outcome and latency
              metrics.
            </p>
          </div>

          {/* Right Pane: Mode & Outcome Inspector */}
          <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-border bg-background/50 p-4 sm:p-5">
            {/* Segmented Mode Selector + Subheader */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h4 className="font-heading text-sm font-semibold text-foreground">
                  {active.label}
                </h4>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {active.count === 0 && active.mode === "reasoning"
                    ? "0 runs · Pending export"
                    : `${formatNumber(active.count)} ${
                        active.count === 1 ? "run" : "runs"
                      }`}
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Inspect mode"
                className="inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-pill)] border border-border bg-card p-[3px]"
              >
                {SELECTOR_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selectedMode === tab.key}
                    onClick={() => setSelectedMode(tab.key)}
                    className={`cursor-pointer rounded-[var(--radius-pill)] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      selectedMode === tab.key
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Decisive Wins vs. Draws Stacked Bar */}
            <div className="space-y-2 rounded-xl border border-border bg-card p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  Decisive Wins vs. Draws
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {active.count > 0
                    ? `${formatNumber(active.decisiveWins)} wins (${active.decisivePct.toFixed(
                        0
                      )}%) · ${formatNumber(active.draws)} draws`
                    : "No outcomes yet"}
                </span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                {active.count > 0 && active.decisiveWins + active.draws > 0 ? (
                  <>
                    <div
                      className="h-full bg-chart-1 transition-all duration-300"
                      style={{ width: `${active.decisivePct}%` }}
                      title={`Decisive Wins: ${active.decisiveWins}`}
                    />
                    <div
                      className="h-full bg-chart-2/70 transition-all duration-300"
                      style={{ width: `${active.drawPct}%` }}
                      title={`Draws: ${active.draws}`}
                    />
                  </>
                ) : null}
              </div>
            </div>

            {/* Latency Breakdown */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-foreground">
                Latency Breakdown
              </span>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-border bg-card px-3 py-2">
                  <span className="block text-[10px] text-muted-foreground">
                    Generation
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold tabular-nums text-foreground">
                    {formatMs(active.avgGenerationMs)}
                  </span>
                </div>
                <div className="rounded-xl border border-border bg-card px-3 py-2">
                  <span className="block text-[10px] text-muted-foreground">
                    Judge
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold tabular-nums text-foreground">
                    {formatMs(active.avgJudgeMs)}
                  </span>
                </div>
                <div className="rounded-xl border border-border bg-card px-3 py-2">
                  <span className="block text-[10px] text-muted-foreground">
                    Total
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold tabular-nums text-foreground">
                    {formatMs(active.avgTotalMs)}
                  </span>
                </div>
                <div className="rounded-xl border border-border bg-card px-3 py-2">
                  <span className="block text-[10px] text-muted-foreground">
                    Sandbox
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold tabular-nums text-foreground">
                    {active.mode === "standard" || active.mode === "reasoning"
                      ? "N/A"
                      : formatMs(active.avgSandboxMs)}
                  </span>
                </div>
              </div>
            </div>

            {/* Mode Evidence Strip */}
            <div className="rounded-xl border border-border bg-card p-3.5">
              <span className="mb-2 block text-xs font-medium text-foreground">
                Mode Evidence
              </span>
              {active.mode === "coding" || active.mode === "all" ? (
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Test Pass (0–1)
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatPercent(active.avgPassRate, true, 1)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Edge-Case (0–1)
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatPercent(active.avgEdgeCasePassRate, true, 1)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Judge (0–10)
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {active.avgJudgeScore !== null
                        ? `${active.avgJudgeScore.toFixed(2)} / 10`
                        : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Audit Flags
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatNumber(active.suspiciousPassRuns)} susp /{" "}
                      {formatNumber(active.leakDetectedRuns)} leak
                    </span>
                  </div>
                </div>
              ) : active.mode === "standard" ? (
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Winner Avg
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {active.avgWinnerChars !== null
                        ? `${formatNumber(active.avgWinnerChars)} chars`
                        : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Loser Avg
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {active.avgLoserChars !== null
                        ? `${formatNumber(active.avgLoserChars)} chars`
                        : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Judge (0–10)
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {active.avgJudgeScore !== null
                        ? `${active.avgJudgeScore.toFixed(2)} / 10`
                        : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Sandbox / Pass
                    </span>
                    <span className="font-semibold tabular-nums text-muted-foreground">
                      N/A
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Export Status
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {active.count === 0
                        ? "0 runs · Pending export"
                        : `${formatNumber(active.count)} runs`}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Judge (0–10)
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {active.avgJudgeScore !== null
                        ? `${active.avgJudgeScore.toFixed(2)} / 10`
                        : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Sandbox / Pass
                    </span>
                    <span className="font-semibold tabular-nums text-muted-foreground">
                      N/A
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
      )}
    </SkeletonReveal>
  );
}
