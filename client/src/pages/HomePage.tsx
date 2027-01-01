import { useSearchParams } from "react-router-dom";
import { HomeNavbar } from "@/components/analytics/HomeNavbar";
import { HeroContent } from "@/components/hero/HeroContent";
import { HeroMockup, type HeroMockupRevealVariant } from "@/components/hero/HeroMockup";
import { HeroSection } from "@/components/hero/HeroSection";

const REVEAL_VARIANTS = new Set<HeroMockupRevealVariant>([
  "generation",
  "ui",
  "scan",
  "analyze",
  "none",
]);

// Renders the Home route with the navbar, hero headline, and animated product mockup over the sky.
export function HomePage() {
  const [searchParams] = useSearchParams();
  const rawVersion = searchParams.get("v");
  const parsedVersion = rawVersion !== null ? Number(rawVersion) : undefined;
  const rawReveal = searchParams.get("reveal") as HeroMockupRevealVariant | null;
  const revealVariant = rawReveal && REVEAL_VARIANTS.has(rawReveal) ? rawReveal : undefined;

  return (
    <main className="min-h-[100dvh] w-full bg-background text-foreground">
      <HeroSection version={parsedVersion}>
        <HomeNavbar />
        <HeroContent />
        <HeroMockup revealVariant={revealVariant} />
      </HeroSection>
    </main>
  );
}
