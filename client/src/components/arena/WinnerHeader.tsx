import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { resolveModelName } from "@/lib/modelResolver";
import type { LlmCatalogItem } from "@/types/analytics.types";
import type { ArenaBattleSession } from "@/types/arena.types";

interface WinnerHeaderProps {
  session: ArenaBattleSession;
  activeLegIndex: 1 | 2;
  onSelectLeg: (leg: 1 | 2) => void;
  catalog: LlmCatalogItem[];
  runStatus?: "running" | "completed" | "cancelled" | "error";
}

// Renders the winner headline, one-line verdict summary, and Leg 1 / Leg 2 switcher.
export function WinnerHeader({
  session,
  activeLegIndex,
  onSelectLeg,
  catalog,
  runStatus,
}: WinnerHeaderProps) {
  const activeLeg =
    activeLegIndex === 2 && session.leg2 ? session.leg2 : session.leg1;
  const winnerId = activeLeg.winnerModelId ?? session.overallWinnerModelId;
  const winnerName = winnerId ? resolveModelName(winnerId, catalog) : null;
  const isStopped = runStatus === "error" || runStatus === "cancelled";
  const isEvaluating =
    !isStopped && activeLeg.status === "running" && !winnerName;
  const isFailed =
    !winnerName && (runStatus === "error" || activeLeg.status === "failed");
  const isCancelled = !winnerName && runStatus === "cancelled";

  const swapBadgeLabel =
    session.swapSummary === "won_both"
      ? "Won both legs"
      : session.swapSummary === "split_decision"
        ? "Split decision"
        : session.swapSummary === "one_failed"
          ? "One leg failed"
          : null;

  return (
    <div className="flex flex-col justify-between gap-4 border-b border-border/70 pb-4 sm:flex-row sm:items-end">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          {winnerName && (
            <ModelProviderBadge
              modelName={winnerName}
              modelId={winnerId}
              catalog={catalog}
              size="md"
            />
          )}
          <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {winnerName
              ? `${winnerName} wins`
              : isFailed
                ? "Battle failed"
                : isCancelled
                  ? "Battle cancelled"
                  : isEvaluating
                    ? "Evaluating models..."
                    : "Draw / No winner"}
          </h2>
        </div>

        {activeLeg.verdict && (
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
            {activeLeg.verdict}
          </p>
        )}
      </div>

      {session.leg2 && (
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <div
            role="tablist"
            aria-label="Position swap leg"
            className="inline-flex items-center rounded-[var(--radius-pill)] border border-border bg-card p-[3px] text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeLegIndex === 1}
              onClick={() => onSelectLeg(1)}
              className={`cursor-pointer rounded-[var(--radius-pill)] px-3 py-1 font-medium transition-colors ${
                activeLegIndex === 1
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Leg 1
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeLegIndex === 2}
              onClick={() => onSelectLeg(2)}
              className={`cursor-pointer rounded-[var(--radius-pill)] px-3 py-1 font-medium transition-colors ${
                activeLegIndex === 2
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Leg 2
            </button>
          </div>

          {swapBadgeLabel && (
            <span
              className={`text-[11px] font-medium ${
                session.swapSummary === "one_failed"
                  ? "text-destructive"
                  : "text-muted-foreground"
              }`}
            >
              {swapBadgeLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
