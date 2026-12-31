import { cn } from "@/lib/utils";

interface CodeArenaLogoProps {
  inverted?: boolean;
  className?: string;
}

const REBUTTAL_MARK_PATH =
  "M11.1 1.24L12.9 1.24Q13.84 7.57 18.97 3.75L20.25 5.03Q16.43 10.16 22.76 11.1L22.76 12.9Q16.43 13.84 20.25 18.97L18.97 20.25Q13.84 16.43 12.9 22.76L11.1 22.76Q10.16 16.43 5.03 20.25L3.75 18.97Q7.57 13.84 1.24 12.9L1.24 11.1Q7.57 10.16 3.75 5.03L5.03 3.75Q10.16 7.57 11.1 1.24Z M12 5.6L13.57 8.21L16.53 7.47L15.79 10.43L18.4 12L15.79 13.57L16.53 16.53L13.57 15.79L12 18.4L10.43 15.79L7.47 16.53L8.21 13.57L5.6 12L8.21 10.43L7.47 7.47L10.43 8.21Z";

// Renders the REBUTTAL sunburst emblem and wordmark for light, dark, or hero sky backgrounds.
export function CodeArenaLogo({
  inverted = false,
  className,
}: CodeArenaLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(
          "shrink-0",
          inverted && "drop-shadow-[0_1px_4px_rgba(6,12,34,0.35)]"
        )}
      >
        <path
          d={REBUTTAL_MARK_PATH}
          fill="#FF6B4A"
          fillRule="evenodd"
          clipRule="evenodd"
        />
      </svg>
      <span
        className={cn(
          "font-heading text-[17px] font-semibold tracking-[0.06em]",
          inverted
            ? "text-white drop-shadow-[0_1px_2px_rgba(6,12,34,0.45)]"
            : "text-foreground"
        )}
      >
        REBUTTAL
      </span>
    </div>
  );
}
