import { CircleStop, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ArenaMode, ArenaPipelineStages, StageStatus } from "@/types/arena.types";

interface ArenaRunBarProps {
  title: string;
  modelAName: string;
  modelBName: string;
  mode: ArenaMode;
  status: "running" | "completed" | "cancelled" | "error";
  totalTimeMs: number | null;
  stages: ArenaPipelineStages;
  onEdit: () => void;
  onCancel: () => void;
  onRunAgain: () => void;
  onOpenRecentRuns: () => void;
  recentTriggerRef: React.RefObject<HTMLButtonElement | null>;
}

// Formats stage status dot styling cleanly using theme tokens.
function stageDot(status: StageStatus): string {
  switch (status) {
    case "done":
      return "bg-chart-4";
    case "active":
      return "bg-primary animate-pulse";
    case "error":
      return "bg-destructive";
    case "skipped":
      return "bg-muted-foreground/40";
    case "idle":
    default:
      return "bg-border";
  }
}

// Renders the compact RunBar + real SSE stage progress indicator.
export function ArenaRunBar({
  title,
  modelAName,
  modelBName,
  mode,
  status,
  totalTimeMs,
  stages,
  onEdit,
  onCancel,
  onRunAgain,
  onOpenRecentRuns,
  recentTriggerRef,
}: ArenaRunBarProps) {
  const durationLabel =
    status === "running"
      ? "Running..."
      : status === "cancelled"
        ? "Cancelled"
        : status === "error"
          ? "Failed"
          : totalTimeMs !== null
            ? `Done in ${(totalTimeMs / 1000).toFixed(1)}s`
            : "Completed";

  const stageItems =
    mode === "coding"
      ? [
          { key: "prep", label: "Preparing", status: stages.prep },
          { key: "gen", label: "Generating", status: stages.generation },
          { key: "sb", label: "Sandbox", status: stages.sandbox },
          { key: "judge", label: "Judging", status: stages.judgeAudit },
        ]
      : [
          { key: "prep", label: "Preparing", status: stages.prep },
          { key: "gen", label: "Generating", status: stages.generation },
          { key: "judge", label: "Judging", status: stages.judgeAudit },
        ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-3 text-xs">
          <span className="truncate font-semibold text-foreground">
            {title}
          </span>
          <span className="text-muted-foreground">
            {modelAName} vs {modelBName}
          </span>
          <span className="font-mono tabular-nums text-muted-foreground">
            {durationLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            ref={recentTriggerRef}
            type="button"
            onClick={onOpenRecentRuns}
            className="cursor-pointer px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Recent runs
          </button>
          <button
            type="button"
            onClick={onEdit}
            disabled={status === "running"}
            className="cursor-pointer px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
          >
            Edit
          </button>

          {status === "running" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onCancel}
              className="h-8 gap-1.5 rounded-xl border-border bg-background/80 px-3 text-xs font-medium text-foreground transition-all duration-150 hover:border-destructive/45 hover:bg-destructive/10 hover:text-destructive active:scale-[0.97]"
            >
              <CircleStop className="h-3.5 w-3.5 text-destructive" />
              <span>Cancel</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={onRunAgain}
              className="h-8 rounded-xl"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Run again</span>
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 px-1 text-xs tabular-nums text-muted-foreground">
        {stageItems.map((st) => (
          <div key={st.key} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${stageDot(st.status)}`} />
            <span
              className={
                st.status === "active"
                  ? "font-medium text-foreground"
                  : undefined
              }
            >
              {st.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
