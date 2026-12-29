import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatNumber, formatPercent, formatRelativeTime } from "@/lib/utils";
import type {
  BattleRunItem,
  LlmCatalogItem,
  ModelMatrixItem,
} from "@/types/analytics.types";

interface TopModelsAndBattlesProps {
  models: ModelMatrixItem[] | undefined;
  runs: BattleRunItem[] | undefined;
  catalog?: LlmCatalogItem[];
  isAnalyticsLoading: boolean;
  isRunsLoading: boolean;
}

// Extracts a concise problem or scenario label from a battle run document.
function getRunTitle(run: BattleRunItem): string {
  const scenarioId = run.runMetadata?.scenarioId ?? "";
  return (
    run.problem?.title ||
    run.codingEvaluation?.problemTitle ||
    run.runMetadata?.problemTitle ||
    run.runMetadata?.title ||
    (run.prompt ? run.prompt.replace(/\s+/g, " ").trim().slice(0, 36) : null) ||
    (run.input ? run.input.replace(/\s+/g, " ").trim().slice(0, 36) : null) ||
    (scenarioId && !scenarioId.startsWith("custom_") ? scenarioId : "Battle Run")
  );
}

// Resolves the winning solution key (e.g. solution_1 or solution_2) from the API run payload.
function getRunWinner(run: BattleRunItem): string {
  return (
    run.codingEval?.winner ||
    run.reasoningEval?.judge?.winner ||
    run.standardEval?.winner ||
    run.winner ||
    run.codingEvaluation?.winner ||
    run.judge?.winner ||
    "—"
  );
}

// Renders the Top 3 Models ranking cards alongside the Recent Battles table.
export function TopModelsAndBattles({
  models,
  runs,
  catalog,
  isAnalyticsLoading,
  isRunsLoading,
}: TopModelsAndBattlesProps) {
  const top3 = [...(models ?? [])]
    .sort(
      (a, b) => (b.codingElo ?? b.winRate) - (a.codingElo ?? a.winRate)
    )
    .slice(0, 3);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Top 3 Models */}
      <Card className="dash-reveal lg:col-span-5">
        <CardHeader>
          <CardTitle>Top 3 Models</CardTitle>
          <CardDescription>
            Ranked by Coding Elo in active scope.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SkeletonReveal
            loading={isAnalyticsLoading}
            skeleton={
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-16 w-full" />
                ))}
              </div>
            }
          >
            {top3.length === 0 ? (
              <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
                No ranked models in this scope yet.
              </div>
            ) : (
              <div className="space-y-3">
                {top3.map((item, idx) => (
                  <div
                    key={item.model}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-3.5 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="font-mono-nums flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-xs font-semibold text-foreground">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <ModelProviderBadge
                            modelName={item.model}
                            catalog={catalog}
                            size="md"
                          />
                          <p className="truncate text-xs font-semibold text-foreground">
                            {item.model}
                          </p>
                        </div>
                        <p className="font-mono-nums mt-0.5 text-[11px] text-muted-foreground">
                          Win {formatPercent(item.winRate, false, 1)} · Pass{" "}
                          {formatPercent(item.avgPassRate, true, 1)}
                        </p>
                      </div>
                    </div>

                    <div className="font-mono-nums shrink-0 text-right">
                      <p className="text-sm font-bold text-foreground">
                        {item.codingElo !== null
                          ? formatNumber(item.codingElo)
                          : "—"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Judge{" "}
                        {item.avgCodingJudgeScore !== null
                          ? item.avgCodingJudgeScore.toFixed(1)
                          : "—"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SkeletonReveal>
        </CardContent>
      </Card>

      {/* Recent Battles */}
      <Card className="dash-reveal lg:col-span-7">
        <CardHeader>
          <CardTitle>Recent Battles</CardTitle>
          <CardDescription>
            Latest 5 evaluated runs in active scope.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SkeletonReveal
            loading={isRunsLoading}
            skeleton={
              <div className="space-y-2.5">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-10 w-full" />
                ))}
              </div>
            }
          >
            {!runs || runs.length === 0 ? (
              <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
                No recent battles found for this filter.
              </div>
            ) : (
              <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Problem</TableHead>
                  <TableHead>Matchup</TableHead>
                  <TableHead>Winner</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Mode</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.slice(0, 5).map((run) => (
                  <TableRow key={run._id}>
                    <TableCell className="max-w-[160px]">
                      <div className="truncate font-medium text-foreground">
                        {getRunTitle(run)}
                      </div>
                      <div className="font-mono-nums text-[10px] text-muted-foreground">
                        {formatRelativeTime(run.createdAt)}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono-nums max-w-[200px] text-[11px] text-muted-foreground">
                      <div className="flex items-center gap-1.5 truncate">
                        <ModelProviderBadge
                          modelName={run.model_1}
                          catalog={catalog}
                          size="sm"
                        />
                        <span className="truncate">{run.model_1}</span>
                        <span className="text-muted-foreground/70">vs</span>
                        <ModelProviderBadge
                          modelName={run.model_2}
                          catalog={catalog}
                          size="sm"
                        />
                        <span className="truncate">{run.model_2}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono-nums max-w-[120px] truncate text-[11px] font-semibold text-foreground">
                      {getRunWinner(run)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          run.status === "failed" ? "destructive" : "secondary"
                        }
                        className="font-mono-nums text-[10px]"
                      >
                        {run.status || "completed"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant="default" className="text-[10px]">
                        {run.mode || "coding"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            )}
          </SkeletonReveal>
        </CardContent>
      </Card>
    </div>
  );
}
