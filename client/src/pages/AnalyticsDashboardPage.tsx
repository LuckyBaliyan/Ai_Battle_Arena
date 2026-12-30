import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import gsap from "gsap";
import { AlertCircle, Globe, Lock, RefreshCw, User } from "lucide-react";
import {
  mergeCodingEloLeaderboard,
  mergeModelMatrix,
  resolveModelName,
} from "@/lib/modelResolver";
import { ActivityHeatmapCard } from "@/components/analytics/ActivityHeatmapCard";
import { CapabilityRadarChart } from "@/components/analytics/CapabilityRadarChart";
import { DashboardHeader } from "@/components/analytics/DashboardHeader";
import { EvaluationMixDonut } from "@/components/analytics/EvaluationMixDonut";
import { GlobalModeBreakdownCard } from "@/components/analytics/GlobalModeBreakdownCard";
import { KpiStrip } from "@/components/analytics/KpiStrip";
import { ModelTrendsChart } from "@/components/analytics/ModelTrendsChart";
import { PassEdgeBarChart } from "@/components/analytics/PassEdgeBarChart";
import { TopModelsAndBattles } from "@/components/analytics/TopModelsAndBattles";
import { VerbosityStabilityCard } from "@/components/analytics/VerbosityStabilityCard";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  useGetLlmsQuery,
  useGetRecentRunsQuery,
  useGetRunsAnalyticsQuery,
} from "@/store/apiSlice";
import { useAppSelector } from "@/store/store";

// Renders the Analytics Dashboard with User/Global scope, Benchmark toggle, Lenis smooth scroll, and GSAP reveals.
export function AnalyticsDashboardPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const pageRef = useRef<HTMLDivElement>(null);

  const user = useAppSelector((state) => state.auth.user);
  const authChecked = useAppSelector((state) => state.auth.authChecked);

  const requestedScope = searchParams.get("scope");
  const initialScope: "user" | "global" =
    requestedScope === "global"
      ? "global"
      : requestedScope === "user" && user
        ? "user"
        : user
          ? "user"
          : "global";

  const [scope, setScope] = useState<"user" | "global">(initialScope);
  const [benchmarkOnly, setBenchmarkOnly] = useState(true);
  const [authPrompt, setAuthPrompt] = useState(false);

  // Syncs default scope to "user" once authentication resolves if no explicit global param was requested.
  useEffect(() => {
    if (!authChecked) return;
    if (requestedScope === "global") {
      setScope("global");
      return;
    }
    if (user) {
      setScope("user");
      setAuthPrompt(false);
    } else {
      setScope("global");
    }
  }, [authChecked, user, requestedScope]);

  const shouldSkipUserQuery = scope === "user" && !user;

  const {
    currentData: analyticsCurrentRes,
    isLoading: isAnalyticsLoading,
    isFetching: isAnalyticsFetching,
    isError: isAnalyticsError,
    refetch: refetchAnalytics,
  } = useGetRunsAnalyticsQuery(
    {
      scope,
      includeNonBenchmark: !benchmarkOnly,
    },
    { skip: shouldSkipUserQuery }
  );

  const {
    currentData: runsCurrentRes,
    isLoading: isRunsLoading,
    isFetching: isRunsFetching,
    refetch: refetchRuns,
  } = useGetRecentRunsQuery(
    {
      scope,
      limit: 5,
      benchmarkOnly,
    },
    { skip: shouldSkipUserQuery }
  );

  const { currentData: globalRunsRes } = useGetRecentRunsQuery(
    {
      scope: "global",
      limit: 200,
      benchmarkOnly,
    },
    { skip: scope !== "global" }
  );

  // Show skeletons on initial load or when switching to an uncached scope/benchmark filter.
  const isAnalyticsPending =
    isAnalyticsLoading || (isAnalyticsFetching && analyticsCurrentRes === undefined);
  const isRunsPending =
    isRunsLoading || (isRunsFetching && runsCurrentRes === undefined);

  const { data: llmsRes } = useGetLlmsQuery();
  const catalog = llmsRes?.models;

  const analytics = useMemo(() => {
    const raw = analyticsCurrentRes?.data;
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
  }, [analyticsCurrentRes?.data, catalog]);

  const recentRuns = useMemo(() => {
    const rawRuns = runsCurrentRes?.data;
    if (!rawRuns) return undefined;
    return rawRuns.map((run) => ({
      ...run,
      model_1: resolveModelName(run.model_1, catalog),
      model_2: resolveModelName(run.model_2, catalog),
    }));
  }, [runsCurrentRes?.data, catalog]);

  // Runs a subtle GSAP staggered entrance reveal for dashboard cards when data loads.
  useEffect(() => {
    if (isAnalyticsLoading || !analytics) return;
    const ctx = gsap.context(() => {
      gsap.from(".dash-reveal", {
        y: 12,
        opacity: 0,
        duration: 0.45,
        stagger: 0.04,
        ease: "power2.out",
        clearProps: "transform",
      });
    }, pageRef);
    return () => ctx.revert();
  }, [isAnalyticsLoading, scope, benchmarkOnly]);

  // Handles switching between User and Global scope, prompting unauthenticated users to sign in for User scope.
  function handleScopeChange(nextScope: "user" | "global") {
    if (nextScope === "user" && !user) {
      setAuthPrompt(true);
      return;
    }
    setAuthPrompt(false);
    setScope(nextScope);
    setSearchParams({ scope: nextScope });
  }

  return (
    <div ref={pageRef} className="min-h-screen bg-background text-foreground">
      <DashboardHeader />

      <main className="mx-auto w-full max-w-[1480px] space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Title & Controls Row */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Analytics Dashboard
            </h1>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              {scope === "user"
                ? "Personal coding performance across sandbox test execution and LLM code review."
                : "Global arena performance aggregated across all evaluated coding battles."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
              <Switch
                checked={benchmarkOnly}
                onCheckedChange={setBenchmarkOnly}
                aria-label="Benchmark runs only"
              />
              <span>Benchmark runs only</span>
            </label>

            <div
              role="group"
              aria-label="Analytics scope"
              className="inline-flex rounded-[var(--radius-pill)] border border-border bg-card p-[3px]"
            >
              <button
                type="button"
                onClick={() => handleScopeChange("user")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1 text-xs font-semibold transition-colors ${
                  scope === "user"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <User className="h-3.5 w-3.5" />
                <span>User</span>
              </button>
              <button
                type="button"
                onClick={() => handleScopeChange("global")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1 text-xs font-semibold transition-colors ${
                  scope === "global"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Global</span>
              </button>
            </div>
          </div>
        </div>

        {/* Unauthenticated User Scope Prompt */}
        {authPrompt && (
          <div
            role="status"
            className="flex flex-col justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/8 px-4 py-3 text-xs sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2.5 text-foreground">
              <Lock className="h-4 w-4 shrink-0 text-primary" />
              <span>
                Personal analytics, streaks, and your 52-week coding heatmap
                require signing in.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => navigate("/auth")}
              >
                Sign In
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setAuthPrompt(false)}
              >
                Dismiss
              </Button>
            </div>
          </div>
        )}

        {/* API Error Banner */}
        {isAnalyticsError && (
          <div
            role="alert"
            className="flex flex-col justify-between gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2 text-foreground">
              <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
              <span>
                Unable to load analytics data. Verify the backend server is
                running on port 3000.
              </span>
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
                className={`h-3.5 w-3.5 ${
                  isAnalyticsFetching ? "animate-spin" : ""
                }`}
              />
              <span>Retry</span>
            </Button>
          </div>
        )}

        {/* 1. KPI Summary Strip */}
        <KpiStrip
          data={analytics}
          isLoading={isAnalyticsPending}
          scope={scope}
        />

        {/* 2. User Activity Heatmap / Global Mode & Outcome Breakdown */}
        {scope === "global" ? (
          <GlobalModeBreakdownCard
            analytics={analytics}
            runs={globalRunsRes?.data}
            isLoading={isAnalyticsPending}
          />
        ) : (
          <ActivityHeatmapCard
            data={analytics}
            isLoading={isAnalyticsPending}
            scope={scope}
          />
        )}

        {/* 3. 2-Column Chart Row */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ModelTrendsChart
              models={analytics?.modelMatrix}
              catalog={catalog}
              isLoading={isAnalyticsPending}
            />
          </div>
          <div className="lg:col-span-5">
            <CapabilityRadarChart
              models={analytics?.modelMatrix}
              catalog={catalog}
              isLoading={isAnalyticsPending}
            />
          </div>
        </div>

        {/* 4. 3-Column Graphic Row */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <PassEdgeBarChart
            models={analytics?.modelMatrix}
            codingStats={analytics?.codingStats}
            isLoading={isAnalyticsPending}
          />
          <VerbosityStabilityCard
            verbosityStats={analytics?.verbosityStats}
            positionBias={analytics?.positionBias}
            scenarioStability={analytics?.scenarioStability}
            suspiciousPassRuns={analytics?.codingStats?.suspiciousPassRuns ?? 0}
            leakDetectedRuns={analytics?.codingStats?.leakDetectedRuns ?? 0}
            isLoading={isAnalyticsPending}
          />
          <EvaluationMixDonut
            totalRunsAnalyzed={analytics?.totalRunsAnalyzed ?? 0}
            codingRunsCount={analytics?.codingStats?.codingRunsCount ?? 0}
            standardRunsCount={
              analytics?.verbosityStats?.standardRunsCount ?? 0
            }
            avgSandboxRuntimeMs={
              analytics?.codingStats?.avgSandboxRuntimeMs ?? null
            }
            isLoading={isAnalyticsPending}
          />
        </div>

        {/* 5. Top 3 Models & Recent Battles */}
        <TopModelsAndBattles
          models={analytics?.modelMatrix}
          runs={recentRuns}
          catalog={catalog}
          isAnalyticsLoading={isAnalyticsPending}
          isRunsLoading={isRunsPending}
        />
      </main>
    </div>
  );
}
