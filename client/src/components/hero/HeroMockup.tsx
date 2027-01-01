import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUp, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, type SelectOption } from "@/components/ui/select";
import { generate, type GenerateRun } from "@/lib/transitions/ui-generation.js";
import { cn } from "@/lib/utils";
import { useAppSelector } from "@/store/store";
import {
  DEMO_MODELS,
  DEMO_MODES,
  MODE_PROMPTS,
  type DemoModeKey,
  type DemoModelId,
} from "./heroMockupData";
import {
  CenterJudgeBadge,
  DemoModelIcon,
  MockModelCard,
  PhaseTimeline,
  VerdictScoreboard,
} from "./HeroMockupViews";
import { PixelSkylineCanvas } from "./PixelSkylineCanvas";

const LOOP_MS = 16000;
const FINAL_VERDICT_TIME_S = 14.0;

export type HeroMockupRevealVariant = "generation" | "ui" | "scan" | "analyze" | "none";

export interface HeroMockupProps {
  /** Selects the transitions-ui-generation reveal style on mount. */
  revealVariant?: HeroMockupRevealVariant;
  /** Controls whether skeleton placeholders or skeleton + generation texts are shown. */
  revealMode?: "skeleton" | "skeleton-texts";
}

// Renders the Rebuttal battle-arena demo window matching the v6 light/dark mockups.
export function HeroMockup({
  revealVariant = "generation",
  revealMode = "skeleton-texts",
}: HeroMockupProps = {}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion() ?? false;
  const theme = useAppSelector((state) => state.theme.mode);

  const [inView, setInView] = useState(false);
  const [activeMode, setActiveMode] = useState<DemoModeKey>("Coding");
  const [leftModelId, setLeftModelId] = useState<DemoModelId>("gemini");
  const [rightModelId, setRightModelId] = useState<DemoModelId>("claude");
  const [leftDropdownOpen, setLeftDropdownOpen] = useState(false);
  const [rightDropdownOpen, setRightDropdownOpen] = useState(false);
  const [elapsedS, setElapsedS] = useState(reducedMotion ? FINAL_VERDICT_TIME_S : 0);

  const dropdownOpen = leftDropdownOpen || rightDropdownOpen;
  const promptMeta = MODE_PROMPTS[activeMode];

  const leftModel = useMemo(
    () => DEMO_MODELS.find((m) => m.id === leftModelId) ?? DEMO_MODELS[1]!,
    [leftModelId],
  );
  const rightModel = useMemo(
    () => DEMO_MODELS.find((m) => m.id === rightModelId) ?? DEMO_MODELS[0]!,
    [rightModelId],
  );

  const leftOptions = useMemo<SelectOption[]>(
    () =>
      DEMO_MODELS.map((m) => ({
        value: m.id,
        label: m.name,
        icon: <DemoModelIcon id={m.id} size={13} />,
        disabled: m.id === rightModelId,
      })),
    [rightModelId],
  );

  const rightOptions = useMemo<SelectOption[]>(
    () =>
      DEMO_MODELS.map((m) => ({
        value: m.id,
        label: m.name,
        icon: <DemoModelIcon id={m.id} size={13} />,
        disabled: m.id === leftModelId,
      })),
    [leftModelId],
  );

  // Plays the configured transitions-ui-generation reveal on initial mount or variant change.
  useEffect(() => {
    const el = windowRef.current;
    if (!el || reducedMotion || revealVariant === "none") return;

    let cancelled = false;
    let activeRun: GenerateRun | null = null;

    document.fonts.ready.then(() => {
      if (cancelled || !windowRef.current) return;
      activeRun = generate(windowRef.current, {
        variant: revealVariant,
        mode: revealMode,
        delay: 140,
      });
    });

    return () => {
      cancelled = true;
      activeRun?.cancel();
    };
  }, [reducedMotion, revealVariant, revealMode]);

  // Starts the 16s story loop only when visible and pauses when off-screen.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Drives the 16-second story clock via requestAnimationFrame, pausing while a dropdown is open.
  useEffect(() => {
    if (reducedMotion || !inView || dropdownOpen) return;

    let rafId = 0;
    let last = performance.now();
    let accMs = (elapsedS * 1000) % LOOP_MS;

    const tick = (now: number) => {
      if (!document.hidden) {
        accMs = (accMs + (now - last)) % LOOP_MS;
        setElapsedS(accMs / 1000);
      }
      last = now;
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reducedMotion, dropdownOpen]);

  function handleSelectMode(mode: DemoModeKey) {
    setActiveMode(mode);
    if (!reducedMotion) setElapsedS(0);
  }

  function handleLeftModelChange(value: string) {
    if (value === rightModelId) return;
    setLeftModelId(value as DemoModelId);
    if (!reducedMotion) setElapsedS(0);
  }

  function handleRightModelChange(value: string) {
    if (value === leftModelId) return;
    setRightModelId(value as DemoModelId);
    if (!reducedMotion) setElapsedS(0);
  }

  const t = reducedMotion ? FINAL_VERDICT_TIME_S : elapsedS;
  const fadeProgress =
    t > 15.4 ? Math.max(0.15, 1 - (t - 15.4) / 0.6) : t < 0.35 ? t / 0.35 : 1;

  const typedChars =
    t < 2.8 ? Math.floor(Math.min(1, t / 2.2) * promptMeta.prompt.length) : 0;
  const autoTypedText = t < 2.8 ? promptMeta.prompt.slice(0, typedChars) : "";
  const sendPressed = t >= 2.8 && t < 3.05;
  const sentToThread = t >= 2.95;

  const isJudging = t >= 10.2 && t < 12.1;
  const showVerdict = t >= 12.1;
  const verdictProgress = t < 12.1 ? 0 : Math.min(1, (t - 12.1) / 1.1);

  const leftScore =
    activeMode === "Coding"
      ? leftModel.codingScore
      : activeMode === "Reasoning"
        ? leftModel.reasoningScore
        : leftModel.standardScore;
  const rightScore =
    activeMode === "Coding"
      ? rightModel.codingScore
      : activeMode === "Reasoning"
        ? rightModel.reasoningScore
        : rightModel.standardScore;

  const leftWins = leftScore >= rightScore;

  return (
    <div
      ref={containerRef}
      className="mx-auto mt-[clamp(2rem,8vh,4.75rem)] w-[min(1180px,94vw)] pb-14 font-['Manrope',var(--font-sans)]"
    >
      <div
        ref={windowRef}
        data-hero-sync
        className="relative flex w-full flex-col overflow-hidden rounded-[22px] border border-slate-200/90 bg-white text-left text-foreground shadow-[0_28px_80px_rgba(11,18,40,0.18)] [[data-hero-theme=dark]_&]:border-[#1E2230] [[data-hero-theme=dark]_&]:bg-[#08090C] [[data-hero-theme=dark]_&]:shadow-[0_28px_90px_rgba(0,0,0,0.75)] min-[821px]:h-[690px]"
      >
        {/* Dithered Pixel Skyline Canvas across the bottom of the whole window */}
        <PixelSkylineCanvas isDark={theme === "dark"} />

        {/* 52px Window Header */}
        <div
          data-hero-sync
          className="relative z-10 flex h-[52px] shrink-0 items-center justify-between border-b border-slate-100 px-5 [[data-hero-theme=dark]_&]:border-[#161924]"
        >
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[#FF5F57]" />
            <span className="h-3 w-3 rounded-full bg-[#FEBC2E]" />
            <span className="h-3 w-3 rounded-full bg-[#28C840]" />
          </div>

          <div className="flex items-center gap-2.5">
            {!reducedMotion && (
              <button
                type="button"
                onClick={() => setElapsedS(0)}
                aria-label="Replay demo"
                title="Replay demo"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center text-muted-foreground transition-[color,transform] duration-150 hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E67FF]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
            <span className="rounded-full border border-slate-200 px-3 py-0.5 text-[11px] font-medium text-muted-foreground [[data-hero-theme=dark]_&]:border-[#222738]">
              Demo
            </span>
          </div>
        </div>

        {/* Main Body: 340px Left Column + Remaining Right Area (stacks at <= 820px) */}
        <div
          className="relative z-10 flex flex-1 flex-col overflow-hidden transition-opacity duration-300 min-[821px]:flex-row"
          style={{ opacity: fadeProgress }}
        >
          {/* 340px Left Column (shares window background) */}
          <div className="flex w-full shrink-0 flex-col justify-between p-4 min-[821px]:w-[340px]">
            <div className="space-y-4">
              {/* Coding / Reasoning / Standard Segmented Control */}
              <div className="grid grid-cols-3 rounded-full border border-slate-200/80 bg-slate-100/85 p-1 [[data-hero-theme=dark]_&]:border-[#1E2230] [[data-hero-theme=dark]_&]:bg-[#11141D]">
                {DEMO_MODES.map((mode) => {
                  const selected = mode === activeMode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleSelectMode(mode)}
                      className={cn(
                        "relative inline-flex h-8 cursor-pointer items-center justify-center rounded-full px-2 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E67FF]",
                        selected
                          ? "text-white [[data-hero-theme=dark]_&]:text-[#0B1020]"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {selected && (
                        <motion.span
                          layoutId="demo-mode-pill"
                          transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                          className="absolute inset-0 rounded-full bg-[#0F172A] [[data-hero-theme=dark]_&]:bg-white"
                        />
                      )}
                      <span className="relative z-10">{mode}</span>
                    </button>
                  );
                })}
              </div>

              {/* Prompt Card */}
              <div
                data-hero-sync
                className="rounded-[16px] border border-slate-200/90 bg-white p-3.5 [[data-hero-theme=dark]_&]:border-[#1E2230] [[data-hero-theme=dark]_&]:bg-[#0F1117]"
              >
                <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                  <span>Prompt</span>
                  <span>{promptMeta.chipLabel}</span>
                </div>

                {sentToThread ? (
                  <motion.p
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
                    className="mt-2 text-[12.5px] font-medium leading-relaxed text-foreground"
                  >
                    {promptMeta.prompt}
                  </motion.p>
                ) : (
                  <p className="mt-2 text-[12px] text-muted-foreground">
                    Composing prompt...
                  </p>
                )}
              </div>

              {/* Phase Timeline */}
              <PhaseTimeline mode={activeMode} t={t} />
            </div>

            {/* Rounded Composer (26px radius) */}
            <div
              data-hero-sync
              className="mt-4 rounded-[26px] border border-slate-200/90 bg-white p-3.5 shadow-[0_8px_24px_rgba(15,23,42,0.06)] [[data-hero-theme=dark]_&]:border-[#1E2230] [[data-hero-theme=dark]_&]:bg-[#0F1117] [[data-hero-theme=dark]_&]:shadow-none"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none min-h-[28px] select-none truncate px-1.5 py-1 text-[13px] text-foreground"
              >
                {autoTypedText || (
                  <span className="text-muted-foreground">Ask models...</span>
                )}
                {t < 2.8 && (
                  <span className="ml-0.5 inline-block h-3.5 w-[1.5px] translate-y-0.5 animate-pulse bg-[#2E67FF]" />
                )}
              </div>

              <div className="mt-3 flex items-center gap-1.5">
                <Select
                  value={leftModelId}
                  onValueChange={handleLeftModelChange}
                  options={leftOptions}
                  ariaLabel="Select left model"
                  onOpenChange={setLeftDropdownOpen}
                  className="min-w-0 flex-1"
                  triggerClassName="h-8 w-full rounded-full px-2.5 text-[11.5px]"
                />
                <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
                  vs
                </span>
                <Select
                  value={rightModelId}
                  onValueChange={handleRightModelChange}
                  options={rightOptions}
                  ariaLabel="Select right model"
                  onOpenChange={setRightDropdownOpen}
                  className="min-w-0 flex-1"
                  triggerClassName="h-8 w-full rounded-full px-2.5 text-[11.5px]"
                />
                <Button
                  type="button"
                  variant="normal"
                  size="icon"
                  onClick={() => setElapsedS(2.95)}
                  aria-label="Run demo prompt"
                  className={cn(
                    "h-8 w-8 shrink-0 rounded-full",
                    sendPressed && "scale-95",
                  )}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          {/* Right Side: Two Model Cards + Center Scales Judge + Score Bar */}
          <div className="flex flex-1 flex-col justify-between gap-3 p-4 min-[821px]:pl-0">
            <div className="relative grid flex-1 grid-cols-1 gap-3 min-[821px]:grid-cols-2">
              <MockModelCard
                model={leftModel}
                mode={activeMode}
                t={t}
                isStronger={leftWins}
              />

              <CenterJudgeBadge
                isJudging={isJudging}
                showVerdict={showVerdict}
                leftWins={leftWins}
                reducedMotion={reducedMotion}
              />

              <MockModelCard
                model={rightModel}
                mode={activeMode}
                t={t}
                isStronger={!leftWins}
              />
            </div>

            <VerdictScoreboard
              leftModel={leftModel}
              rightModel={rightModel}
              mode={activeMode}
              verdictProgress={verdictProgress}
              showVerdict={showVerdict}
              isJudging={isJudging}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
