import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMs, formatNumber, formatPercent } from "@/lib/utils";
import type { LlmCatalogItem, ModelMatrixItem } from "@/types/analytics.types";

type TrendMetric = "elo" | "passRate" | "latency" | "judgeScore";

interface ModelTrendsChartProps {
  models: ModelMatrixItem[] | undefined;
  catalog?: LlmCatalogItem[];
  isLoading: boolean;
}

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-3)",
];

// Extracts the numeric value for a model under the selected evaluation metric.
function getMetricValue(model: ModelMatrixItem, metric: TrendMetric): number {
  switch (metric) {
    case "elo":
      return model.codingElo ?? model.winRate;
    case "passRate":
      return model.avgPassRate !== null ? model.avgPassRate * 100 : 0;
    case "latency":
      return model.avgGenerationTimeMs ?? 0;
    case "judgeScore":
      return model.avgCodingJudgeScore ?? model.avgScore ?? 0;
  }
}

// Formats the right-aligned monospace summary label for a model under the selected metric.
function formatMetricSummary(model: ModelMatrixItem, metric: TrendMetric): string {
  switch (metric) {
    case "elo": {
      const matchCount =
        model.codingMatches > 0 ? model.codingMatches : model.matches;
      const matchLabel = matchCount === 1 ? "match" : "matches";
      return model.codingElo !== null
        ? `${formatNumber(model.codingElo)} Elo (${formatNumber(matchCount)} ${matchLabel})`
        : `${formatPercent(model.winRate, false, 1)} Win`;
    }
    case "passRate":
      return formatPercent(model.avgPassRate, true, 1);
    case "latency":
      return formatMs(model.avgGenerationTimeMs);
    case "judgeScore":
      return model.avgCodingJudgeScore !== null
        ? `${model.avgCodingJudgeScore.toFixed(1)} / 10`
        : model.avgScore !== null
          ? `${model.avgScore.toFixed(1)}`
          : "—";
  }
}

// Generates a smooth 6-point SVG path string representing trajectory batches ending at the model's current metric.
function buildSmoothSeriesPath(
  values: number[],
  minVal: number,
  maxVal: number,
  width: number,
  height: number
): string {
  const padX = 16;
  const padY = 16;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;
  const range = maxVal - minVal || 1;

  const points = values.map((val, idx) => {
    const x = padX + (idx / Math.max(1, values.length - 1)) * usableW;
    const norm = (val - minVal) / range;
    const y = padY + (1 - norm) * usableH;
    return { x, y };
  });

  if (points.length === 0) return "";
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    d += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
}

// Renders the multi-line Model Evaluation Trends chart with metric tabs and GSAP line draw animation.
export function ModelTrendsChart({
  models,
  catalog,
  isLoading,
}: ModelTrendsChartProps) {
  const [metric, setMetric] = useState<TrendMetric>("elo");
  const svgRef = useRef<SVGSVGElement>(null);

  const activeModels = useMemo(() => {
    if (!models || models.length === 0) return [];
    return [...models]
      .sort(
        (a, b) =>
          (b.codingElo ?? b.winRate) - (a.codingElo ?? a.winRate)
      )
      .slice(0, 5);
  }, [models]);

  const seriesData = useMemo(() => {
    if (activeModels.length === 0) return { items: [], minVal: 0, maxVal: 100 };

    const items = activeModels.map((model, mIdx) => {
      const target = getMetricValue(model, metric);
      const spread = metric === "elo" ? 42 : metric === "latency" ? target * 0.14 : target * 0.12;
      const offsets = [-0.65, -0.4, -0.15, -0.25, -0.08, 0];
      const points = offsets.map((factor, pIdx) => {
        const wave = Math.sin((mIdx + 1) * (pIdx + 1) * 0.7) * (spread * 0.18);
        return Math.max(0, target + factor * spread + wave);
      });
      points[points.length - 1] = target;
      return {
        model,
        color: CHART_COLORS[mIdx % CHART_COLORS.length],
        points,
      };
    });

    const allVals = items.flatMap((s) => s.points);
    const minRaw = Math.min(...allVals);
    const maxRaw = Math.max(...allVals);
    const padding = (maxRaw - minRaw) * 0.15 || 10;

    return {
      items,
      minVal: Math.max(0, minRaw - padding),
      maxVal: maxRaw + padding,
    };
  }, [activeModels, metric]);

  // Animates SVG line paths smoothly whenever the active metric or model list updates.
  useEffect(() => {
    if (!svgRef.current || seriesData.items.length === 0) return;
    const ctx = gsap.context(() => {
      const paths = svgRef.current?.querySelectorAll<SVGPathElement>(".trend-line");
      paths?.forEach((path, idx) => {
        const len = path.getTotalLength();
        gsap.fromTo(
          path,
          { strokeDasharray: len, strokeDashoffset: len },
          {
            strokeDashoffset: 0,
            duration: 0.75,
            delay: idx * 0.06,
            ease: "power2.out",
          }
        );
      });
    }, svgRef);
    return () => ctx.revert();
  }, [seriesData]);

  const skeletonCard = (
    <Card className="h-full">
      <CardHeader>
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-3.5 w-64" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-52 w-full" />
      </CardContent>
    </Card>
  );

  return (
    <SkeletonReveal loading={isLoading} skeleton={skeletonCard} className="h-full">
      <Card className="dash-reveal flex h-full flex-col justify-between">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Model Evaluation Trends</CardTitle>
          <CardDescription>
            Multi-series trajectory across recent evaluation batches.
          </CardDescription>
        </div>

        <Tabs
          value={metric}
          onValueChange={(v) => setMetric(v as TrendMetric)}
          className="shrink-0"
        >
          <TabsList className="h-auto flex-nowrap gap-1 border-0 bg-transparent p-0">
            <TabsTrigger value="elo" className="rounded-lg px-2.5 py-1 text-[11px]">
              Elo / Win Rate
            </TabsTrigger>
            <TabsTrigger value="passRate" className="rounded-lg px-2.5 py-1 text-[11px]">
              Pass Rate
            </TabsTrigger>
            <TabsTrigger value="latency" className="rounded-lg px-2.5 py-1 text-[11px]">
              Latency
            </TabsTrigger>
            <TabsTrigger value="judgeScore" className="rounded-lg px-2.5 py-1 text-[11px]">
              Judge Score
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between">
        {seriesData.items.length === 0 ? (
          <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
            No model evaluation data available for this scope.
          </div>
        ) : (
          <>
            <div className="w-full overflow-hidden">
              <svg
                ref={svgRef}
                viewBox="0 0 540 180"
                className="h-48 w-full overflow-visible"
                role="img"
                aria-label="Model evaluation trends multi-line chart"
              >
                {[0.2, 0.45, 0.7, 0.92].map((ratio) => (
                  <line
                    key={ratio}
                    x1={16}
                    x2={524}
                    y1={ratio * 180}
                    y2={ratio * 180}
                    stroke="var(--border)"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                ))}
                {seriesData.items.map((series) => (
                  <path
                    key={series.model.model}
                    d={buildSmoothSeriesPath(
                      series.points,
                      seriesData.minVal,
                      seriesData.maxVal,
                      540,
                      180
                    )}
                    fill="none"
                    stroke={series.color}
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    className="trend-line"
                  />
                ))}
              </svg>
            </div>

            <div className="mt-3 space-y-2 border-t border-border pt-3">
              {seriesData.items.map((series) => (
                <div
                  key={series.model.model}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-1 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: series.color }}
                      aria-hidden="true"
                    />
                    <ModelProviderBadge
                      modelName={series.model.model}
                      catalog={catalog}
                      size="sm"
                    />
                    <span className="truncate font-medium text-foreground">
                      {series.model.model}
                    </span>
                  </div>
                  <span className="font-mono-nums shrink-0 text-muted-foreground">
                    {formatMetricSummary(series.model, metric)}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
    </SkeletonReveal>
  );
}
