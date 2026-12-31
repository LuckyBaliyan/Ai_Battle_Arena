import { useSearchParams } from "react-router-dom";
import { HomeNavbar } from "@/components/analytics/HomeNavbar";
import { HeroContent } from "@/components/hero/HeroContent";
import { HeroSection } from "@/components/hero/HeroSection";

// Renders the 100dvh Home route with the Home-only navbar and hero content over the sky background.
export function HomePage() {
  const [searchParams] = useSearchParams();
  const rawVersion = searchParams.get("v");
  const parsedVersion = rawVersion !== null ? Number(rawVersion) : undefined;

  return (
    <main className="min-h-[100dvh] w-full bg-background text-foreground">
      <HeroSection version={parsedVersion}>
        <HomeNavbar />
        <HeroContent />
      </HeroSection>
    </main>
  );
}
