import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ButtonAsyncStatus = "idle" | "loading" | "success" | "error";

export const buttonVariants = cva(
  "btn-surface relative inline-flex items-center justify-center whitespace-nowrap rounded-xl text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none",
  {
    variants: {
      variant: {
        normal: "btn-surface-normal",
        destructive: "btn-surface-destructive",
        // Secondary / outline surface matching our card depth & press feedback.
        default: "btn-surface-normal",
        secondary: "btn-surface-secondary",
        outline: "btn-surface-secondary",
        ghost: "btn-surface-ghost",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-lg px-3 text-xs",
        lg: "h-11 rounded-xl px-6",
        icon: "h-9 w-9 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "normal",
      size: "default",
    },
  }
);

const RADIAL_SPOKES = Array.from({ length: 12 }, (_, idx) => idx);

// Renders a centered 12-spoke radial spinner matching the button's current text color.
export function RadialSpinner({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("btn-radial-spinner h-4 w-4 shrink-0", className)}
      aria-hidden="true"
    >
      {RADIAL_SPOKES.map((idx) => (
        <line
          key={idx}
          x1="12"
          y1="3.5"
          x2="12"
          y2="7"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          opacity={(idx + 1) / 12}
          transform={`rotate(${idx * 30} 12 12)`}
        />
      ))}
    </svg>
  );
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  status?: ButtonAsyncStatus;
  successText?: string;
  errorText?: string;
  resetDelayMs?: number;
}

// Renders the shared Button with surface depth, press scale, and real-promise async feedback.
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      children,
      onClick,
      status: controlledStatus,
      successText = "Success",
      errorText = "Error",
      resetDelayMs = 1500,
      disabled,
      ...props
    },
    ref
  ) => {
    const [internalStatus, setInternalStatus] =
      React.useState<ButtonAsyncStatus>("idle");
    const [measuredWidth, setMeasuredWidth] = React.useState<number | null>(
      null
    );
    const measureRef = React.useRef<HTMLSpanElement>(null);
    const resetTimerRef = React.useRef<number | null>(null);
    const mountedRef = React.useRef(true);
    const [animateIdle, setAnimateIdle] = React.useState(false);

    const activeStatus = controlledStatus ?? internalStatus;
    const isLoading = activeStatus === "loading";

    // Clears any pending status reset timer on unmount.
    React.useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        if (resetTimerRef.current !== null) {
          window.clearTimeout(resetTimerRef.current);
        }
      };
    }, []);

    // Measures the active state's inner width so width transitions smoothly between states.
    React.useLayoutEffect(() => {
      const el = measureRef.current;
      if (!el) return;
      setMeasuredWidth(Math.ceil(el.getBoundingClientRect().width));
    }, [activeStatus, children, successText, errorText]);

    // Handles click events, driving loading/success/error states when onClick returns a Promise.
    function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
      if (disabled || isLoading || !onClick) return;
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }

      const result: unknown = onClick(event);
      if (
        result &&
        typeof (result as Promise<unknown>).then === "function" &&
        controlledStatus === undefined
      ) {
        setAnimateIdle(true);
        setInternalStatus("loading");
        Promise.resolve(result)
          .then(() => {
            if (!mountedRef.current) return;
            setInternalStatus("success");
          })
          .catch(() => {
            if (!mountedRef.current) return;
            setInternalStatus("error");
          })
          .finally(() => {
            if (!mountedRef.current) return;
            resetTimerRef.current = window.setTimeout(() => {
              if (mountedRef.current) {
                setInternalStatus("idle");
              }
            }, resetDelayMs);
          });
      }
    }

    // Selects the visible inner content for the active button state.
    function renderStateContent() {
      if (activeStatus === "loading") {
        return (
          <span
            key="loading"
            className="btn-state-enter inline-flex items-center justify-center"
          >
            <RadialSpinner />
          </span>
        );
      }
      if (activeStatus === "success") {
        return (
          <span
            key="success"
            className="btn-state-enter inline-flex items-center justify-center gap-1.5"
          >
            <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.5]" />
            <span>{successText}</span>
          </span>
        );
      }
      if (activeStatus === "error") {
        return (
          <span
            key="error"
            className="btn-state-enter inline-flex items-center justify-center gap-1.5"
          >
            <X className="h-3.5 w-3.5 shrink-0 stroke-[2.5]" />
            <span>{errorText}</span>
          </span>
        );
      }
      return (
        <span
          key="idle"
          className={cn(
            "inline-flex items-center justify-center gap-2",
            animateIdle && "btn-state-enter"
          )}
        >
          {children}
        </span>
      );
    }

    const announcement =
      activeStatus === "loading"
        ? "Loading"
        : activeStatus === "success"
          ? successText
          : activeStatus === "error"
            ? errorText
            : "";

    return (
      <button
        ref={ref}
        disabled={disabled}
        aria-busy={isLoading || undefined}
        onClick={handleClick}
        className={cn(
          buttonVariants({ variant, size, className }),
          isLoading && "cursor-wait"
        )}
        {...props}
      >
        <span
          className="btn-width-track inline-flex items-center justify-center overflow-hidden"
          style={
            measuredWidth !== null && size !== "icon"
              ? { width: `${measuredWidth}px` }
              : undefined
          }
        >
          <span
            ref={measureRef}
            className="inline-flex items-center justify-center"
          >
            {renderStateContent()}
          </span>
        </span>
        <span className="sr-only" aria-live="polite">
          {announcement}
        </span>
      </button>
    );
  }
);
Button.displayName = "Button";
