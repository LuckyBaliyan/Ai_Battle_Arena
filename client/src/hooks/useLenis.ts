import { useEffect } from "react";
import Lenis from "lenis";

// Initializes a global Lenis smooth-scroll instance when enabled and cleans it up on unmount or toggle.
export function useLenis(enabled = true): void {
  useEffect(() => {
    if (!enabled) return;

    const lenis = new Lenis({
      duration: 1.05,
      smoothWheel: true,
    });

    let rafId = 0;
    // Advances the Lenis animation loop on each browser animation frame.
    function raf(time: number) {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    }

    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [enabled]);
}
