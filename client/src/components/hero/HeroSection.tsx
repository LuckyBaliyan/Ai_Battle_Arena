import type { ReactNode } from "react";
import SkyGridDistortion from "./SkyGridDistortion";
import { resolveHeroVariant } from "./skyShaders";

interface HeroSectionProps {
  version?: number;
  children?: ReactNode;
  className?: string;
}

// Renders a full-viewport (100dvh) hero container with one WebGL2 sky canvas behind optional content.
export function HeroSection({
  version = 9,
  children,
  className = "",
}: HeroSectionProps) {
  const variant = resolveHeroVariant(version);

  return (
    <section
      className={`relative h-[100dvh] w-full overflow-hidden ${className}`}
    >
      <div className="pointer-events-none absolute inset-0 z-0">
        <SkyGridDistortion variant={variant} />
      </div>
      <div className="relative z-10 flex h-full w-full flex-col">
        {children}
      </div>
    </section>
  );
}
