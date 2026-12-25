import { resolveModelName } from "@/lib/modelResolver";
import type { LlmCatalogItem } from "@/types/analytics.types";
import type { ArenaMode, ArenaProblemSpec } from "@/types/arena.types";

interface MatchupSpecRailProps {
  mode: ArenaMode;
  judgeModel: string;
  isBenchmark: boolean;
  positionSwap: boolean;
  problem: ArenaProblemSpec;
  catalog: LlmCatalogItem[];
}

const MODE_LABELS: Record<ArenaMode, string> = {
  coding: "Coding",
  standard: "Standard",
  reasoning: "Reasoning",
};

// Renders the compact right-hand Matchup & Spec summary rail alongside the Arena composer.
export function MatchupSpecRail({
  mode,
  judgeModel,
  isBenchmark,
  positionSwap,
  problem,
  catalog,
}: MatchupSpecRailProps) {
  const judgeName = resolveModelName(judgeModel, catalog);
  const providedCount = problem.testCases.filter((t) => !t.isEdgeCase).length;
  const edgeCount = problem.testCases.filter((t) => t.isEdgeCase).length;

  return (
    <aside
      aria-label="Matchup and specification summary"
      className="rounded-2xl border border-border bg-card p-5"
    >
      <div className="mb-4 flex items-center justify-between border-b border-border/70 pb-3">
        <h2 className="font-heading text-sm font-bold text-foreground">
          Matchup &amp; Spec
        </h2>
        <span className="text-xs text-muted-foreground">
          {MODE_LABELS[mode]}
        </span>
      </div>

      <dl className="space-y-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">Judge</dt>
          <dd className="truncate font-mono font-medium text-foreground">
            {judgeName}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">Benchmark</dt>
          <dd
            className={`font-medium ${
              isBenchmark ? "text-chart-4" : "text-muted-foreground"
            }`}
          >
            {isBenchmark ? "Enabled" : "Custom"}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">Position-Swap</dt>
          <dd className="font-medium tabular-nums text-foreground">
            {positionSwap ? "On (2 legs)" : "Off"}
          </dd>
        </div>

        {mode === "coding" && (
          <>
            <div className="border-t border-border/70 pt-3 flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Entrypoint</dt>
              <dd className="font-mono font-medium text-foreground">
                {problem.entrypoint || "solve"}(s)
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Limits</dt>
              <dd className="font-mono tabular-nums text-foreground">
                {problem.timeLimitMs}ms · {problem.memoryLimitMb}MB
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Test suite</dt>
              <dd className="font-mono tabular-nums text-foreground">
                {providedCount} provided · {edgeCount} edge
              </dd>
            </div>
          </>
        )}
      </dl>
    </aside>
  );
}
