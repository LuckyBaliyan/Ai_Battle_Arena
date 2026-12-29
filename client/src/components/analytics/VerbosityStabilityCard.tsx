import { useEffect, useRef } from "react";
import gsap from "gsap";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import { formatNumber, formatPercent } from "@/lib/utils";
import type {
  PositionBiasSummary,
  ScenarioStabilitySummary,
  VerbosityStatsSummary,
} from "./analyticsTypesLocal";

interface VerbosityStabilityCardProps {
  verbosityStats: VerbosityStatsSummary | undefined;
  positionBias: PositionBiasSummary | undefined;
  scenarioStability: ScenarioStabilitySummary | undefined;
  suspiciousPassRuns: number;
  leakDetectedRuns: number;
  isLoading: boolean;
}

// Renders the Verbosity & Stability dumbbell span chart and judge consistency metrics.
export function VerbosityStabilityCard({
  verbosityStats,
  positionBias,
  scenarioStability,
  suspiciousPassRuns,
  leakDetectedRuns,
  isLoading,
}: VerbosityStabilityCardProps) {
  const trackRef = useRef<HTMLDivElement>(null);

  const loserChars = verbosityStats?.avgLoserChars ?? null;
  const winnerChars = verbosityStats?.avgWinnerChars ?? null;
  const hasDumbbellData = loserChars !== null && winnerChars !== null;

  const maxChars = hasDumbbellData
    ? Math.max(loserChars, winnerChars, 1) * 1.15
    : 1;
  const loserPct = hasDumbbellData ? Math.max(6, (loserChars / maxChars) * 100) : 25;
  const winnerPct = hasDumbbellData ? Math.max(6, (winnerChars / maxChars) * 100) : 75;
  const leftPct = Math.min(loserPct, winnerPct);
  const widthPct = Math.max(4, Math.abs(winnerPct - loserPct));
  const delta = hasDumbbellData ? winnerChars - loserChars : null;

  // Animates the dumbbell connector bar width smoothly using GSAP.
  useEffect(() => {
    if (!trackRef.current || !hasDumbbellData) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".dumbbell-span",
        { scaleX: 0, transformOrigin: "left" },
        { scaleX: 1, duration: 0.65, ease: "power2.out" }
      );
    }, trackRef);
    return () => ctx.revert();
  }, [hasDumbbellData, loserChars, winnerChars]);

  const skeletonCard = (
    <Card className="h-full">
      <CardHeader>
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3.5 w-52" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-44 w-full" />
      </CardContent>
    </Card>
  );

  return (
    <SkeletonReveal loading={isLoading} skeleton={skeletonCard} className="h-full">
      <Card className="dash-reveal flex h-full flex-col justify-between">
      <CardHeader>
        <CardTitle>Verbosity &amp; Stability</CardTitle>
        <CardDescription>
          Winner vs. loser length and judge consistency.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between">
        <div ref={trackRef}>
          <div className="font-mono-nums mb-5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Delta ({formatNumber(verbosityStats?.standardRunsCount)} runs)
            </span>
            <span className="font-semibold text-foreground">
              {delta !== null
                ? `${delta >= 0 ? "+" : ""}${formatNumber(delta)} chars`
                : "—"}
            </span>
          </div>

          {hasDumbbellData ? (
            <div className="relative my-6 px-2">
              <div className="h-1.5 w-full rounded-full bg-border" />
              <div
                className="dumbbell-span absolute top-0 h-1.5 rounded-full bg-primary"
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              />
              {/* Loser marker */}
              <div
                className="absolute -top-1.5 -translate-x-1/2 text-center"
                style={{ left: `${loserPct}%` }}
              >
                <span className="font-mono-nums absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] text-muted-foreground">
                  Loser
                </span>
                <div className="h-4 w-4 rounded-full border-2 border-muted-foreground bg-card" />
                <span className="font-mono-nums mt-1 block text-[11px] font-medium text-foreground">
                  {formatNumber(loserChars)}
                </span>
              </div>
              {/* Winner marker */}
              <div
                className="absolute -top-1.5 -translate-x-1/2 text-center"
                style={{ left: `${winnerPct}%` }}
              >
                <span className="font-mono-nums absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-semibold text-primary">
                  Winner
                </span>
                <div className="h-4 w-4 rounded-full border-2 border-primary bg-primary" />
                <span className="font-mono-nums mt-1 block text-[11px] font-semibold text-foreground">
                  {formatNumber(winnerChars)}
                </span>
              </div>
            </div>
          ) : (
            <div className="my-4 flex h-16 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
              No standard verbosity runs recorded.
            </div>
          )}
        </div>

        <div className="font-mono-nums mt-4 space-y-2 border-t border-border pt-3 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Position Flip Rate</span>
            <span className="font-semibold text-foreground">
              {positionBias?.flipRate !== null &&
              positionBias?.flipRate !== undefined
                ? `${formatPercent(positionBias.flipRate, false, 1)} (${
                    positionBias.flippedWinnerPairs
                  }/${positionBias.pairedSwapGroups})`
                : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Scenario Consistency</span>
            <span className="font-semibold text-foreground">
              {scenarioStability?.consistencyRate !== null &&
              scenarioStability?.consistencyRate !== undefined
                ? `${formatPercent(scenarioStability.consistencyRate, false, 1)} (${
                    scenarioStability.unanimousGroups
                  }/${scenarioStability.repeatedScenarioGroups})`
                : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Audit Flags</span>
            <span className="font-semibold text-foreground">
              {formatNumber(suspiciousPassRuns + leakDetectedRuns)} (
              {formatNumber(suspiciousPassRuns)} susp /{" "}
              {formatNumber(leakDetectedRuns)} leak)
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
    </SkeletonReveal>
  );
}
