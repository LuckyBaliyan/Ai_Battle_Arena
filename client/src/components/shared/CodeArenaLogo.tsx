import { cn } from "@/lib/utils";

interface CodeArenaLogoProps {
  inverted?: boolean;
  className?: string;
}

// Renders the geometric AI Battle Arena emblem and Roobert wordmark for light, dark, or horizon backgrounds.
export function CodeArenaLogo({
  inverted = false,
  className,
}: CodeArenaLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <div
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-lg border",
          inverted
            ? "border-white/20 bg-primary text-white"
            : "border-primary/25 bg-primary text-primary-foreground"
        )}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M8.5 7L3.5 12L8.5 17"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 7L20.5 12L15.5 17"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M13.5 5.5L10.5 18.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span
        className={cn(
          "font-heading text-base font-bold tracking-tight",
          inverted ? "text-white" : "text-foreground"
        )}
      >
        AI Battle Arena
      </span>
    </div>
  );
}
