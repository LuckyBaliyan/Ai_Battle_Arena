import { useMemo, useState } from "react";
import {
  AlertCircle,
  Globe,
  Info,
  RefreshCw,
  RotateCcw,
  Search,
  User,
} from "lucide-react";
import { DashboardHeader } from "@/components/analytics/DashboardHeader";
import {
  EloConfidenceChart,
  type EntityView,
} from "@/components/leaderboard/EloConfidenceChart";
import { LeaderboardHeroBand } from "@/components/leaderboard/LeaderboardHeroBand";
import { ModelInspectorDrawer } from "@/components/leaderboard/ModelInspectorDrawer";
import { RankingsSection } from "@/components/leaderboard/RankingsSection";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton, SkeletonReveal } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  buildLeaderboardSnapshot,
  type LeaderboardMode,
  type LeaderboardRow,
} from "@/lib/leaderboardAdapter";
import {
  mergeCodingEloLeaderboard,
  mergeModelMatrix,
} from "@/lib/modelResolver";
import { formatDeltaPts, formatNumber } from "@/lib/utils";
import {
  useGetLlmsQuery,
  useGetRecentRunsQuery,
  useGetRunsAnalyticsQuery,
} from "@/store/apiSlice";

const MODE_TABS: Array<{ key: LeaderboardMode; label: string }> = [
  { key: "all", label: "All Modes" },
  { key: "coding", label: "Coding" },
  { key: "standard", label: "Standard" },
  { key: "reasoning", label: "Reasoning" },
];

// Formats milliseconds into seconds string with tabular precision.
function formatSec(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return "—";
  return `${(ms / 1000).toFixed(2)} s`;
}

// Renders the full Leaderboard page with widened layout, editorial hero band, and zero-jitter table.
export function LeaderboardPage() {
  const [scope, setScope] = useState<"global" | "user">("global");
  const [mode, setMode] = useState<LeaderboardMode>("all");
  const [entityView, setEntityView] = useState<EntityView>("models");
  const [benchmarkOnly, setBenchmarkOnly] = useState(true);
  const [minMatches, setMinMatches] = useState<number>(0);
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [inspectedRow, setInspectedRow] = useState<LeaderboardRow | null>(null);

  const { data: llmsRes } = useGetLlmsQuery();
  const catalog = llmsRes?.models;

  const {
    data: analyticsRes,
    isLoading: isAnalyticsLoading,
    isFetching: isAnalyticsFetching,
    isError: isAnalyticsError,
    refetch: refetchAnalytics,
  } = useGetRunsAnalyticsQuery({
    scope,
    includeNonBenchmark: !benchmarkOnly,
  });

  const { data: runsRes, refetch: refetchRuns } = useGetRecentRunsQuery({
    scope,
    limit: 200,
    benchmarkOnly,
  });

  const normalizedAnalytics = useMemo(() => {
    const raw = analyticsRes?.data;
    if (!raw) return undefined;
    return {
      ...raw,
      modelMatrix: mergeModelMatrix(raw.modelMatrix, catalog),
      codingElo: {
        ...raw.codingElo,
        leaderboard: mergeCodingEloLeaderboard(
          raw.codingElo?.leaderboard,
          catalog
        ),
      },
    };
  }, [analyticsRes?.data, catalog]);

  const snapshot = useMemo(
    () =>
      buildLeaderboardSnapshot({
        analytics: normalizedAnalytics,
        runs: runsRes?.data,
        catalog,
        mode,
      }),
    [normalizedAnalytics, runsRes?.data, catalog, mode]
  );

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return snapshot.rows.filter((row) => {
      if (minMatches > 0 && row.matches < minMatches) return false;
      if (providerFilter !== "all" && row.providerLabel !== providerFilter) {
        return false;
      }
      if (query && !row.model.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [snapshot.rows, minMatches, providerFilter, searchQuery]);

  // Resets all leaderboard filters back to their default state.
  function handleResetFilters() {
    setMode("all");
    setEntityView("models");
    setBenchmarkOnly(true);
    setMinMatches(0);
    setProviderFilter("all");
    setSearchQuery("");
  }

  const { topElo, bestCodingPass, fastestVerified } = snapshot.highlights;
  const secondRankElo =
    snapshot.rows.length > 1 ? snapshot.rows[1]?.elo ?? null : null;
  const eloLeadPts =
    topElo?.elo !== null &&
      topElo?.elo !== undefined &&
      secondRankElo !== null
      ? topElo.elo - secondRankElo
      : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <DashboardHeader />

      <main className="mx-auto w-full max-w-[1480px] space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Editorial Hero Band + Live Verified Runs + Looping Standings Stack */}
        <LeaderboardHeroBand
          modeCounts={snapshot.modeCounts}
          mode={mode}
          topRows={snapshot.rows}
          catalog={catalog}
          onSelectModel={setInspectedRow}
          isLoading={isAnalyticsLoading}
        />

        {/* Scope & Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/60 p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Evaluation mode filter"
              className="inline-flex flex-wrap items-center gap-1"
            >
              {MODE_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={mode === tab.key}
                  onClick={() => setMode(tab.key)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${mode === tab.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <Badge variant="secondary" className="hidden text-[11px] xl:inline-flex">
              {scope === "global" ? "Global Scope" : "User Scope"}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
              <Switch
                checked={benchmarkOnly}
                onCheckedChange={setBenchmarkOnly}
                aria-label="Benchmark only"
              />
              <span>Benchmark only</span>
            </label>

            <Select
              ariaLabel="Minimum matches"
              value={String(minMatches)}
              onValueChange={(val) => setMinMatches(Number(val))}
              showCheckCircle={false}
              triggerClassName="h-8"
              options={[
                { value: "0", label: "Min matches: All" },
                { value: "3", label: "Min matches: 3+" },
                { value: "5", label: "Min matches: 5+" },
                { value: "10", label: "Min matches: 10+" },
              ]}
            />

            <Select
              ariaLabel="Filter by provider"
              value={providerFilter}
              onValueChange={setProviderFilter}
              showCheckCircle={false}
              triggerClassName="h-8"
              options={[
                { value: "all", label: "Provider: All" },
                ...snapshot.providers.map((prov) => ({
                  value: prov,
                  label: prov,
                })),
              ]}
            />

            <div className="relative w-44">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search model..."
                className="h-8 rounded-xl pl-8 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-popover px-3 text-xs font-medium text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.1)] transition-[transform,background-color] duration-150 hover:bg-muted active:scale-[0.97] dark:bg-muted dark:shadow-[0_1px_2px_rgb(0_0_0/0.35)] dark:hover:bg-muted/80"
            >
              <RotateCcw className="h-3 w-3 shrink-0" />
              <span>Reset</span>
            </button>

            <div
              role="group"
              aria-label="Leaderboard scope"
              className="inline-flex rounded-[var(--radius-pill)] border border-border bg-background p-[3px]"
            >
              <button
                type="button"
                onClick={() => setScope("global")}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-1 text-xs font-semibold transition-colors ${scope === "global"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                <Globe className="h-3 w-3" />
                <span>Global</span>
              </button>
              <button
                type="button"
                onClick={() => setScope("user")}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-1 text-xs font-semibold transition-colors ${scope === "user"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                <User className="h-3 w-3" />
                <span>User</span>
              </button>
            </div>
          </div>
        </div>

        {/* Error Banner */}
        {isAnalyticsError && (
          <div
            role="alert"
            className="flex flex-col justify-between gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2 text-foreground">
              <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
              <span>Unable to load leaderboard telemetry.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                refetchAnalytics();
                refetchRuns();
              }}
              disabled={isAnalyticsFetching}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isAnalyticsFetching ? "animate-spin" : ""
                  }`}
              />
              <span>Retry</span>
            </Button>
          </div>
        )}

        {/* Unified Showcase Card: Models | Labs + 3-Column Highlight Strip + Bar/Whisker Chart */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border/70 px-5 py-3">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              INDEX LEADERS
            </span>
            <div
              role="tablist"
              aria-label="Entity grouping"
              className="inline-flex rounded-[var(--radius-pill)] border border-border bg-background p-[3px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={entityView === "models"}
                onClick={() => setEntityView("models")}
                className={`cursor-pointer rounded-[var(--radius-pill)] px-3 py-1 text-xs font-medium transition-colors ${entityView === "models"
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                Models
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={entityView === "labs"}
                onClick={() => setEntityView("labs")}
                className={`cursor-pointer rounded-[var(--radius-pill)] px-3 py-1 text-xs font-medium transition-colors ${entityView === "labs"
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                Labs
              </button>
            </div>
          </div>

          <div className="grid min-h-[112px] grid-cols-1 divide-y divide-border border-b border-border/70 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            {/* TOP ELO / TOP JUDGE */}
            <div className="flex flex-col justify-between p-5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                <span>
                  {mode === "standard"
                    ? "TOP JUDGE SCORE"
                    : mode === "reasoning"
                      ? "TOP VERIFICATION"
                      : "TOP ELO"}
                </span>
                <Info className="h-3 w-3 opacity-60" />
              </div>
              <SkeletonReveal
                loading={isAnalyticsLoading}
                skeleton={<Skeleton className="mt-2 h-6 w-40" />}
              >
                {topElo && topElo.elo !== null ? (
                  <>
                    <div className="mt-2 flex items-center gap-2">
                      <ModelProviderBadge
                        modelName={topElo.model}
                        catalog={catalog}
                        size="md"
                      />
                      <span className="font-heading truncate text-xl font-bold text-foreground">
                        {topElo.model}
                      </span>
                    </div>
                    <p className="editorial-reveal mt-1 text-xs tabular-nums text-muted-foreground">
                      {formatNumber(topElo.elo)} Elo
                      {eloLeadPts !== null && eloLeadPts > 0
                        ? `. ${formatDeltaPts(eloLeadPts)} pts above rank 2.`
                        : "."}
                    </p>
                  </>
                ) : topElo && topElo.judgeScore !== null ? (
                  <>
                    <div className="mt-2 flex items-center gap-2">
                      <ModelProviderBadge
                        modelName={topElo.model}
                        catalog={catalog}
                        size="md"
                      />
                      <span className="font-heading truncate text-xl font-bold text-foreground">
                        {topElo.model}
                      </span>
                    </div>
                    <p className="editorial-reveal mt-1 text-xs tabular-nums text-muted-foreground">
                      {topElo.judgeScore.toFixed(1)} / 10 Judge ·{" "}
                      {topElo.winRate.toFixed(1)}% win rate
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {mode === "reasoning"
                      ? "0 runs · Pending export"
                      : "No ratings in this mode."}
                  </p>
                )}
              </SkeletonReveal>
            </div>

            {/* BEST CODING PASS */}
            <div className="flex flex-col justify-between p-5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                <span>BEST CODING PASS</span>
                <Info className="h-3 w-3 opacity-60" />
              </div>
              <SkeletonReveal
                loading={isAnalyticsLoading}
                skeleton={<Skeleton className="mt-2 h-6 w-40" />}
              >
                {bestCodingPass && bestCodingPass.passRate !== null ? (
                  <>
                    <div className="mt-2 flex items-center gap-2">
                      <ModelProviderBadge
                        modelName={bestCodingPass.model}
                        catalog={catalog}
                        size="md"
                      />
                      <span className="font-heading truncate text-xl font-bold text-foreground">
                        {bestCodingPass.model}
                      </span>
                    </div>
                    <p className="editorial-reveal mt-1 text-xs tabular-nums text-muted-foreground">
                      {bestCodingPass.passRate.toFixed(2)} pass rate · Edge{" "}
                      {bestCodingPass.edgeCasePassRate !== null
                        ? bestCodingPass.edgeCasePassRate.toFixed(2)
                        : "—"}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Not applicable in {mode} mode.
                  </p>
                )}
              </SkeletonReveal>
            </div>

            {/* FASTEST VERIFIED */}
            <div className="flex flex-col justify-between p-5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                <span>FASTEST VERIFIED</span>
                <Info className="h-3 w-3 opacity-60" />
              </div>
              <SkeletonReveal
                loading={isAnalyticsLoading}
                skeleton={<Skeleton className="mt-2 h-6 w-40" />}
              >
                {fastestVerified ? (
                  <>
                    <div className="mt-2 flex items-center gap-2">
                      <ModelProviderBadge
                        modelName={fastestVerified.model}
                        catalog={catalog}
                        size="md"
                      />
                      <span className="font-heading truncate text-xl font-bold text-foreground">
                        {fastestVerified.model}
                      </span>
                    </div>
                    <p className="editorial-reveal mt-1 text-xs tabular-nums text-muted-foreground">
                      {formatSec(fastestVerified.meanLatencyMs)} E2E · Gen{" "}
                      {formatSec(fastestVerified.genLatencyMs)}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    No verified latency samples yet.
                  </p>
                )}
              </SkeletonReveal>
            </div>
          </div>

          <EloConfidenceChart
            rows={filteredRows}
            mode={mode}
            entityView={entityView}
            catalog={catalog}
            selectedModel={inspectedRow?.model ?? null}
            onSelectModel={setInspectedRow}
            isLoading={isAnalyticsLoading}
          />
        </Card>

        {/* Rankings Table / Pareto Frontier */}
        <RankingsSection
          rows={filteredRows}
          catalog={catalog}
          selectedModel={inspectedRow?.model ?? null}
          onSelectModel={setInspectedRow}
          isLoading={isAnalyticsLoading}
        />
      </main>

      {/* Non-Shifting Model Inspector Drawer */}
      <ModelInspectorDrawer
        row={inspectedRow}
        catalog={catalog}
        onClose={() => setInspectedRow(null)}
      />
    </div>
  );
}
