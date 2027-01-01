import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

interface HeroPillProps {
  itemKey: string;
  label: string;
  icon: ReactNode;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

// Renders a flat translucent-white inline pill whose inner content blur-swaps on change.
export function HeroPill({ itemKey, label, icon }: HeroPillProps) {
  const reducedMotion = useReducedMotion();

  const transition = reducedMotion
    ? { duration: 0 }
    : { duration: 0.3, ease: EASE_OUT };

  return (
    <motion.span
      layout
      data-hero-sync
      transition={{ layout: transition }}
      className="inline-flex h-[1.15em] max-h-[1.15em] max-w-full shrink-0 items-center overflow-hidden rounded-full bg-[var(--hero-pill-bg)] px-[0.2em] align-middle leading-none text-[#0B1020]"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={itemKey}
          initial={
            reducedMotion
              ? { opacity: 1 }
              : { opacity: 0, y: 12, filter: "blur(5px)" }
          }
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={
            reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, y: -12, filter: "blur(5px)" }
          }
          transition={transition}
          className="inline-flex items-center gap-[0.15em] whitespace-nowrap leading-none"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-[0.8em] w-[0.8em] shrink-0 items-center justify-center"
          >
            {icon}
          </span>
          <span>{label}</span>
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}
