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
import { formatMs, formatNumber } from "@/lib/utils";

interface EvaluationMixDonutProps {
  totalRunsAnalyzed: number;
  codingRunsCount: number;
  standardRunsCount: number;
  avgSandboxRuntimeMs: number | null;
  isLoading: boolean;
}

// Renders the Evaluation Mix donut ring chart with center total and sandbox runtime footer.
export function EvaluationMixDonut({
  totalRunsAnalyzed,
  codingRunsCount,
  standardRunsCount,
  avgSandboxRuntimeMs,
  isLoading,
}: EvaluationMixDonutProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  const otherRuns = Math.max(
    0,
    totalRunsAnalyzed - codingRunsCount - standardRunsCount
  );
  const total = Math.max(1, codingRunsCount + standardRunsCount + otherRuns);

  const segments = [
    {
      label: "Coding Sandbox Runs",
      count: codingRunsCount,
      color: "var(--chart-1)",
    },
    {
      label: "Standard Text Runs",
      count: standardRunsCount,
      color: "var(--chart-2)",
    },
    {
      label: "Other / Uncategorized",
      count: otherRuns,
      color: "var(--chart-4)",
    },
  ];

  const radius = 50;
  const circumference = 2 * Math.PI * radius;

  // Animates the donut ring segments cleanly using GSAP on data changes.
  useEffect(() => {
    if (!svgRef.current || totalRunsAnalyzed <= 0) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".donut-ring-seg",
        { opacity: 0, scale: 0.9, transformOrigin: "70px 70px" },
        {
          opacity: 1,
          scale: 1,
          duration: 0.55,
          stagger: 0.08,
          ease: "power2.out",
        }
      );
    }, svgRef);
    return () => ctx.revert();
  }, [totalRunsAnalyzed, codingRunsCount, standardRunsCount]);

  let cumulativeOffset = 0;

  const skeletonCard = (
    <Card className="h-full">
      <CardHeader>
        <Skeleton className="h-5 w-36" />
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
          <CardTitle>Evaluation Mix</CardTitle>
          <CardDescription>
            Breakdown of analyzed runs by evaluation track.
          </CardDescription>
        </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between">
        <div className="flex items-center justify-center py-2">
          <div className="relative h-36 w-36">
            <svg
              ref={svgRef}
              viewBox="0 0 140 140"
              className="h-full w-full -rotate-90"
              role="img"
              aria-label="Evaluation mix donut chart"
            >
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="var(--border)"
                strokeWidth="16"
              />
              {totalRunsAnalyzed > 0 &&
                segments.map((seg) => {
                  if (seg.count <= 0) return null;
                  const segLength = (seg.count / total) * circumference;
                  const dashArray = `${segLength} ${circumference - segLength}`;
                  const dashOffset = -cumulativeOffset;
                  cumulativeOffset += segLength;
                  return (
                    <circle
                      key={seg.label}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="16"
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      className="donut-ring-seg"
                    />
                  );
                })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono-nums text-xl font-bold text-foreground">
                {formatNumber(totalRunsAnalyzed)}
              </span>
              <span className="text-[10px] text-muted-foreground">Runs</span>
            </div>
          </div>
        </div>

        <div className="font-mono-nums mt-3 space-y-2 border-t border-border pt-3 text-[11px]">
          {segments.map((seg) => (
            <div key={seg.label} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="font-sans text-muted-foreground">
                  {seg.label}
                </span>
              </div>
              <span className="font-semibold text-foreground">
                {formatNumber(seg.count)}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between border-t border-border/70 pt-2">
            <span className="font-sans text-muted-foreground">
              Avg Sandbox Runtime
            </span>
            <span className="font-semibold text-foreground">
              {formatMs(avgSandboxRuntimeMs)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
    </SkeletonReveal>
  );
}
