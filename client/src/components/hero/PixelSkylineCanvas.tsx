import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

// Normalized skyline profile points (x: 0..1, heightRatio: 0..1) high on left, tapering to right.
const PROFILE_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0.0, 0.82],
  [0.08, 0.86],
  [0.14, 0.74],
  [0.2, 0.64],
  [0.26, 0.78],
  [0.32, 0.46],
  [0.38, 0.26],
  [0.48, 0.16],
  [0.62, 0.14],
  [0.78, 0.12],
  [0.9, 0.08],
  [0.97, 0.04],
  [1.0, 0.015],
];

// Interpolates the skyline height ratio at normalized x in [0, 1].
function sampleProfile(x: number): number {
  for (let i = 0; i < PROFILE_POINTS.length - 1; i++) {
    const [x0, y0] = PROFILE_POINTS[i]!;
    const [x1, y1] = PROFILE_POINTS[i + 1]!;
    if (x >= x0 && x <= x1) {
      const t = (x - x0) / Math.max(0.0001, x1 - x0);
      const smooth = t * t * (3 - 2 * t);
      return y0 + (y1 - y0) * smooth;
    }
  }
  return 0;
}

// Renders the dithered pixel skyline across the bottom of the demo window on a seamless 8s 12fps loop.
export function PixelSkylineCanvas({ isDark }: { isDark: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotion = useReducedMotion() ?? false;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let inView = true;
    let rafId = 0;
    let lastDraw = 0;
    const startTime = performance.now();

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = Boolean(entry?.isIntersecting);
      },
      { threshold: 0.05 },
    );
    observer.observe(canvas);

    const drawFrame = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      ctx.clearRect(0, 0, width, height);

      const cell = 4;
      const cols = Math.ceil(width / cell) + 1;
      const rows = Math.ceil(height / cell) + 1;
      const phase = reducedMotion ? 0 : (((now - startTime) % 8000) / 8000) * Math.PI * 2;

      ctx.fillStyle = isDark ? "rgba(37, 99, 235, 0.56)" : "rgba(32, 74, 210, 0.54)";

      for (let r = 0; r < rows; r++) {
        const yNorm = 1 - r / Math.max(1, rows - 1); // 0 at bottom, 1 at top
        for (let c = 0; c < cols; c++) {
          const xNorm = c / Math.max(1, cols - 1);
          const baseH = sampleProfile(xNorm);
          if (baseH <= 0.01) continue;

          // Seamless right-to-left traveling ripple wave over 8s loop
          const ripple = Math.sin(xNorm * Math.PI * 4 + phase) * 0.045;
          const surfaceH = Math.max(0, baseH + ripple);

          if (yNorm > surfaceH) continue;

          const depth = 1 - yNorm / Math.max(0.05, surfaceH);
          const density = Math.min(1, Math.max(0, depth * 1.15));
          const threshold = (BAYER_4X4[r % 4]![c % 4]! + 0.5) / 16;

          if (density > threshold) {
            ctx.fillRect(c * cell, r * cell, cell - 1, cell - 1);
          }
        }
      }
    };

    const tick = (now: number) => {
      if (!inView || document.hidden) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      if (now - lastDraw >= 83) {
        lastDraw = now;
        drawFrame(now);
      }
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    drawFrame(performance.now());
    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    const onResize = () => drawFrame(performance.now());
    window.addEventListener("resize", onResize);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isDark, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[230px] w-full"
    />
  );
}
