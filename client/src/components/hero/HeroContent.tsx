import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Claude, Cohere, Gemini, Mistral, OpenAI, Qwen } from "@lobehub/icons";
import { LayoutGroup, useReducedMotion } from "motion/react";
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

  return (
    <div className="flex flex-1 flex-col items-center px-4 pt-[14vh] text-center sm:px-6">
      <LayoutGroup>
        <h1 className="w-full max-w-full font-heading text-[clamp(2.25rem,4.4vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-[#0B1020] dark:text-white md:max-w-[64vw]">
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
        </h1>
      </LayoutGroup>

      <p className="mt-4 text-[15px] leading-relaxed text-[#0B1020]/70 dark:text-white/75 sm:text-[16px] md:whitespace-nowrap">
        One prompt, two models. An AI judge picks the winner.
      </p>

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
    </div>
  );
}
