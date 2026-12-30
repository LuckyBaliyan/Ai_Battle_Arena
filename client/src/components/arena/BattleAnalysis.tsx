import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart2, FlaskConical } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { resolveModelName } from "@/lib/modelResolver";
import type { LlmCatalogItem } from "@/types/analytics.types";
import type { ArenaBattleSession } from "@/types/arena.types";

interface BattleAnalysisProps {
  session: ArenaBattleSession;
  activeLegIndex: 1 | 2;
  catalog: LlmCatalogItem[];
}

const MODEL_A_COLOR = "#2e67ff";
const MODEL_B_COLOR = "#00cdcc";

// Renders Recharts Battle Analysis (Test results, Performance, Sources, Position-Swap) + RunActions.
export function BattleAnalysis({
  session,
  activeLegIndex,
  catalog,
}: BattleAnalysisProps) {
  const navigate = useNavigate();
  const [perfTab, setPerfTab] = useState<"latency" | "length">("latency");
  const [selectedTestGroup, setSelectedTestGroup] = useState<string | null>(
    null
  );

  const leg =
    activeLegIndex === 2 && session.leg2 ? session.leg2 : session.leg1;
  const modelAName = resolveModelName(session.primaryModelId, catalog);
  const modelBName = resolveModelName(session.secondaryModelId, catalog);

  // Match models by ID across the active leg so colors remain consistent even when swapped.
  const modelASnap =
    leg.leftModel.modelId === session.primaryModelId
      ? leg.leftModel
      : leg.rightModel;
  const modelBSnap =
    leg.rightModel.modelId === session.secondaryModelId
      ? leg.rightModel
      : leg.leftModel;

  // Coding Test Results Bar Data
  const testBarData =
    session.mode === "coding"
      ? [
          {
            name: "A · Provided",
            Passed: Math.max(
              0,
              (modelASnap.passedCount ?? 0) - (modelASnap.edgePassedCount ?? 0)
            ),
            Failed: Math.max(
              0,
              (modelASnap.totalCount ?? 0) -
                (modelASnap.edgeTotalCount ?? 0) -
                Math.max(
                  0,
                  (modelASnap.passedCount ?? 0) -
                    (modelASnap.edgePassedCount ?? 0)
                )
            ),
          },
          {
            name: "A · Edge",
            Passed: modelASnap.edgePassedCount ?? 0,
            Failed: Math.max(
              0,
              (modelASnap.edgeTotalCount ?? 0) -
                (modelASnap.edgePassedCount ?? 0)
            ),
          },
          {
            name: "B · Provided",
            Passed: Math.max(
              0,
              (modelBSnap.passedCount ?? 0) - (modelBSnap.edgePassedCount ?? 0)
            ),
            Failed: Math.max(
              0,
              (modelBSnap.totalCount ?? 0) -
                (modelBSnap.edgeTotalCount ?? 0) -
                Math.max(
                  0,
                  (modelBSnap.passedCount ?? 0) -
                    (modelBSnap.edgePassedCount ?? 0)
                )
            ),
          },
          {
            name: "B · Edge",
            Passed: modelBSnap.edgePassedCount ?? 0,
            Failed: Math.max(
              0,
              (modelBSnap.edgeTotalCount ?? 0) -
                (modelBSnap.edgePassedCount ?? 0)
            ),
          },
        ]
      : [];

  // Performance Bar Data (Latency in seconds vs Character Length)
  const perfData = [
    {
      metric: perfTab === "latency" ? "Latency (s)" : "Chars",
      [modelAName]:
        perfTab === "latency"
          ? Number(((modelASnap.generationTimeMs ?? 0) / 1000).toFixed(2))
          : modelASnap.charLength,
      [modelBName]:
        perfTab === "latency"
          ? Number(((modelBSnap.generationTimeMs ?? 0) / 1000).toFixed(2))
          : modelBSnap.charLength,
    },
  ];

  const hasPerfMetrics =
    modelASnap.generationTimeMs !== null ||
    modelBSnap.generationTimeMs !== null ||
    modelASnap.charLength > 0 ||
    modelBSnap.charLength > 0;

  // Position-Swap Chart Data (Only rendered when BOTH Leg 1 & Leg 2 completed)
  const bothLegsFinished =
    session.leg1.status === "completed" &&
    session.leg2?.status === "completed";

  const swapLineData = bothLegsFinished && session.leg2
    ? [
        {
          leg: "Leg 1",
          [modelAName]:
            (session.leg1.leftModel.modelId === session.primaryModelId
              ? session.leg1.leftModel.judgeScore
              : session.leg1.rightModel.judgeScore) ?? 0,
          [modelBName]:
            (session.leg1.leftModel.modelId === session.secondaryModelId
              ? session.leg1.leftModel.judgeScore
              : session.leg1.rightModel.judgeScore) ?? 0,
        },
        {
          leg: "Leg 2",
          [modelAName]:
            (session.leg2.leftModel.modelId === session.primaryModelId
              ? session.leg2.leftModel.judgeScore
              : session.leg2.rightModel.judgeScore) ?? 0,
          [modelBName]:
            (session.leg2.leftModel.modelId === session.secondaryModelId
              ? session.leg2.leftModel.judgeScore
              : session.leg2.rightModel.judgeScore) ?? 0,
        },
      ]
    : [];

  // Standard Sources Chart Data (only when sourcesCount is provided)
  const hasSources =
    session.mode === "standard" &&
    (modelASnap.sourcesCount !== null || modelBSnap.sourcesCount !== null);
  const sourcesData = hasSources
    ? [
        {
          metric: "Sources cited",
          [modelAName]: modelASnap.sourcesCount ?? 0,
          [modelBName]: modelBSnap.sourcesCount ?? 0,
        },
      ]
    : [];

  const activeRunId = leg.runId ?? session.leg1.runId ?? "";

  return (
    <section className="space-y-5 border-t border-border/70 pt-6">
      <div className="flex items-baseline justify-between">
        <h3 className="font-heading text-xl font-bold tracking-tight text-foreground">
          Battle analysis
        </h3>
        {session.mode === "coding" && modelASnap.totalCount !== null && (
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {(modelASnap.totalCount ?? 0) - (modelASnap.edgeTotalCount ?? 0)}{" "}
            provided · {modelASnap.edgeTotalCount ?? 0} edge
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Coding Test Results Chart */}
        {session.mode === "coding" && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm">Test results</CardTitle>
              <span className="text-[11px] text-muted-foreground">
                {selectedTestGroup
                  ? `Selected: ${selectedTestGroup}`
                  : "Click a bar to inspect"}
              </span>
            </CardHeader>
            <CardContent>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={testBarData}
                    onClick={(state) => {
                      if (state?.activeLabel) {
                        setSelectedTestGroup(String(state.activeLabel));
                      }
                    }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      axisLine={{ stroke: "var(--border)" }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        borderRadius: "12px",
                        color: "var(--popover-foreground)",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar
                      dataKey="Passed"
                      stackId="a"
                      fill="#00eeba"
                      radius={[0, 0, 4, 4]}
                    />
                    <Bar
                      dataKey="Failed"
                      stackId="a"
                      fill="#ff6c35"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Performance Chart (Latency | Length) */}
        {hasPerfMetrics && (
          <Card className="min-w-0">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm">Performance</CardTitle>
            <div className="inline-flex rounded-[var(--radius-pill)] border border-border bg-background p-[3px] text-[11px]">
              <button
                type="button"
                onClick={() => setPerfTab("latency")}
                className={`cursor-pointer rounded-[var(--radius-pill)] px-2.5 py-0.5 font-medium transition-colors ${
                  perfTab === "latency"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Latency
              </button>
              <button
                type="button"
                onClick={() => setPerfTab("length")}
                className={`cursor-pointer rounded-[var(--radius-pill)] px-2.5 py-0.5 font-medium transition-colors ${
                  perfTab === "length"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Length
              </button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[220px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={perfData}
                  margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="metric"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      borderRadius: "12px",
                      color: "var(--popover-foreground)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar
                    dataKey={modelAName}
                    fill={MODEL_A_COLOR}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={54}
                  />
                  <Bar
                    dataKey={modelBName}
                    fill={MODEL_B_COLOR}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={54}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
          </Card>
        )}

        {/* Standard Sources Used (Only shown when real sourcesCount exists) */}
        {hasSources && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Sources used</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sourcesData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="metric"
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      axisLine={{ stroke: "var(--border)" }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        borderRadius: "12px",
                        color: "var(--popover-foreground)",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar
                      dataKey={modelAName}
                      fill={MODEL_A_COLOR}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={54}
                    />
                    <Bar
                      dataKey={modelBName}
                      fill={MODEL_B_COLOR}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={54}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Position-Swap Chart (Shown ONLY when both Leg 1 & Leg 2 finished) */}
      {session.positionSwapEnabled && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm">Position-Swap</CardTitle>
            <span className="text-[11px] text-muted-foreground">
              {bothLegsFinished
                ? session.swapSummary === "won_both"
                  ? "Won both legs"
                  : "Split decision"
                : "One leg failed — showing Leg 1 only"}
            </span>
          </CardHeader>
          <CardContent>
            {bothLegsFinished ? (
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={swapLineData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="leg"
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      axisLine={{ stroke: "var(--border)" }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 10]}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        borderRadius: "12px",
                        color: "var(--popover-foreground)",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Line
                      type="monotone"
                      dataKey={modelAName}
                      stroke={MODEL_A_COLOR}
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey={modelBName}
                      stroke={MODEL_B_COLOR}
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-4 text-xs text-muted-foreground">
                Leg 2 did not finish before completion, so Position-Swap
                comparison is omitted.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Run Actions Carrying runId */}
      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            navigate(
              `/analytics?mode=${session.mode}${
                activeRunId ? `&runId=${activeRunId}` : ""
              }`
            )
          }
          className="rounded-xl"
        >
          <FlaskConical className="h-3.5 w-3.5" />
          <span>Inspect in Labs</span>
        </Button>

        <Button
          type="button"
          size="sm"
          onClick={() =>
            navigate(
              `/leaderboard?mode=${session.mode}${
                activeRunId ? `&runId=${activeRunId}` : ""
              }`
            )
          }
          className="rounded-xl"
        >
          <BarChart2 className="h-3.5 w-3.5" />
          <span>Compare on Leaderboard</span>
        </Button>
      </div>
    </section>
  );
}
