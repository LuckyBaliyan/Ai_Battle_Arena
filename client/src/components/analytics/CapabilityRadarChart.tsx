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
import { formatMs, formatNumber, formatPercent } from "@/lib/utils";
import type { LlmCatalogItem, ModelMatrixItem } from "@/types/analytics.types";

interface CapabilityRadarChartProps {
  models: ModelMatrixItem[] | undefined;
  catalog?: LlmCatalogItem[];
  isLoading: boolean;
}

const RADAR_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const AXES = [
  "Win Rate",
  "Pass Rate",
  "Edge Cases",
  "Judge Score",
  "Speed",
] as const;

// Computes polar SVG coordinates for a normalized 0..100 value on a given radar axis.
function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  axisIndex: number,
  totalAxes: number,
  value: number
) {
  const angle = (Math.PI * 2 * axisIndex) / totalAxes - Math.PI / 2;
  const r = (Math.max(0, Math.min(100, value)) / 100) * radius;
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle),
  };
}

// Renders the 5-axis Capability Footprint radar chart for the top 4 models with hover inspection.
export function CapabilityRadarChart({
  models,
  catalog,
  isLoading,
}: CapabilityRadarChartProps) {
  const [hoveredModel, setHoveredModel] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const topModels = useMemo(() => {
    if (!models || models.length === 0) return [];
    return [...models]
      .sort(
        (a, b) =>
          (b.codingElo ?? b.winRate) - (a.codingElo ?? a.winRate)
      )
      .slice(0, 4);
  }, [models]);

  const radarItems = useMemo(() => {
    if (topModels.length === 0) return [];
    const times = topModels
      .map((m) => m.avgGenerationTimeMs)
      .filter((t) => typeof t === "number" && t > 0);
    const minTime = times.length ? Math.min(...times) : 500;
    const maxTime = times.length ? Math.max(...times) : 3000;

    return topModels.map((model, idx) => {
      const speedScore =
        maxTime === minTime
          ? 80
          : Math.max(
              15,
              Math.min(
                100,
                100 - ((model.avgGenerationTimeMs - minTime) / (maxTime - minTime)) * 80
              )
            );
      const scores = [
        model.winRate ?? 0,
        (model.avgPassRate ?? 0) * 100,
        (model.avgEdgeCasePassRate ?? 0) * 100,
        (model.avgCodingJudgeScore ?? model.avgScore ?? 0) * 10,
        speedScore,
      ];
      return {
        model,
        color: RADAR_COLORS[idx % RADAR_COLORS.length],
        scores,
      };
    });
  }, [topModels]);

  // Runs a GSAP scale reveal on the radar polygons when data updates.
  useEffect(() => {
    if (!svgRef.current || radarItems.length === 0) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".radar-poly",
        { scale: 0.4, opacity: 0, transformOrigin: "130px 115px" },
        {
          scale: 1,
          opacity: 1,
          duration: 0.65,
          stagger: 0.08,
          ease: "power2.out",
        }
      );
    }, svgRef);
    return () => ctx.revert();
  }, [radarItems]);

  const activeItem =
    radarItems.find((item) => item.model.model === hoveredModel) ?? null;

  const cx = 130;
  const cy = 115;
  const radius = 78;

  const skeletonCard = (
    <Card className="h-full">
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3.5 w-56" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-52 w-full" />
      </CardContent>
    </Card>
  );

  return (
    <SkeletonReveal loading={isLoading} skeleton={skeletonCard} className="h-full">
      <Card className="dash-reveal flex h-full flex-col justify-between">
        <CardHeader>
          <CardTitle>Capability Footprint</CardTitle>
          <CardDescription>
          Normalized multi-metric profile across top models.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between">
        {radarItems.length === 0 ? (
          <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
            No model capability data available.
          </div>
        ) : (
          <>
            <div
              className="font-mono-nums h-5 truncate whitespace-nowrap text-[11px] leading-5 text-muted-foreground"
              title={
                activeItem
                  ? `${activeItem.model.model}: Win ${formatPercent(
                      activeItem.model.winRate,
                      false,
                      1
                    )} · Pass ${formatPercent(
                      activeItem.model.avgPassRate,
                      true,
                      1
                    )} · Edge ${formatPercent(
                      activeItem.model.avgEdgeCasePassRate,
                      true,
                      1
                    )} · ${formatMs(activeItem.model.avgGenerationTimeMs)}`
                  : undefined
              }
            >
              {activeItem
                ? `${activeItem.model.model}: Win ${formatPercent(
                    activeItem.model.winRate,
                    false,
                    1
                  )} · Pass ${formatPercent(
                    activeItem.model.avgPassRate,
                    true,
                    1
                  )} · Edge ${formatPercent(
                    activeItem.model.avgEdgeCasePassRate,
                    true,
                    1
                  )} · ${formatMs(activeItem.model.avgGenerationTimeMs)}`
                : "Hover a model to inspect raw metrics"}
            </div>

            <div className="flex items-center justify-center py-1">
              <svg
                ref={svgRef}
                viewBox="0 0 260 230"
                className="h-52 w-full max-w-[270px]"
                role="img"
                aria-label="5-axis capability footprint radar chart"
              >
                {[25, 50, 75, 100].map((level) => {
                  const pts = AXES.map((_, idx) => {
                    const p = polarToCartesian(
                      cx,
                      cy,
                      radius,
                      idx,
                      AXES.length,
                      level
                    );
                    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                  }).join(" ");
                  return (
                    <polygon
                      key={level}
                      points={pts}
                      fill="none"
                      stroke="var(--border)"
                      strokeWidth="1"
                    />
                  );
                })}

                {AXES.map((label, idx) => {
                  const edge = polarToCartesian(
                    cx,
                    cy,
                    radius,
                    idx,
                    AXES.length,
                    100
                  );
                  const labelPos = polarToCartesian(
                    cx,
                    cy,
                    radius + 19,
                    idx,
                    AXES.length,
                    100
                  );
                  return (
                    <g key={label}>
                      <line
                        x1={cx}
                        y1={cy}
                        x2={edge.x}
                        y2={edge.y}
                        stroke="var(--border)"
                        strokeWidth="1"
                      />
                      <text
                        x={labelPos.x}
                        y={labelPos.y}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        className="fill-muted-foreground text-[9px] font-medium"
                      >
                        {label}
                      </text>
                    </g>
                  );
                })}

                {radarItems.map((item) => {
                  const isHighlighted =
                    !hoveredModel || hoveredModel === item.model.model;
                  const pts = item.scores
                    .map((score, idx) => {
                      const p = polarToCartesian(
                        cx,
                        cy,
                        radius,
                        idx,
                        AXES.length,
                        score
                      );
                      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                    })
                    .join(" ");
                  return (
                    <polygon
                      key={item.model.model}
                      points={pts}
                      fill={item.color}
                      fillOpacity={isHighlighted ? 0.16 : 0.04}
                      stroke={item.color}
                      strokeOpacity={isHighlighted ? 0.95 : 0.25}
                      strokeWidth={hoveredModel === item.model.model ? 2.5 : 1.75}
                      className="radar-poly cursor-pointer transition-opacity"
                      onMouseEnter={() => setHoveredModel(item.model.model)}
                      onMouseLeave={() => setHoveredModel(null)}
                    />
                  );
                })}
              </svg>
            </div>

            <div className="mt-2 space-y-1.5 border-t border-border pt-3">
              {radarItems.map((item) => (
                <button
                  key={item.model.model}
                  type="button"
                  onMouseEnter={() => setHoveredModel(item.model.model)}
                  onFocus={() => setHoveredModel(item.model.model)}
                  onMouseLeave={() => setHoveredModel(null)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-md px-1 py-0.5 text-xs transition-colors hover:bg-muted/60"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-1 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                      aria-hidden="true"
                    />
                    <ModelProviderBadge
                      modelName={item.model.model}
                      catalog={catalog}
                      size="sm"
                    />
                    <span className="truncate font-medium text-foreground">
                      {item.model.model}
                    </span>
                  </div>
                  <span className="font-mono-nums shrink-0 text-muted-foreground">
                    {item.model.codingElo !== null
                      ? `${formatNumber(item.model.codingElo)} Elo`
                      : formatPercent(item.model.winRate, false, 1)}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
    </SkeletonReveal>
  );
}
