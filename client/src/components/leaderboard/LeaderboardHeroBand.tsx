import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import type { LeaderboardMode, LeaderboardRow } from "@/lib/leaderboardAdapter";
import { formatNumber } from "@/lib/utils";
import type { LlmCatalogItem } from "@/types/analytics.types";

interface LeaderboardHeroBandProps {
  modeCounts: {
    total: number;
    coding: number;
    standard: number;
    reasoning: number;
  };
  mode: LeaderboardMode;
  topRows: LeaderboardRow[];
  catalog?: LlmCatalogItem[];
  onSelectModel: (row: LeaderboardRow) => void;
  isLoading: boolean;
}

const MODE_DISPLAY: Record<LeaderboardMode, string> = {
  all: "Overall Arena",
  coding: "Coding Index",
  standard: "Standard Index",
  reasoning: "Reasoning Index",
};

// Renders the editorial top hero band with live verified run counts and a gentle looping model standings stack.
export function LeaderboardHeroBand({
  modeCounts,
  mode,
  topRows,
  catalog,
  onSelectModel,
  isLoading,
}: LeaderboardHeroBandProps) {
  const featuredRows = topRows.slice(0, 3);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Gently cycles the highlighted row (1 -> 2 -> 3) while respecting hover/focus pause and reduced motion.
  useEffect(() => {
    if (featuredRows.length <= 1 || isPaused) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % featuredRows.length);
    }, 2800);

    return () => window.clearInterval(timer);
  }, [featuredRows.length, isPaused]);

  // Keeps activeIndex within bounds when filtered rows change.
  useEffect(() => {
    if (activeIndex >= featuredRows.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, featuredRows.length]);

  return (
    <section className="grid grid-cols-1 gap-6 border-b border-border/80 pb-6 lg:grid-cols-12 lg:items-center lg:gap-10">
      {/* Left Hero Copy & Live Verified Runs Counter */}
      <div className="space-y-3 lg:col-span-6">
        <h1
          className="font-heading editorial-reveal text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-[40px] lg:leading-[1.12]"
          style={{ animationDelay: "0ms" }}
        >
          Measuring AI in{" "}
          <span className="italic font-semibold text-primary">
            coding &amp; reasoning
          </span>
        </h1>

        <p
          className="editorial-reveal max-w-xl text-sm leading-relaxed text-muted-foreground"
          style={{ animationDelay: "70ms" }}
        >
          Evaluate models across sandboxed test execution, structured
          reasoning, and comparative LLM judge verification.
        </p>

        <div
          className="editorial-reveal flex flex-wrap items-center gap-3 pt-1"
          style={{ animationDelay: "140ms" }}
        >
          <div className="inline-flex items-center gap-2 text-base font-semibold tabular-nums text-foreground">
            <span
              className="h-2 w-2 rounded-full bg-emerald-500"
              aria-hidden="true"
            />
            <span>{formatNumber(modeCounts.total)}</span>
            <span className="text-xs font-normal text-muted-foreground">
              Verified Runs
            </span>
          </div>

          <span className="text-xs tabular-nums text-muted-foreground">
            · {formatNumber(modeCounts.coding)} coding ·{" "}
            {formatNumber(modeCounts.standard)} standard ·{" "}
            {formatNumber(modeCounts.reasoning)} reasoning
          </span>
        </div>
      </div>

      {/* Right New Release / Active Standings Stack */}
      <div
        className="lg:col-span-6"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
      >
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            TOP ACTIVE STANDINGS
          </span>
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {featuredRows.map((row, idx) => (
              <span
                key={row.model}
                className={`h-1.5 w-1.5 rounded-sm transition-colors duration-300 ${
                  idx === activeIndex ? "bg-foreground" : "bg-border"
                }`}
              />
            ))}
          </div>
        </div>

        <SkeletonReveal
          loading={isLoading}
          skeleton={
            <div className="divide-y divide-border border-t border-border">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="py-3">
                  <Skeleton className="h-9 w-full" />
                </div>
              ))}
            </div>
          }
        >
          {featuredRows.length === 0 ? (
            <div className="flex h-[156px] items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
              No ranked models in {MODE_DISPLAY[mode]} yet.
            </div>
          ) : (
            <div className="divide-y divide-border border-t border-b border-border">
            {featuredRows.map((row, idx) => {
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={row.model}
                  type="button"
                  onClick={() => onSelectModel(row)}
                  style={{ animationDelay: `${80 + idx * 70}ms` }}
                  className={`editorial-reveal group flex w-full cursor-pointer items-center justify-between gap-3 px-2 py-3 text-left transition-colors ${
                    isHighlighted
                      ? "bg-muted/60"
                      : "hover:bg-muted/40"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <ModelProviderBadge
                      modelName={row.model}
                      catalog={catalog}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                        {row.model}
                      </p>
                      <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                        is{" "}
                        <span className="font-semibold text-emerald-500">
                          #{idx + 1}
                        </span>{" "}
                        in{" "}
                        <span className="underline decoration-border underline-offset-2">
                          {MODE_DISPLAY[mode]}
                        </span>{" "}
                        · {row.providerLabel}
                        {row.elo !== null ? ` · ${formatNumber(row.elo)} Elo` : ""}
                      </p>
                    </div>
                  </div>

                  <ChevronRight
                    className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                      isHighlighted
                        ? "translate-x-0.5 text-foreground"
                        : "text-muted-foreground group-hover:translate-x-0.5 group-hover:text-foreground"
                    }`}
                  />
                </button>
              );
            })}
            </div>
          )}
        </SkeletonReveal>
      </div>
    </section>
  );
}
