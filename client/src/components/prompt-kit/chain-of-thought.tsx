import React, { createContext, useContext, useState } from "react";
import { ChevronDown, Circle } from "lucide-react";
import { cn } from "@/lib/utils";

interface StepContextValue {
  isOpen: boolean;
  isActive: boolean;
  isLast: boolean;
  toggle: () => void;
}

const StepContext = createContext<StepContextValue>({
  isOpen: false,
  isActive: false,
  isLast: true,
  toggle: () => { },
});

/**
 * Renders a vertical Chain of Thought container for AI reasoning and coding progress steps.
 */
export function ChainOfThought({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const validSteps = React.Children.toArray(children).filter((child) =>
    React.isValidElement<{ isLast?: boolean }>(child)
  );

  const enhancedChildren = validSteps.map((child, idx) => {
    const isLastStep = idx === validSteps.length - 1;
    if (child.props.isLast !== undefined) return child;
    return React.cloneElement(child, { isLast: isLastStep });
  });

  return <div className={cn("space-y-0.5 overflow-visible", className)}>{enhancedChildren}</div>;
}

/**
 * Renders a single collapsible step inside a Chain of Thought sequence (open by default).
 */
export function ChainOfThoughtStep({
  children,
  defaultOpen = true,
  isActive = false,
  isLast = true,
  style,
  className,
}: {
  children: React.ReactNode;
  defaultOpen?: boolean;
  isActive?: boolean;
  isLast?: boolean;
  style?: React.CSSProperties;
  className?: string;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <StepContext.Provider
      value={{
        isOpen,
        isActive,
        isLast,
        toggle: () => setIsOpen((prev) => !prev),
      }}
    >
      <div
        style={style}
        className={cn("group relative overflow-visible cot-step-enter", className)}
        data-state={isOpen ? "open" : "closed"}
      >
        {!isLast && (
          <span
            aria-hidden="true"
            className={cn(
              "cot-rail-line pointer-events-none absolute left-[13.5px] top-[20px] bottom-[-8px] w-px transition-colors duration-150",
              isActive ? "bg-primary/45" : "bg-border/80"
            )}
          />
        )}
        {children}
      </div>
    </StepContext.Provider>
  );
}

/**
 * Renders the clickable trigger row for a Chain of Thought step with optional left icon and active shimmer.
 */
export function ChainOfThoughtTrigger({
  children,
  leftIcon,
  className,
}: {
  children: React.ReactNode;
  leftIcon?: React.ReactNode;
  className?: string;
}) {
  const { isOpen, isActive, toggle } = useContext(StepContext);

  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={isOpen}
      className={cn(
        "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-[13px] font-medium transition-colors duration-150 hover:bg-muted/40",
        isActive || isOpen
          ? "text-foreground"
          : "text-foreground/85 hover:text-foreground",
        className
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span
          className={cn(
            "relative flex h-4 w-4 shrink-0 items-center justify-center transition-colors duration-150",
            isActive ? "text-primary" : "text-foreground/65"
          )}
        >
          {leftIcon ?? (
            <Circle
              className={cn(
                "h-2 w-2 fill-current",
                isActive && "animate-pulse"
              )}
            />
          )}
        </span>
        <span className={cn("truncate", isActive && "cot-shimmer-text")}>
          {children}
        </span>
      </span>
      <ChevronDown
        className={cn(
          "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-150 ease-out",
          isOpen ? "rotate-180" : "rotate-0"
        )}
      />
    </button>
  );
}

/**
 * Renders the collapsible body content of a Chain of Thought step with smooth asymmetric height transition.
 */
export function ChainOfThoughtContent({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const indexedChildren = React.Children.map(children, (child, idx) => {
    if (!React.isValidElement<{ index?: number }>(child)) return child;
    if (child.props.index !== undefined) return child;
    return React.cloneElement(child, { index: idx });
  });

  return (
    <div className="cot-accordion-grid">
      <div className={cn("cot-accordion-inner flex pb-1.5", className)}>
        <div className="w-4 shrink-0 overflow-visible pl-1.5" />
        <div className="min-w-0 flex-1 space-y-1 pl-2.5 pt-0.5">
          {indexedChildren}
        </div>
      </div>
    </div>
  );
}

/**
 * Renders a single item line inside ChainOfThoughtContent with overflow clipping and a seamless double-layer clip-path loop while expanded.
 */
export function ChainOfThoughtItem({
  children,
  className,
  index = 0,
}: {
  children: React.ReactNode;
  className?: string;
  index?: number;
}) {
  const { isOpen } = useContext(StepContext);

  return (
    <div className="relative overflow-hidden">
      <div
        style={
          isOpen
            ? ({ "--cot-line-index": index } as React.CSSProperties)
            : undefined
        }
        className={cn(
          "relative z-10 text-[12px] leading-snug text-muted-foreground/75",
          isOpen && "cot-line-loop",
          className
        )}
      >
        {children}
      </div>
      {isOpen && (
        <div
          aria-hidden="true"
          style={{ "--cot-line-index": index } as React.CSSProperties}
          className={cn(
            "pointer-events-none select-none absolute inset-0 text-[12px] leading-snug text-muted-foreground/45 cot-line-ghost-loop",
            className
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}
