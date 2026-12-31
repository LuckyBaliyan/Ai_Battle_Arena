import { useEffect } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { cn } from "@/lib/utils";

export interface CopyCheckProps {
  copied?: boolean;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

const MORPH = { type: "spring" as const, duration: 0.45, bounce: 0 };

// Morphs smoothly between the stacked copy squares and a drawn checkmark.
export function CopyCheck({
  copied = false,
  size = 24,
  strokeWidth = 1.5,
  className,
}: CopyCheckProps) {
  const progress = useMotionValue(copied ? 1 : 0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const target = copied ? 1 : 0;
    if (progress.get() === target && !progress.isAnimating()) return;
    const controls = animate(
      progress,
      target,
      reducedMotion ? { duration: 0 } : MORPH,
    );
    return () => controls.stop();
  }, [copied, progress, reducedMotion]);

  const copyOpacity = useTransform(progress, [0, 0.35], [1, 0]);
  const copyScale = useTransform(progress, [0, 0.4], [1, 0.85]);
  const checkLength = useTransform(progress, [0.25, 1], [0, 1]);
  const checkOpacity = useTransform(progress, [0.2, 0.45], [0, 1]);

  return (
    <svg
      data-slot="morphing-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <motion.g
        style={{
          opacity: copyOpacity,
          scale: copyScale,
          transformOrigin: "12px 12px",
        }}
      >
        <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
      </motion.g>
      <motion.path
        d="M5 13l4 4L19 7"
        style={{
          pathLength: checkLength,
          opacity: checkOpacity,
        }}
      />
    </svg>
  );
}
