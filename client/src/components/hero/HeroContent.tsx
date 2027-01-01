import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Claude, Cohere, Gemini, Mistral, OpenAI, Qwen } from "@lobehub/icons";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Code2, GitBranch, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppSelector } from "@/store/store";
import { HeroPill } from "./HeroPill";

const LOGO_STYLE = { width: "0.8em", height: "0.8em" };

const LEFT_MODELS = [
  {
    key: "gemini",
    label: "Gemini",
    icon: <Gemini.Color size="0.8em" style={LOGO_STYLE} />,
  },
  {
    key: "cohere",
    label: "Cohere",
    icon: <Cohere.Color size="0.8em" style={LOGO_STYLE} />,
  },
  {
    key: "qwen",
    label: "Qwen",
    icon: <Qwen.Color size="0.8em" style={LOGO_STYLE} />,
  },
] as const;

const RIGHT_MODELS = [
  {
    key: "claude",
    label: "Claude",
    icon: <Claude.Color size="0.8em" style={LOGO_STYLE} />,
  },
  {
    key: "mistral",
    label: "Mistral",
    icon: <Mistral.Color size="0.8em" style={LOGO_STYLE} />,
  },
  {
    key: "gpt",
    label: "GPT",
    icon: <OpenAI size="0.8em" style={{ ...LOGO_STYLE, color: "#0B1020" }} />,
  },
] as const;

const TASKS = [
  {
    key: "code",
    label: "code",
    icon: <Code2 className="h-[0.8em] w-[0.8em] text-[#0B1020]" strokeWidth={2.2} />,
  },
  {
    key: "logic",
    label: "logic",
    icon: <GitBranch className="h-[0.8em] w-[0.8em] text-[#0B1020]" strokeWidth={2.2} />,
  },
  {
    key: "prompts",
    label: "prompts",
    icon: (
      <MessageSquareText
        className="h-[0.8em] w-[0.8em] text-[#0B1020]"
        strokeWidth={2.2}
      />
    ),
  },
] as const;

// Renders the centered 2-line hero headline, subheading, and CTA directly over the sky background.
export function HeroContent() {
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const reducedMotion = useReducedMotion();

  const [leftIdx, setLeftIdx] = useState(0);
  const [rightIdx, setRightIdx] = useState(0);
  const [taskIdx, setTaskIdx] = useState(0);
  const [slot, setSlot] = useState<0 | 1 | 2>(0);

  // Advances one pill every 2s in left -> right -> task order unless reduced motion is active.
  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => {
      if (slot === 0) {
        setLeftIdx((i) => (i + 1) % LEFT_MODELS.length);
      } else if (slot === 1) {
        setRightIdx((i) => (i + 1) % RIGHT_MODELS.length);
      } else {
        setTaskIdx((i) => (i + 1) % TASKS.length);
      }
      setSlot((s) => ((s + 1) % 3) as 0 | 1 | 2);
    }, 2000);
    return () => window.clearInterval(id);
  }, [reducedMotion, slot]);

  const left = LEFT_MODELS[leftIdx]!;
  const right = RIGHT_MODELS[rightIdx]!;
  const task = TASKS[taskIdx]!;

  const revealTransition = (delay: number) =>
    reducedMotion
      ? { duration: 0 }
      : { duration: 0.45, delay, ease: [0.23, 1, 0.32, 1] as const };

  return (
    <div className="flex flex-col items-center px-4 pt-[clamp(2rem,8vh,5rem)] text-center sm:px-6">
      <LayoutGroup>
        <motion.h1
          data-hero-sync
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={revealTransition(0)}
          className="w-full max-w-full font-heading text-[clamp(2.25rem,4.4vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-[var(--hero-headline)] md:max-w-[64vw]"
        >
          <span className="flex flex-wrap items-center justify-center gap-x-[0.22em] gap-y-1.5 md:flex-nowrap md:whitespace-nowrap">
            <span>Pit</span>
            <HeroPill itemKey={left.key} label={left.label} icon={left.icon} />
            <span>against</span>
            <HeroPill itemKey={right.key} label={right.label} icon={right.icon} />
          </span>
          <span className="mt-[0.06em] flex flex-wrap items-center justify-center gap-x-[0.22em] gap-y-1.5 md:flex-nowrap md:whitespace-nowrap">
            <span>to solve your hardest</span>
            <span className="inline-flex items-baseline">
              <HeroPill itemKey={task.key} label={task.label} icon={task.icon} />
              <span>.</span>
            </span>
          </span>
        </motion.h1>
      </LayoutGroup>

      <motion.p
        data-hero-sync
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={revealTransition(0.08)}
        className="mt-5 max-w-xl text-[15px] italic font-medium leading-[1.45] tracking-[-0.01em] text-[var(--hero-subhead)] sm:text-[17px] md:whitespace-nowrap"
      >
        One prompt, two models. An AI judge{" "}
        <span
          data-hero-sync
          className="relative inline-block px-1.5 font-semibold text-[var(--hero-headline)]"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 220 36"
            preserveAspectRatio="none"
            className="pointer-events-none absolute -inset-x-1 -inset-y-0.5 -z-10 h-[calc(100%+4px)] w-[calc(100%+8px)] text-[#FF6B4A] dark:text-[#FF6B4A]"
          >
            <path
              d="M6 12C48 7 132 5 212 9C217 9.3 219 15 215 22C212 27 204 29 190 29C126 30 58 32 10 28C3 27.3 1 20 6 12Z"
              fill="currentColor"
              fillOpacity="0.68"
            />
            <path
              d="M12 17C64 13 148 11 206 14C211 14.3 212 21 207 26C146 28 74 30 16 26C10 25.5 8 20 12 17Z"
              fill="currentColor"
              fillOpacity="0.38"
            />
          </svg>
          picks the winner
        </span>
        .
      </motion.p>

      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={revealTransition(0.16)}
      >
        <Button
          type="button"
          variant="normal"
          size="lg"
          onClick={() => navigate(user ? "/arena" : "/auth")}
          className="mt-6 h-12 gap-2 rounded-full px-7 text-[15px]"
        >
          <span>Start a battle</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </motion.div>
    </div>
  );
}
