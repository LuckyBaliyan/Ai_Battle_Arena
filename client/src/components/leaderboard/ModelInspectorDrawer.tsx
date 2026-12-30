import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { FlaskConical, Swords, X } from "lucide-react";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { LeaderboardRow } from "@/lib/leaderboardAdapter";
import { formatMs, formatNumber } from "@/lib/utils";
import type { LlmCatalogItem } from "@/types/analytics.types";

interface ModelInspectorDrawerProps {
  row: LeaderboardRow | null;
  catalog?: LlmCatalogItem[];
  onClose: () => void;
}

// Renders a fixed-width overlay inspector drawer for a selected Leaderboard model row.
export function ModelInspectorDrawer({
  row,
  catalog,
  onClose,
}: ModelInspectorDrawerProps) {
  const navigate = useNavigate();

  // Closes the inspector drawer when the user presses Escape.
  useEffect(() => {
    if (!row) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [row, onClose]);

  return (
    <AnimatePresence>
      {row && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={`${row.model} details`}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-card text-card-foreground shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-border p-5">
              <div className="flex min-w-0 items-center gap-3">
                <ModelProviderBadge
                  modelName={row.model}
                  catalog={catalog}
                  size="md"
                />
                <div className="min-w-0">
                  <h3
                    className="font-heading truncate text-base font-bold text-foreground"
                    title={row.model}
                  >
                    {row.model}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {row.providerLabel}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label="Close inspector"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Primary Metrics */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border bg-background/60 p-3.5">
                  <span className="text-[11px] text-muted-foreground">
                    Coding Elo (95% CI)
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-xl font-bold text-foreground">
                      {row.elo !== null ? formatNumber(row.elo) : "—"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {row.ci95 !== null ? `±${row.ci95}` : ""}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3.5">
                  <span className="text-[11px] text-muted-foreground">
                    Win Rate (W / L / D)
                  </span>
                  <div className="mt-1 tabular-nums">
                    <span className="text-xl font-bold text-foreground">
                      {row.winRate.toFixed(1)}%
                    </span>
                    <span className="ml-1.5 text-xs text-muted-foreground">
                      {row.wins}/{row.losses}/{row.draws}
                    </span>
                  </div>
                </div>
              </div>

              {/* Execution vs Judge Metrics (Strictly Separate Scales) */}
              <div className="space-y-2.5 rounded-xl border border-border bg-background/60 p-4">
                <span className="text-xs font-semibold text-foreground">
                  Execution &amp; Judge Scales
                </span>
                <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Pass (0–1)
                    </span>
                    <span className="font-semibold text-foreground">
                      {row.passRate !== null ? row.passRate.toFixed(2) : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Edge-Case (0–1)
                    </span>
                    <span className="font-semibold text-foreground">
                      {row.edgeCasePassRate !== null
                        ? row.edgeCasePassRate.toFixed(2)
                        : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">
                      Judge (0–10)
                    </span>
                    <span className="font-semibold text-foreground">
                      {row.judgeScore !== null
                        ? `${row.judgeScore.toFixed(1)} / 10`
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mode Breakdown & Latency */}
              <div className="space-y-3 rounded-[var(--radius-panel)] border border-border bg-background/60 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">
                    Mode Breakdown
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatNumber(row.matches)} matches
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  <div className="rounded-[var(--radius-row)] border border-border bg-card px-2.5 py-2">
                    <span className="block text-[10px] text-muted-foreground">
                      Coding
                    </span>
                    <span className="font-semibold text-foreground">
                      {formatNumber(row.modeBreakdown.coding)}
                    </span>
                  </div>
                  <div className="rounded-[var(--radius-row)] border border-border bg-card px-2.5 py-2">
                    <span className="block text-[10px] text-muted-foreground">
                      Standard
                    </span>
                    <span className="font-semibold text-foreground">
                      {formatNumber(row.modeBreakdown.standard)}
                    </span>
                  </div>
                  <div className="rounded-[var(--radius-row)] border border-border bg-card px-2.5 py-2">
                    <span className="block text-[10px] text-muted-foreground">
                      Reasoning
                    </span>
                    <span className="font-semibold text-foreground">
                      {formatNumber(row.modeBreakdown.reasoning)}
                    </span>
                  </div>
                </div>

                <Separator />

                <div className="flex items-center justify-between tabular-nums">
                  <span className="text-muted-foreground">Mean Latency</span>
                  <span className="font-semibold text-foreground">
                    {formatMs(row.meanLatencyMs)}
                  </span>
                </div>
                <div className="flex items-center justify-between tabular-nums">
                  <span className="text-muted-foreground">Generation Latency</span>
                  <span className="font-semibold text-foreground">
                    {formatMs(row.genLatencyMs)}
                  </span>
                </div>
                <div className="flex items-center justify-between tabular-nums">
                  <span className="text-muted-foreground">Sandbox Integrity</span>
                  <Badge
                    variant={
                      row.suspiciousPasses > 0 || row.leaks > 0
                        ? "destructive"
                        : "success"
                    }
                    className="text-[10px]"
                  >
                    {row.suspiciousPasses} susp · {row.leaks} leaks
                  </Badge>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 border-t border-border p-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => {
                  onClose();
                  navigate("/analytics");
                }}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                <span>Inspect in Labs</span>
              </Button>
              <Button
                type="button"
                className="flex-1"
                onClick={() => {
                  onClose();
                  navigate("/analytics");
                }}
              >
                <Swords className="h-3.5 w-3.5" />
                <span>Compare in Arena</span>
              </Button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
