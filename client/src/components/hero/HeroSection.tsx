import { useEffect, useState, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { useAppSelector } from "@/store/store";
import SkyGridDistortion from "./SkyGridDistortion";
import { resolveHeroVariant } from "./skyShaders";

interface HeroSectionProps {
  version?: number;
  children?: ReactNode;
  className?: string;
}

// Renders the Home hero container with a sticky 100dvh WebGL2 sky canvas and theme-synced foreground.
export function HeroSection({
  version = 9,
  children,
  className = "",
}: HeroSectionProps) {
  const variant = resolveHeroVariant(version);
  const theme = useAppSelector((state) => state.theme.mode);
  const reducedMotion = useReducedMotion();
  const [heroTheme, setHeroTheme] = useState<"light" | "dark">(theme);

  // Delays hero foreground theme switch so it morphs in sync with the 0.9s top-right shader wave.
  useEffect(() => {
    if (heroTheme === theme) return;
    const delayMs = reducedMotion ? 40 : 280;
    const timer = window.setTimeout(() => {
      setHeroTheme(theme);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [theme, heroTheme, reducedMotion]);

  return (
    <section
      data-hero-theme={heroTheme}
      className={`hero-theme-scope relative min-h-[100dvh] w-full overflow-x-clip ${className}`}
    >
      <div className="pointer-events-none sticky top-0 z-0 -mb-[100dvh] h-[100dvh] w-full">
        <SkyGridDistortion variant={variant} />
      </div>
      <div className="relative z-10 flex w-full flex-col">
        {children}
      </div>
    </section>
  );
}
