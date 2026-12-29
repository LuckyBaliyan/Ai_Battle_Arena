import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";
import { ArrowUpRight, Pause, Play } from "lucide-react";
import { DashboardHeader } from "@/components/analytics/DashboardHeader";
import { RecentRunsDrawer } from "@/components/arena/RecentRunsDrawer";
import { BorderBeam } from "@/components/shared/BorderBeam";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  EXAMPLE_BATTLE_SCENES,
  type SceneLine,
} from "@/lib/arenaModeScenes";
import { useGetLlmsQuery, useGetRecentRunsQuery } from "@/store/apiSlice";
import type { ArenaMode } from "@/types/arena.types";
import type { BattleRunItem } from "@/types/analytics.types";

// Renders the /arena mode selection page with aligned 40/60 columns, interactive example board, and bottom glow.
export function ArenaModeSelectPage() {
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);
  const recentTriggerRef = useRef<HTMLButtonElement>(null);

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const [activeMode, setActiveMode] = useState<ArenaMode>("standard");
  const [userInteracted, setUserInteracted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [revealedCount, setRevealedCount] = useState<number>(() =>
    prefersReducedMotion ? 10 : 1
  );
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data: llmsRes } = useGetLlmsQuery();
  const { data: recentRunsRes } = useGetRecentRunsQuery({
    scope: "user",
    limit: 12,
  });

  const activeScene =
    EXAMPLE_BATTLE_SCENES.find((s) => s.mode === activeMode) ??
    EXAMPLE_BATTLE_SCENES[0];

  // Runs a staggered GSAP entrance reveal when the mode selection page mounts.
  useEffect(() => {
    if (prefersReducedMotion || !pageRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from(".arena-entry", {
        y: 18,
        opacity: 0,
        duration: 0.55,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });
    }, pageRef);
    return () => ctx.revert();
  }, [prefersReducedMotion]);

  // Streams lines in the active scene unless paused or reduced motion is preferred.
  useEffect(() => {
    if (prefersReducedMotion || isPaused) return;

    const timer = window.setInterval(() => {
      setRevealedCount((prev) =>
        prev < activeScene.lines.length ? prev + 1 : prev
      );
    }, 320);

    return () => window.clearInterval(timer);
  }, [activeScene, isPaused, prefersReducedMotion]);

  // Auto-cycles through modes until the user interacts or pauses.
  useEffect(() => {
    if (prefersReducedMotion || userInteracted || isPaused) return;

    const cycleTimer = window.setInterval(() => {
      setActiveMode((prev) => {
        const idx = EXAMPLE_BATTLE_SCENES.findIndex((s) => s.mode === prev);
        const next =
          EXAMPLE_BATTLE_SCENES[(idx + 1) % EXAMPLE_BATTLE_SCENES.length];
        return next.mode;
      });
      setRevealedCount(0);
      setActiveIssueId(null);
    }, 5200);

    return () => window.clearInterval(cycleTimer);
  }, [prefersReducedMotion, userInteracted, isPaused]);

  // Switches the active scene, resets typing reveal, and marks user interaction.
  function selectScene(mode: ArenaMode, fromUser = true) {
    if (fromUser) setUserInteracted(true);
    if (mode !== activeMode) {
      setActiveMode(mode);
      setActiveIssueId(null);
    }
    setRevealedCount(prefersReducedMotion ? activeScene.lines.length : 1);
  }

  // Cycles through the scene's underlined issues when clicking the issues pill.
  function handleCycleIssue() {
    setUserInteracted(true);
    if (activeScene.issues.length === 0) return;
    if (!activeIssueId) {
      setActiveIssueId(activeScene.issues[0].id);
      return;
    }
    const idx = activeScene.issues.findIndex((i) => i.id === activeIssueId);
    const next = activeScene.issues[(idx + 1) % activeScene.issues.length];
    setActiveIssueId(next.id);
  }

  // Opens a historical run from the Recent Runs drawer in its matching mode workspace.
  function handleSelectRun(run: BattleRunItem) {
    const targetMode: ArenaMode =
      run.mode === "standard" || run.mode === "reasoning"
        ? run.mode
        : "coding";
    navigate(`/arena/${targetMode}?runId=${run._id}`);
  }

  const activeIssue =
    activeScene.issues.find((i) => i.id === activeIssueId) ?? null;

  const visibleLines = prefersReducedMotion
    ? activeScene.lines
    : activeScene.lines.slice(0, revealedCount);

  return (
    <div
      ref={pageRef}
      className="relative flex min-h-screen flex-col overflow-x-clip bg-background text-foreground"
    >
      <DashboardHeader />

      {/* Faint blue bottom horizon glow */}
      <div
        className="arena-bottom-glow pointer-events-none fixed inset-x-0 bottom-0 z-0 h-64"
        aria-hidden="true"
      />

      <main className="relative z-10 mx-auto w-full max-w-[1440px] flex-1 px-4 py-9 sm:px-6 lg:px-8 lg:pr-14">
        {/* Header Row */}
        <div className="arena-entry mb-8 flex items-baseline justify-between gap-4">
          <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground">
            Choose a battle
          </h1>

          <div className="flex items-center gap-2.5">
            <Button
              ref={recentTriggerRef}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDrawerOpen(true)}
              className="h-8 gap-1.5 rounded-xl text-xs"
            >
              <span>Recent runs</span>
              <span className="font-mono tabular-nums text-muted-foreground">
                ({recentRunsRes?.data?.length ?? 0})
              </span>
            </Button>
            <Link
              to="/arena/vault"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "h-8 gap-1 rounded-xl text-xs"
              )}
            >
              <span>Battle Vault</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
          </div>
        </div>

        {/* 40% / 60% Split with generous gap */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_3fr] lg:items-stretch lg:gap-20">
          {/* Left Column: Aligned Mode List */}
          <div className="flex flex-col justify-between lg:h-[420px]">
            <div className="grid h-full grid-rows-3 border-t border-b border-border">
              {EXAMPLE_BATTLE_SCENES.map((scene, idx) => {
                const isActive = activeMode === scene.mode;
                return (
                  <button
                    key={scene.mode}
                    type="button"
                    onMouseEnter={() => selectScene(scene.mode)}
                    onFocus={() => selectScene(scene.mode)}
                    onClick={() => navigate(`/arena/${scene.mode}`)}
                    className={`arena-entry flex cursor-pointer flex-col justify-center rounded-xl px-4 text-left transition-colors ${idx > 0 ? "border-t border-border/70" : ""
                      } ${isActive
                        ? "bg-card text-foreground"
                        : "bg-transparent hover:bg-card/60"
                      }`}
                  >
                    <h2 className="font-heading text-base font-bold tracking-tight text-foreground sm:text-lg">
                      {scene.title}
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {scene.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Interactive Battle Showcase Board (Hidden on Mobile) */}
          <section
            aria-label="Example battle preview"
            className="arena-entry relative hidden h-[420px] flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card shadow-2xl transition-transform duration-500 ease-out motion-reduce:transform-none lg:ml-auto lg:flex lg:w-[92%] lg:[transform:perspective(1200px)_rotateY(-8deg)_rotateX(0deg)] lg:hover:[transform:perspective(1200px)_rotateY(-2deg)_rotateX(0.5deg)]"
          >
            {!prefersReducedMotion && (
              <BorderBeam
                size={110}
                duration={14}
                borderWidth={1.5}
                colorFrom="#2e67ff"
                colorTo="#00cdcc"
              />
            )}
            {/* Window Chrome + Tabs + Pause/Play */}
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div className="flex items-center gap-5">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-destructive" />
                  <span className="h-2.5 w-2.5 rounded-full bg-chart-3" />
                  <span className="h-2.5 w-2.5 rounded-full bg-chart-4" />
                </div>

                <div
                  role="tablist"
                  aria-label="Example mode preview"
                  className="flex items-center gap-1"
                >
                  {EXAMPLE_BATTLE_SCENES.map((scene) => {
                    const isTabActive = activeMode === scene.mode;
                    return (
                      <button
                        key={scene.mode}
                        type="button"
                        role="tab"
                        aria-selected={isTabActive}
                        onClick={() => selectScene(scene.mode)}
                        className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${isTabActive
                          ? "bg-muted text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                          }`}
                      >
                        {scene.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Example
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setUserInteracted(true);
                    setIsPaused((prev) => !prev);
                  }}
                  aria-label={isPaused ? "Play preview" : "Pause preview"}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:text-foreground"
                >
                  {isPaused ? (
                    <Play className="h-3.5 w-3.5" />
                  ) : (
                    <Pause className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Board Body */}
            <div className="flex flex-1 flex-col justify-between overflow-hidden px-5 py-4">
              <div className="space-y-3">
                <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {activeScene.statusLine}
                </p>

                <h3 className="font-heading text-sm font-bold text-foreground">
                  {activeScene.taskTitle}
                </h3>

                <div className="space-y-2">
                  {visibleLines.map((line: SceneLine) => (
                    <div
                      key={line.id}
                      className={`text-xs leading-relaxed ${line.kind === "code"
                        ? "flex gap-3 font-mono text-[12px]"
                        : line.kind === "test"
                          ? "flex items-center gap-2.5 font-mono text-[11px]"
                          : line.kind === "step"
                            ? "flex gap-3"
                            : ""
                        }`}
                    >
                      {line.prefix && (
                        <span
                          className={`shrink-0 select-none tabular-nums ${line.kind === "test"
                            ? line.passed
                              ? "font-semibold text-chart-4"
                              : "font-semibold text-destructive"
                            : "w-5 text-muted-foreground"
                            }`}
                        >
                          {line.prefix}
                        </span>
                      )}

                      <p className="text-foreground/90">
                        {line.segments.map((seg, sIdx) => {
                          if (seg.citation) {
                            return (
                              <span
                                key={sIdx}
                                className="mx-0.5 font-mono text-[11px] text-chart-2"
                              >
                                {seg.citation}
                              </span>
                            );
                          }
                          if (seg.issueId && seg.severity) {
                            const isError = seg.severity === "error";
                            const isSelected = activeIssueId === seg.issueId;
                            return (
                              <button
                                key={sIdx}
                                type="button"
                                onMouseEnter={() =>
                                  setActiveIssueId(seg.issueId ?? null)
                                }
                                onFocus={() =>
                                  setActiveIssueId(seg.issueId ?? null)
                                }
                                onMouseLeave={() => setActiveIssueId(null)}
                                onClick={() =>
                                  setActiveIssueId(seg.issueId ?? null)
                                }
                                className={`inline cursor-pointer border-b-2 text-left transition-colors focus-visible:outline-none ${isError
                                  ? "border-destructive"
                                  : "border-chart-3"
                                  } ${isSelected ? "bg-muted/80" : ""}`}
                              >
                                {seg.text}
                              </button>
                            );
                          }
                          return <span key={sIdx}>{seg.text}</span>;
                        })}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hover/Focus Issue Note + Bottom Winner & Issues Pill */}
              <div className="space-y-3 pt-3">
                <div className="min-h-[20px]">
                  {activeIssue && (
                    <p
                      className={`rounded-lg border px-3 py-1.5 text-[11px] ${activeIssue.severity === "error"
                        ? "border-destructive/40 bg-destructive/10 text-destructive"
                        : "border-chart-3/40 bg-chart-3/10 text-foreground"
                        }`}
                    >
                      {activeIssue.note}
                    </p>
                  )}
                </div>

                <div className="flex items-end justify-between gap-4 border-t border-border/70 pt-3">
                  <div className="text-xs leading-relaxed">
                    <span className="font-semibold text-chart-4">
                      {activeScene.winnerLabel}
                    </span>{" "}
                    <span className="text-muted-foreground">
                      — {activeScene.winnerSummary}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleCycleIssue}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-[11px] font-medium tabular-nums text-foreground transition-colors hover:border-foreground/30"
                  >
                    <span className="h-2 w-2 rounded-full bg-destructive" />
                    <span>{activeScene.issues.length} issues</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      <RecentRunsDrawer
        open={drawerOpen}
        runs={recentRunsRes?.data}
        catalog={llmsRes?.models}
        triggerRef={recentTriggerRef}
        onClose={() => setDrawerOpen(false)}
        onSelectRun={handleSelectRun}
      />
    </div>
  );
}
