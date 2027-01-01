import type { ReactNode } from "react";
import { Claude, Cohere, Gemini, Mistral, OpenAI, Qwen } from "@lobehub/icons";
import { motion } from "motion/react";
import { Check, Scale, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CODING_TEST_CASES,
  TOKEN_TONE_CLASSES,
  getCodingLinesForModel,
  getReasoningContent,
  getStandardContent,
  type CodeSegment,
  type DemoModeKey,
  type DemoModelId,
  type DemoModelSpec,
} from "./heroMockupData";

// Renders the official @lobehub/icons SVG for a demo model ID.
export function DemoModelIcon({
  id,
  size = 15,
}: {
  id: DemoModelId;
  size?: number;
}) {
  switch (id) {
    case "gemini":
      return <Gemini.Color size={size} />;
    case "claude":
      return <Claude.Color size={size} />;
    case "cohere":
      return <Cohere.Color size={size} />;
    case "mistral":
      return <Mistral.Color size={size} />;
    case "qwen":
      return <Qwen.Color size={size} />;
    case "gpt":
      return <OpenAI size={size} className="text-foreground" />;
  }
}

// Formats millisecond duration to a 1-decimal second string matching the v6 mockups.
function fmtLatency(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

// Slices an array of syntax-colored code segments up to maxChars for character streaming.
function sliceCodeLine(segments: CodeSegment[], maxChars: number): ReactNode {
  let remaining = maxChars;
  return segments.map((seg, idx) => {
    if (remaining <= 0) return null;
    const slice = seg.text.slice(0, remaining);
    remaining -= slice.length;
    return (
      <span key={idx} className={TOKEN_TONE_CLASSES[seg.tone]}>
        {slice}
      </span>
    );
  });
}

// Renders the vertical 3-node phase timeline with a downward-filling connector line and durations.
export function PhaseTimeline({
  mode,
  t,
}: {
  mode: DemoModeKey;
  t: number;
}) {
  const secondLabel = mode === "Coding" ? "Sandbox" : "Verifying";
  const phases = [
    {
      label: "Generating",
      active: t >= 3.0 && t < 7.6,
      done: t >= 7.6,
      duration: "2.4s",
    },
    {
      label: secondLabel,
      active: t >= 7.6 && t < 10.2,
      done: t >= 10.2,
      duration: "1.8s",
    },
    {
      label: "Judging",
      active: t >= 10.2 && t < 12.1,
      done: t >= 12.1,
      duration: "1.2s",
    },
  ];

  const lineFillRatio =
    t < 3.0
      ? 0
      : t < 7.6
        ? ((t - 3.0) / 4.6) * 0.5
        : t < 10.2
          ? 0.5 + ((t - 7.6) / 2.6) * 0.5
          : 1;

  return (
    <div className="relative pl-1">
      <div
        aria-hidden="true"
        className="absolute left-[12px] top-[10px] bottom-[10px] w-[1.5px] bg-slate-200 [[data-hero-theme=dark]_&]:bg-[#22283A]"
      >
        <div
          className="w-full origin-top bg-emerald-500 transition-[height] duration-200 ease-out"
          style={{ height: `${Math.round(lineFillRatio * 100)}%` }}
        />
      </div>

      <div className="space-y-3.5">
        {phases.map((phase) => (
          <div
            key={phase.label}
            className="relative z-10 flex items-center justify-between gap-2 text-[12.5px]"
          >
            <div className="flex items-center gap-3">
              <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                {phase.active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 animate-ping rounded-full bg-foreground/25"
                  />
                )}
                <span
                  className={cn(
                    "relative flex h-4 w-4 items-center justify-center rounded-full border transition-colors duration-200",
                    phase.done
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : phase.active
                        ? "border-foreground bg-background"
                        : "border-slate-300 bg-transparent [[data-hero-theme=dark]_&]:border-[#2B3245]",
                  )}
                >
                  {phase.done ? (
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  ) : phase.active ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-foreground" />
                  ) : null}
                </span>
              </span>

              <span
                className={cn(
                  phase.done || phase.active
                    ? "font-semibold text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {phase.label}
              </span>
            </div>

            <span
              className={cn(
                "font-mono text-[11px] text-muted-foreground transition-opacity duration-200",
                phase.done ? "opacity-100" : "opacity-0",
              )}
            >
              {phase.duration}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Renders a single solid-color model card (header, code/content, and test rows) with blue winner outline.
export function MockModelCard({
  model,
  mode,
  t,
  isStronger,
}: {
  model: DemoModelSpec;
  mode: DemoModeKey;
  t: number;
  isStronger: boolean;
}) {
  const streamStart = 4.2;
  const streamDuration = (model.latencyMs / 1000) * 2.2;
  const thinking = t >= 2.95 && t < streamStart;
  const streamProgress =
    t < streamStart ? 0 : Math.min(1, (t - streamStart) / streamDuration);
  const isStreaming = t >= streamStart && streamProgress < 1;
  const liveLatencyMs =
    t < 2.95
      ? 0
      : t < streamStart
        ? Math.round((t - 2.95) * 420)
        : Math.round(streamProgress * model.latencyMs);

  const codingLines = getCodingLinesForModel(model);
  const totalCodeChars = codingLines.reduce(
    (sum, segs) => sum + segs.reduce((s, seg) => s + seg.text.length, 0),
    0,
  );
  const visibleCodeChars = Math.floor(streamProgress * totalCodeChars);

  const testResults = isStronger
    ? (["pass", "pass", "pass"] as const)
    : (["pass", "fail", "pass"] as const);
  const revealedTests =
    t < 7.8 ? 0 : Math.min(3, Math.floor((t - 7.8) / 0.65) + 1);

  const reasoning = getReasoningContent(isStronger);
  const standard = getStandardContent(model);

  return (
    <div
      data-hero-sync
      className="flex flex-col justify-between rounded-[16px] border border-slate-200/90 bg-white p-4 transition-[border-color,box-shadow] duration-300 [[data-hero-theme=dark]_&]:border-[#1E2230] [[data-hero-theme=dark]_&]:bg-[#0F1117]"
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 [[data-hero-theme=dark]_&]:border-[#1C202E]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">
            <DemoModelIcon id={model.id} size={15} />
          </span>
          <span className="truncate text-[13.5px] font-bold tracking-[-0.01em] text-foreground">
            {model.name}
          </span>
        </div>

        <span className="font-mono text-[11.5px] text-muted-foreground">
          {fmtLatency(liveLatencyMs)}
        </span>
      </div>

      {/* Card Body (shares same solid card background) */}
      <div className="flex flex-1 flex-col justify-between py-3">
        {t < streamStart ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8">
            <div className="flex items-center gap-2">
              <DemoModelIcon id={model.id} size={18} />
              <span
                className={cn(
                  "text-xs font-medium text-muted-foreground",
                  thinking && "animate-pulse text-foreground",
                )}
              >
                {thinking ? "Thinking" : model.name}
              </span>
            </div>
            {thinking && (
              <span className="font-mono text-[11px] text-muted-foreground">
                {fmtLatency(liveLatencyMs)}
              </span>
            )}
          </div>
        ) : mode === "Coding" ? (
          <pre className="overflow-x-auto font-mono text-[11.5px] leading-[1.7] text-foreground">
            {(() => {
              let consumed = 0;
              return codingLines.map((segs, idx) => {
                const lineLen = segs.reduce((s, seg) => s + seg.text.length, 0);
                const lineChars = Math.max(0, visibleCodeChars - consumed);
                consumed += lineLen;
                const showCaret = isStreaming && lineChars > 0 && lineChars < lineLen;
                if (lineChars <= 0 && idx > 0) return null;
                return (
                  <div key={idx} className="whitespace-pre">
                    {sliceCodeLine(segs, lineChars)}
                    {showCaret && (
                      <span
                        aria-hidden="true"
                        className="ml-0.5 inline-block h-3.5 w-[1.5px] translate-y-0.5 animate-pulse bg-[#2E67FF]"
                      />
                    )}
                  </div>
                );
              });
            })()}
          </pre>
        ) : mode === "Reasoning" ? (
          <div className="flex flex-1 flex-col justify-between gap-2">
            <div className="space-y-2">
              {reasoning.steps.map((step, idx) => {
                const visible = streamProgress >= (idx + 1) / (reasoning.steps.length + 1);
                return (
                  <motion.div
                    key={step.num}
                    initial={false}
                    animate={{ opacity: visible ? 1 : 0.25, y: visible ? 0 : 2 }}
                    transition={{ duration: 0.2 }}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 px-2.5 py-2 [[data-hero-theme=dark]_&]:border-[#1E2230]"
                  >
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#2E67FF] text-[9.5px] font-bold text-white">
                      {step.num}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-semibold text-foreground">
                        {step.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{step.detail}</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
            <div className="rounded-xl border border-slate-200/80 px-3 py-2 text-[11.5px] font-semibold text-foreground [[data-hero-theme=dark]_&]:border-[#1E2230]">
              {reasoning.finalAnswer}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col justify-between gap-3">
            <div className="space-y-2 text-[12px] leading-relaxed text-foreground">
              <p className="font-medium">
                {standard.lead.slice(
                  0,
                  Math.floor(Math.min(1, streamProgress * 1.3) * standard.lead.length),
                )}
              </p>
              <ul className="space-y-1.5 text-[11px] text-muted-foreground">
                {standard.bullets.map((b, idx) => (
                  <li
                    key={idx}
                    className={cn(
                      "flex items-start gap-2 transition-opacity duration-200",
                      streamProgress > 0.55 + idx * 0.2 ? "opacity-100" : "opacity-0",
                    )}
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2E67FF]" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5 border-t border-slate-100 pt-2.5 [[data-hero-theme=dark]_&]:border-[#1C202E]">
              {standard.metrics.map((m) => (
                <div key={m.label} className="flex items-center gap-2 text-[11px]">
                  <span className="w-12 shrink-0 text-muted-foreground">{m.label}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/10">
                    <div
                      className="h-full rounded-full bg-[#2E67FF] transition-[width] duration-300 ease-out"
                      style={{ width: `${Math.round(m.value * streamProgress)}%` }}
                    />
                  </div>
                  <span className="font-mono w-6 text-right text-muted-foreground">
                    {Math.round(m.value * streamProgress)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Test Rows (same solid card background) */}
      {mode === "Coding" && (
        <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1 [[data-hero-theme=dark]_&]:divide-[#1C202E] [[data-hero-theme=dark]_&]:border-[#1C202E]">
          {CODING_TEST_CASES.map((tc, idx) => {
            const revealed = idx < revealedTests;
            const status = testResults[idx];
            return (
              <div
                key={tc.id}
                className="flex items-center justify-between py-2 text-[11.5px]"
              >
                <span className="text-muted-foreground">{tc.label}</span>
                {revealed ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-medium",
                      status === "pass"
                        ? "text-emerald-600 [[data-hero-theme=dark]_&]:text-emerald-400"
                        : "text-orange-600 [[data-hero-theme=dark]_&]:text-orange-400",
                    )}
                  >
                    {status === "pass" ? (
                      <Check className="h-3 w-3" strokeWidth={2.4} />
                    ) : (
                      <X className="h-3 w-3" strokeWidth={2.4} />
                    )}
                    {status === "pass" ? "Pass" : "Fail"}
                  </span>
                ) : (
                  <span className="text-[10.5px] text-muted-foreground/45">Queued</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Renders the Kobra-styled scales judge emblem centered between both model cards.
export function CenterJudgeBadge({
  isJudging,
  showVerdict,
  leftWins,
  reducedMotion,
}: {
  isJudging: boolean;
  showVerdict: boolean;
  leftWins: boolean;
  reducedMotion: boolean;
}) {
  const verdictTilt = showVerdict ? (leftWins ? -16 : 16) : 0;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 z-20 hidden -translate-x-1/2 -translate-y-1/2 min-[821px]:flex"
    >
      <div className="btn-surface-normal flex h-11 w-11 items-center justify-center rounded-full text-white ring-4 ring-white [[data-hero-theme=dark]_&]:ring-[#08090C]">
        <motion.div
          animate={
            isJudging && !reducedMotion
              ? { rotate: [-8, 8, -8] }
              : { rotate: verdictTilt }
          }
          transition={
            isJudging && !reducedMotion
              ? { duration: 0.9, repeat: Infinity, ease: "easeInOut" }
              : { duration: 0 }
          }
          className="flex items-center justify-center"
        >
          <Scale className="h-5 w-5" strokeWidth={2} />
        </motion.div>
      </div>
    </div>
  );
}

// Renders the Score Bar below the two model cards with Correctness, Clarity, Speed, and Verdict.
export function VerdictScoreboard({
  leftModel,
  rightModel,
  mode,
  verdictProgress,
  showVerdict,
  isJudging,
}: {
  leftModel: DemoModelSpec;
  rightModel: DemoModelSpec;
  mode: DemoModeKey;
  verdictProgress: number;
  showVerdict: boolean;
  isJudging: boolean;
}) {
  const leftTotal =
    mode === "Coding"
      ? leftModel.codingScore
      : mode === "Reasoning"
        ? leftModel.reasoningScore
        : leftModel.standardScore;
  const rightTotal =
    mode === "Coding"
      ? rightModel.codingScore
      : mode === "Reasoning"
        ? rightModel.reasoningScore
        : rightModel.standardScore;

  const leftWins = leftTotal >= rightTotal;
  const winnerName = leftWins ? leftModel.name : rightModel.name;
  const loserName = leftWins ? rightModel.name : leftModel.name;
  const eloSwing = Math.max(6, Math.round(Math.abs(leftTotal - rightTotal) * 4.5));

  const rows = [
    { label: "Correctness", left: leftTotal, right: rightTotal },
    { label: "Clarity", left: leftModel.clarityScore, right: rightModel.clarityScore },
    { label: "Speed", left: leftModel.speedScore, right: rightModel.speedScore },
  ];

  return (
    <div
      data-hero-sync
      className="rounded-[16px] border border-slate-200/90 bg-white px-4 py-3 [[data-hero-theme=dark]_&]:border-[#1E2230] [[data-hero-theme=dark]_&]:bg-[#0F1117]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          {rows.map((row) => (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-semibold text-foreground">{row.label}</span>
                {showVerdict && (
                  <span className="font-mono text-[11px] font-medium text-foreground">
                    {(row.left * verdictProgress).toFixed(1)} /{" "}
                    {(row.right * verdictProgress).toFixed(1)}
                  </span>
                )}
              </div>
              <div className="space-y-1">
                <div className="h-[5px] overflow-hidden rounded-full bg-slate-100 [[data-hero-theme=dark]_&]:bg-[#1C2130]">
                  <div
                    className="h-full rounded-full bg-[#2E67FF] transition-[width] duration-200 ease-out"
                    style={{
                      width: showVerdict ? `${row.left * 10 * verdictProgress}%` : "0%",
                    }}
                  />
                </div>
                <div className="h-[5px] overflow-hidden rounded-full bg-slate-100 [[data-hero-theme=dark]_&]:bg-[#1C2130]">
                  <div
                    className="h-full rounded-full bg-[#F97316] transition-[width] duration-200 ease-out"
                    style={{
                      width: showVerdict ? `${row.right * 10 * verdictProgress}%` : "0%",
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="shrink-0 text-left sm:pl-4 sm:text-right">
          {showVerdict ? (
            <div>
              <p className="text-[13px] font-bold text-foreground">
                {winnerName} wins
              </p>
              <p className="font-mono text-[11px] text-muted-foreground">
                Elo +{Math.round(eloSwing * verdictProgress)}, {loserName} -
                {Math.round(eloSwing * verdictProgress)}
              </p>
            </div>
          ) : (
            <span className="text-[12px] font-medium text-muted-foreground">
              {isJudging ? "Judging..." : "Verdict pending"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
