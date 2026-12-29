import { useEffect, useMemo, useRef } from "react";
import gsap from "gsap";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import { formatPercent } from "@/lib/utils";
import type { CodingStatsSummary } from "./analyticsTypesLocal";
import type { ModelMatrixItem } from "@/types/analytics.types";

interface PassEdgeBarChartProps {
  models: ModelMatrixItem[] | undefined;
  codingStats: CodingStatsSummary | undefined;
  isLoading: boolean;
}

// Shortens long model identifiers cleanly for compact bar chart x-axis labels.
function shortModelName(name: string): string {
  const clean = name.split("/").pop() ?? name;
  return clean.length > 11 ? `${clean.slice(0, 10)}…` : clean;
}

// Renders a grouped bar chart comparing standard Pass Rate vs Edge-Case Pass Rate per coding model.
export function PassEdgeBarChart({
  models,
  codingStats,
  isLoading,
}: PassEdgeBarChartProps) {
  const barsRef = useRef<HTMLDivElement>(null);

  const codingModels = useMemo(() => {
    if (!models) return [];
    return models
      .filter((m) => m.avgPassRate !== null)
      .sort((a, b) => (b.avgPassRate ?? 0) - (a.avgPassRate ?? 0))
      .slice(0, 4);
  }, [models]);

  // Animates grouped bar heights upward using GSAP on data updates.
  useEffect(() => {
    if (!barsRef.current || codingModels.length === 0) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".pass-bar-fill",
        { scaleY: 0, transformOrigin: "bottom" },
        {
          scaleY: 1,
          duration: 0.6,
          stagger: 0.05,
          ease: "power2.out",
        }
      );
    }, barsRef);
    return () => ctx.revert();
  }, [codingModels]);

  const skeletonCard = (
    <Card className="h-full">
      <CardHeader>
        <Skeleton className="h-5 w-40" />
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
        <CardTitle>Pass vs. Edge-Case Rate</CardTitle>
        <CardDescription>
          Standard test pass rate against edge-case pass rate.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between">
        {codingModels.length === 0 ? (
          <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
            No coding sandbox pass rates recorded.
          </div>
        ) : (
          <div ref={barsRef} className="grid grid-cols-4 gap-3 pt-4">
            {codingModels.map((item) => {
              const passPct = Math.round((item.avgPassRate ?? 0) * 100);
              const edgePct = Math.round((item.avgEdgeCasePassRate ?? 0) * 100);
              return (
                <div key={item.model} className="flex flex-col items-center">
                  <div className="flex h-36 w-full items-end justify-center gap-1.5">
                    <div className="flex h-full flex-col items-center justify-end">
                      <span className="font-mono-nums mb-1 text-[10px] text-muted-foreground">
                        {passPct}%
                      </span>
                      <div
                        className="pass-bar-fill w-3.5 rounded-t-md bg-chart-1"
                        style={{ height: `${Math.max(8, passPct)}%` }}
                        title={`${item.model} Pass Rate: ${passPct}%`}
                      />
                    </div>
                    <div className="flex h-full flex-col items-center justify-end">
                      <span className="font-mono-nums mb-1 text-[10px] text-muted-foreground">
                        {item.avgEdgeCasePassRate !== null ? `${edgePct}%` : "—"}
                      </span>
                      <div
                        className="pass-bar-fill w-3.5 rounded-t-md bg-chart-2"
                        style={{
                          height: `${
                            item.avgEdgeCasePassRate !== null
                              ? Math.max(8, edgePct)
                              : 4
                          }%`,
                        }}
                        title={`${item.model} Edge-Case Rate: ${
                          item.avgEdgeCasePassRate !== null ? `${edgePct}%` : "—"
                        }`}
                      />
                    </div>
                  </div>
                  <span
                    className="mt-2 max-w-full truncate text-[10px] font-medium text-muted-foreground"
                    title={item.model}
                  >
                    {shortModelName(item.model)}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className="font-mono-nums mt-4 flex flex-wrap items-center gap-4 border-t border-border pt-3 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-chart-1" />
            <span>
              Pass {formatPercent(codingStats?.avgPassRate, true, 1)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-chart-2" />
            <span>
              Edge {formatPercent(codingStats?.avgEdgeCasePassRate, true, 1)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
    </SkeletonReveal>
  );
}
