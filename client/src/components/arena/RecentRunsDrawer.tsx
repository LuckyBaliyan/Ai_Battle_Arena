import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { resolveModelName } from "@/lib/modelResolver";
import { formatRelativeTime } from "@/lib/utils";
import type { BattleRunItem, LlmCatalogItem } from "@/types/analytics.types";

interface RecentRunsDrawerProps {
  open: boolean;
  runs: BattleRunItem[] | undefined;
  catalog?: LlmCatalogItem[];
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSelectRun: (run: BattleRunItem) => void;
}

// Renders an accessible overlay drawer listing recent battle runs with Esc close & focus return.
export function RecentRunsDrawer({
  open,
  runs,
  catalog,
  triggerRef,
  onClose,
  onSelectRun,
}: RecentRunsDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // Handles Escape key dismissal and restores focus to the trigger button on close.
  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        triggerRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, triggerRef]);

  // Closes the drawer and returns keyboard focus to the trigger button.
  function handleClose() {
    onClose();
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Recent Arena Runs"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-card text-card-foreground shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h3 className="font-heading text-base font-bold text-foreground">
                  Recent Runs
                </h3>
                <p className="text-xs text-muted-foreground">
                  Select a saved run to inspect in Arena panes.
                </p>
              </div>
              <Button
                ref={closeBtnRef}
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleClose}
                aria-label="Close recent runs drawer"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div
              data-lenis-prevent
              className="flex-1 space-y-2.5 overflow-y-auto p-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            >
              {!runs || runs.length === 0 ? (
                <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
                  No recorded runs available yet.
                </div>
              ) : (
                runs.map((run) => {
                  const m1 = resolveModelName(run.model_1, catalog);
                  const m2 = resolveModelName(run.model_2, catalog);
                  const scenarioId = run.runMetadata?.scenarioId ?? "";
                  const promptSnippet = run.prompt
                    ? run.prompt.replace(/\s+/g, " ").trim().slice(0, 54)
                    : run.input
                      ? run.input.replace(/\s+/g, " ").trim().slice(0, 54)
                      : "";
                  const title =
                    run.problem?.title ||
                    run.runMetadata?.title ||
                    run.runMetadata?.problemTitle ||
                    run.codingEvaluation?.problemTitle ||
                    promptSnippet ||
                    (scenarioId && !scenarioId.startsWith("custom_")
                      ? scenarioId
                      : "Battle Run");
                  const winnerSlot =
                    run.codingEval?.winner ??
                    run.reasoningEval?.judge?.winner ??
                    run.standardEval?.winner ??
                    null;

                  return (
                    <button
                      key={run._id}
                      type="button"
                      onClick={() => {
                        onSelectRun(run);
                        handleClose();
                      }}
                      className="w-full cursor-pointer rounded-xl border border-border bg-background/60 p-3.5 text-left transition-colors hover:border-primary/50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-foreground">
                          {title}
                        </span>
                        <Badge variant="default" className="shrink-0 text-[10px]">
                          {run.mode || "coding"}
                        </Badge>
                      </div>

                      <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
                        <ModelProviderBadge
                          modelName={m1}
                          catalog={catalog}
                          size="sm"
                        />
                        <span className="truncate">{m1}</span>
                        <span>vs</span>
                        <ModelProviderBadge
                          modelName={m2}
                          catalog={catalog}
                          size="sm"
                        />
                        <span className="truncate">{m2}</span>
                      </div>

                      <div className="mt-2 flex items-center justify-between text-[10px] tabular-nums text-muted-foreground">
                        <span>
                          Winner:{" "}
                          <strong className="text-foreground">
                            {winnerSlot === "solution_1"
                              ? m1
                              : winnerSlot === "solution_2"
                                ? m2
                                : "—"}
                          </strong>
                        </span>
                        <span>{formatRelativeTime(run.createdAt)}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

