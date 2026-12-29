import * as React from "react";
import { cn } from "@/lib/utils";

// Renders a pulsing placeholder skeleton block during loading states.
export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-xl bg-border/60", className)}
      {...props}
    />
  );
}

interface SkeletonRevealProps {
  loading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

// Overlaps skeleton and content in the same grid cell and crossfades with a blur-to-sharp reveal when data loads.
export function SkeletonReveal({
  loading,
  skeleton,
  children,
  className,
}: SkeletonRevealProps) {
  // If data is already available on mount (cached), start settled with no reveal replay.
  const [settled, setSettled] = React.useState(() => !loading);
  const [prevLoading, setPrevLoading] = React.useState(loading);
  const timerRef = React.useRef<number | null>(null);

  if (loading !== prevLoading) {
    setPrevLoading(loading);
    if (loading && settled) {
      setSettled(false);
    }
  }

  React.useEffect(() => {
    if (loading || settled) return;
    timerRef.current = window.setTimeout(() => {
      setSettled(true);
    }, 380);
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [loading, settled]);

  if (settled) {
    return <div className={className}>{children}</div>;
  }

  const isRevealing = !loading;

  return (
    <div className={cn("skeleton-reveal-grid", className)}>
      {isRevealing && (
        <div
          className="skeleton-reveal-layer skeleton-reveal-content"
          data-state="revealing"
        >
          {children}
        </div>
      )}

      <div
        aria-hidden="true"
        className="skeleton-reveal-layer skeleton-reveal-skeleton"
        data-state={isRevealing ? "exiting" : "visible"}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget && isRevealing) {
            if (timerRef.current !== null) {
              window.clearTimeout(timerRef.current);
            }
            setSettled(true);
          }
        }}
      >
        {skeleton}
      </div>
    </div>
  );
}
