import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ArenaLegResult, ArenaMode } from "@/types/arena.types";

interface JudgeVerdictProps {
  mode: ArenaMode;
  leg: ArenaLegResult;
  onJumpToLine?: (side: "left" | "right", lineNumber: number) => void;
}

// Extracts the first "Line N" reference from reasoning text if present.
function extractLineNumber(text: string): number | null {
  const match = /\bline\s+(\d+)\b/i.exec(text);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

// Renders the Judge's verdict section, optional criterion bars, model reasoning, and failed test inspector.
export function JudgeVerdict({ mode, leg, onJumpToLine }: JudgeVerdictProps) {
  const [expandedSide, setExpandedSide] = useState<"left" | "right" | null>(
    null
  );

  const leftFailed = leg.leftModel.caseResults.filter((c) => !c.passed);
  const rightFailed = leg.rightModel.caseResults.filter((c) => !c.passed);

  const leftLine = extractLineNumber(leg.leftModel.reasoningText);
  const rightLine = extractLineNumber(leg.rightModel.reasoningText);

  if (
    !leg.verdict &&
    leg.criteria.length === 0 &&
    !leg.leftModel.reasoningText &&
    !leg.rightModel.reasoningText
  ) {
    return null;
  }

  return (
    <section className="space-y-5 border-t border-border/70 pt-6">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-heading text-xl font-bold tracking-tight text-foreground">
          Judge&apos;s verdict
        </h3>
        <span className="font-mono text-xs text-muted-foreground">
          {leg.judgeModel}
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

      {/* Two-Column Per-Model Reasoning & Failed Test Links (Hidden if no reasoning or failures exist) */}
      {(leg.leftModel.reasoningText ||
        leg.rightModel.reasoningText ||
        leftFailed.length > 0 ||
        rightFailed.length > 0) && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:divide-x md:divide-border/70">
          {[
            {
              side: "left" as const,
              model: leg.leftModel,
              failed: leftFailed,
              lineRef: leftLine,
            },
            {
              side: "right" as const,
              model: leg.rightModel,
              failed: rightFailed,
              lineRef: rightLine,
            },
          ].map(({ side, model, failed, lineRef }, idx) => (
            <div
              key={side}
              className={`space-y-3 ${idx === 1 ? "md:pl-6" : ""}`}
            >
              <h4 className="font-heading text-sm font-bold text-foreground">
                {model.modelName}
              </h4>

              {model.reasoningText && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {model.reasoningText}
                </p>
              )}

              {(failed.length > 0 || lineRef !== null) && (
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                  {mode === "coding" && failed.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSide((prev) => (prev === side ? null : side))
                      }
                      className="inline-flex cursor-pointer items-center gap-1 font-medium text-destructive hover:underline"
                    >
                      <span>
                        View failed test{failed.length > 1 ? "s" : ""} (
                        {failed.length})
                      </span>
                      {expandedSide === side ? (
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

              {expandedSide === side && failed.length > 0 && (
                <div className="space-y-2 rounded-xl border border-border bg-card p-3 text-xs">
                  {failed.map((fc) => (
                    <div
                      key={fc.testCaseId}
                      className="flex flex-col gap-1 border-b border-border/60 pb-2 last:border-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-semibold text-foreground">
                          {fc.testCaseId}
                          {fc.isEdgeCase ? " (Edge)" : ""}
                        </span>
                        <Badge variant="destructive" className="text-[10px]">
                          {fc.status}
                        </Badge>
                      </div>
                      {fc.errorMessage && (
                        <p className="font-mono text-[11px] text-destructive">
                          {fc.errorMessage}
                        </p>
                      )}
                      {fc.actualOutput !== undefined && (
                        <p className="font-mono text-[11px] text-muted-foreground">
                          Output: {fc.actualOutput || "empty"}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
