import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { resolveModelName } from "@/lib/modelResolver";
import type { LlmCatalogItem } from "@/types/analytics.types";
import type { ArenaLegResult, ArenaMode, ArenaTestCase } from "@/types/arena.types";

interface JudgeVerdictProps {
  mode: ArenaMode;
  leg: ArenaLegResult;
  catalog?: LlmCatalogItem[];
  testCases?: ArenaTestCase[];
  onJumpToLine?: (side: "left" | "right", lineNumber: number) => void;
}

// Extracts the first "Line N" reference from reasoning text if present.
function extractLineNumber(text: string): number | null {
  const match = /\bline\s+(\d+)\b/i.exec(text);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

// Renders the Judge's verdict section, optional criterion bars, model reasoning, and test case inspector.
export function JudgeVerdict({
  mode,
  leg,
  catalog,
  testCases,
  onJumpToLine,
}: JudgeVerdictProps) {
  const [expandedSides, setExpandedSides] = useState<{
    left: boolean;
    right: boolean;
  }>({ left: false, right: false });

  const expectedByCaseId = useMemo(() => {
    const map = new Map<string, string>();
    for (const tc of testCases ?? []) {
      map.set(tc.id, tc.expectedOutput);
    }
    return map;
  }, [testCases]);

  const leftCases = leg.leftModel.caseResults;
  const rightCases = leg.rightModel.caseResults;

  const leftLine = extractLineNumber(leg.leftModel.reasoningText);
  const rightLine = extractLineNumber(leg.rightModel.reasoningText);

  if (
    !leg.verdict &&
    leg.criteria.length === 0 &&
    !leg.leftModel.reasoningText &&
    !leg.rightModel.reasoningText &&
    leftCases.length === 0 &&
    rightCases.length === 0
  ) {
    return null;
  }

  const judgeDisplayName = resolveModelName(leg.judgeModel, catalog);

  return (
    <section className="space-y-5 border-t border-border/70 pt-6">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-heading text-xl font-bold tracking-tight text-foreground">
          Judge&apos;s verdict
        </h3>
        <span className="inline-flex items-center rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
          Judge: {judgeDisplayName}
        </span>
      </div>

      {leg.verdict && (
        <p className="max-w-4xl text-sm leading-relaxed text-foreground/90">
          {leg.verdict}
        </p>
      )}

      {/* Criterion Bars (Shown when backend provides per-criterion scores) */}
      {leg.criteria.length > 0 && (
        <div className="space-y-3 border-t border-b border-border/70 py-4">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-[11px] text-muted-foreground">
            <span className="text-right font-medium text-foreground">
              {leg.leftModel.modelName}
            </span>
            <span className="text-center uppercase tracking-wider">
              Criterion
            </span>
            <span className="text-left font-medium text-foreground">
              {leg.rightModel.modelName}
            </span>
          </div>

          {leg.criteria.map((c) => {
            const leftPct =
              c.modelAScore !== null
                ? Math.min(100, Math.max(0, c.modelAScore * 10))
                : 0;
            const rightPct =
              c.modelBScore !== null
                ? Math.min(100, Math.max(0, c.modelBScore * 10))
                : 0;
            return (
              <div
                key={c.label}
                className="grid grid-cols-[1fr_110px_1fr] items-center gap-4 text-xs tabular-nums"
              >
                <div className="flex items-center justify-end gap-3">
                  <span className="font-semibold text-foreground">
                    {c.modelAScore !== null ? c.modelAScore.toFixed(1) : "—"}
                  </span>
                  <div className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-muted">
                    <div
                      className="ml-auto h-full rounded-full bg-chart-1"
                      style={{ width: `${leftPct}%` }}
                    />
                  </div>
                </div>

                <span className="text-center text-xs text-muted-foreground">
                  {c.label}
                </span>

                <div className="flex items-center gap-3">
                  <div className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-chart-2"
                      style={{ width: `${rightPct}%` }}
                    />
                  </div>
                  <span className="font-semibold text-foreground">
                    {c.modelBScore !== null ? c.modelBScore.toFixed(1) : "—"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Two-Column Per-Model Reasoning & Sandbox Test Inspector */}
      {(leg.leftModel.reasoningText ||
        leg.rightModel.reasoningText ||
        leftCases.length > 0 ||
        rightCases.length > 0) && (
        <div className="grid grid-cols-1 md:grid-flow-col md:grid-cols-2 md:grid-rows-[auto_auto]">
          {[
            {
              side: "left" as const,
              model: leg.leftModel,
              cases: leftCases,
              lineRef: leftLine,
            },
            {
              side: "right" as const,
              model: leg.rightModel,
              cases: rightCases,
              lineRef: rightLine,
            },
          ].map(({ side, model, cases, lineRef }, idx) => {
            const passedCount = cases.filter((c) => c.passed).length;
            const failedCount = cases.length - passedCount;
            const allPassed = cases.length > 0 && failedCount === 0;
            const colClass =
              idx === 1
                ? "md:border-l md:border-border/70 md:pl-6"
                : "md:pr-6";

            return (
              <Fragment key={side}>
                <div className={`space-y-3 ${idx === 1 ? "mt-6 md:mt-0" : ""} ${colClass}`}>
                  <h4 className="font-heading text-sm font-bold text-foreground">
                    {model.modelName}
                  </h4>

                  {model.reasoningText && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {model.reasoningText}
                    </p>
                  )}
                </div>

                <div className={`space-y-3 pt-3 ${colClass}`}>
                  {(cases.length > 0 || lineRef !== null) && (
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      {mode === "coding" && cases.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSides((prev) => ({
                              ...prev,
                              [side]: !prev[side],
                            }))
                          }
                          className={`inline-flex cursor-pointer items-center gap-1 font-medium hover:underline ${
                            allPassed
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-destructive"
                          }`}
                        >
                          <span className="tabular-nums">
                            {allPassed
                              ? `View test cases (${passedCount}/${cases.length} passed)`
                              : `View test cases (${passedCount}/${cases.length} passed · ${failedCount} failed)`}
                          </span>
                          {expandedSides[side] ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}

                      {lineRef !== null && onJumpToLine && (
                        <button
                          type="button"
                          onClick={() => onJumpToLine(side, lineRef)}
                          className="cursor-pointer font-mono text-[11px] text-primary hover:underline"
                        >
                          Line {lineRef}
                        </button>
                      )}
                    </div>
                  )}

                  {expandedSides[side] && cases.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-border bg-card p-3 text-xs">
                      {cases.map((tc) => {
                        const expectedVal = expectedByCaseId.get(tc.testCaseId);
                        return (
                          <div
                            key={tc.testCaseId}
                            className="flex flex-col gap-1 border-b border-border/60 pb-2 last:border-0 last:pb-0"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-foreground">
                                {tc.testCaseId}
                                {tc.isEdgeCase ? " (Edge)" : ""}
                              </span>
                              <div className="flex items-center gap-2">
                                {Number.isFinite(tc.runtimeMs) && (
                                  <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                                    {tc.runtimeMs}ms
                                  </span>
                                )}
                                {tc.passed ? (
                                  <Badge className="border border-emerald-500/35 bg-emerald-500/15 text-[10px] text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400">
                                    PASS
                                  </Badge>
                                ) : (
                                  <Badge variant="destructive" className="text-[10px]">
                                    {tc.status}
                                  </Badge>
                                )}
                              </div>
                            </div>
                            {tc.errorMessage && (
                              <p className="font-mono text-[11px] text-destructive">
                                {tc.errorMessage}
                              </p>
                            )}
                            <div className="grid grid-cols-1 gap-1 font-mono text-[11px] sm:grid-cols-2">
                              {expectedVal !== undefined && (
                                <p className="truncate text-muted-foreground" title={expectedVal}>
                                  Expected:{" "}
                                  <span className="text-foreground">
                                    {expectedVal || "empty"}
                                  </span>
                                </p>
                              )}
                              <p
                                className="truncate text-muted-foreground"
                                title={tc.actualOutput ?? ""}
                              >
                                Actual:{" "}
                                <span
                                  className={
                                    tc.passed
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-foreground"
                                  }
                                >
                                  {tc.actualOutput || "empty"}
                                </span>
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
    </section>
  );
}
