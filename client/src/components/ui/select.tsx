import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface SelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  showCheckCircle?: boolean;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
  onOpenChange?: (open: boolean) => void;
}

interface MenuPosition {
  top: number;
  left: number;
  minWidth: number;
  maxHeight: number;
  placement: "bottom" | "top";
}

// Computes viewport-safe menu coordinates with automatic flipping above/below and horizontal clamping.
function computeMenuPosition(
  triggerEl: HTMLElement,
  compact: boolean
): MenuPosition {
  const rect = triggerEl.getBoundingClientRect();
  const gap = 6;
  const edgePad = 8;
  const spaceBelow = window.innerHeight - rect.bottom - edgePad;
  const spaceAbove = rect.top - edgePad;
  const preferTop = spaceBelow < 180 && spaceAbove > spaceBelow;
  const placement: "bottom" | "top" = preferTop ? "top" : "bottom";
  const maxHeight = Math.max(
    140,
    Math.min(280, (preferTop ? spaceAbove : spaceBelow) - gap)
  );
  const minWidth = Math.max(rect.width, compact ? 148 : 210);
  const maxLeft = Math.max(edgePad, window.innerWidth - minWidth - edgePad);
  const left = Math.min(Math.max(edgePad, rect.left), maxLeft);
  const top = preferTop ? rect.top - gap : rect.bottom + gap;

  return { top, left, minWidth, maxHeight, placement };
}

// Accessible single-select pill dropdown with smooth emil-design-eng open/close/press motion.
export function Select({
  value,
  onValueChange,
  options,
  placeholder = "Select option",
  ariaLabel,
  disabled = false,
  showCheckCircle = true,
  className,
  triggerClassName,
  menuClassName,
  onOpenChange,
}: SelectProps) {
  const [open, setOpen] = React.useState(false);
  const [closing, setClosing] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [menuPos, setMenuPos] = React.useState<MenuPosition | null>(null);

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const optionRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const closeTimerRef = React.useRef<number | null>(null);
  const typeBufferRef = React.useRef("");
  const typeTimerRef = React.useRef<number | null>(null);
  const listboxId = React.useId();

  const selectedIndex = React.useMemo(
    () => options.findIndex((opt) => opt.value === value),
    [options, value]
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  // Opens the menu, calculates viewport-safe placement, and highlights the current selection.
  const openMenu = React.useCallback(
    (initialIdx?: number) => {
      if (disabled || options.length === 0) return;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (triggerRef.current) {
        setMenuPos(computeMenuPosition(triggerRef.current, !showCheckCircle));
      }
      const fallbackIdx = selectedIndex >= 0 ? selectedIndex : 0;
      setActiveIndex(initialIdx ?? fallbackIdx);
      setClosing(false);
      setOpen(true);
    },
    [disabled, options.length, selectedIndex, showCheckCircle]
  );

  // Closes the menu with its exit animation and optionally restores focus to the trigger.
  const closeMenu = React.useCallback((restoreFocus = true) => {
    setClosing(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
      closeTimerRef.current = null;
    }, 150);

    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  // Commits a selected option and closes the menu.
  const commitOption = React.useCallback(
    (opt: SelectOption) => {
      if (opt.disabled) return;
      onValueChange(opt.value);
      closeMenu(true);
    },
    [onValueChange, closeMenu]
  );

  React.useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  // Keeps menu coordinates aligned on window resize/scroll while open.
  React.useEffect(() => {
    if (!open) return;
    function syncPosition() {
      if (triggerRef.current) {
        setMenuPos(computeMenuPosition(triggerRef.current, !showCheckCircle));
      }
    }
    window.addEventListener("resize", syncPosition);
    window.addEventListener("scroll", syncPosition, true);
    return () => {
      window.removeEventListener("resize", syncPosition);
      window.removeEventListener("scroll", syncPosition, true);
    };
  }, [open, showCheckCircle]);

  // Closes on outside click/tap without stealing focus when clicking elsewhere.
  React.useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open, closeMenu]);

  // Focuses the listbox and scrolls the active option into view when opened.
  React.useEffect(() => {
    if (!open || closing) return;
    const activeEl = optionRefs.current[activeIndex];
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [open, closing, activeIndex]);

  React.useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (typeTimerRef.current !== null) window.clearTimeout(typeTimerRef.current);
    };
  }, []);

  // Finds the next enabled option index in the requested direction.
  function findNextEnabledIndex(start: number, step: 1 | -1): number {
    if (options.length === 0) return 0;
    for (let i = 1; i <= options.length; i++) {
      const candidate = (start + i * step + options.length) % options.length;
      if (!options[candidate]?.disabled) return candidate;
    }
    return start;
  }

  // Handles keyboard navigation, selection, Escape, and type-ahead search on the trigger/listbox.
  function handleKeyDown(event: React.KeyboardEvent) {
    if (disabled) return;

    if (!open) {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu(true);
      return;
    }

    if (event.key === "Tab") {
      closeMenu(false);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => findNextEnabledIndex(prev, 1));
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => findNextEnabledIndex(prev, -1));
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      const first = options.findIndex((o) => !o.disabled);
      if (first >= 0) setActiveIndex(first);
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i]?.disabled) {
          setActiveIndex(i);
          break;
        }
      }
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const opt = options[activeIndex];
      if (opt) commitOption(opt);
      return;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (typeTimerRef.current !== null) window.clearTimeout(typeTimerRef.current);
      typeBufferRef.current += event.key.toLowerCase();
      typeTimerRef.current = window.setTimeout(() => {
        typeBufferRef.current = "";
      }, 500);

      const query = typeBufferRef.current;
      const matchIdx = options.findIndex(
        (opt) => !opt.disabled && opt.label.toLowerCase().startsWith(query)
      );
      if (matchIdx >= 0) {
        setActiveIndex(matchIdx);
      }
    }
  }

  return (
    <div className={cn("relative inline-block", className)}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open && !closing}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-activedescendant={
          open ? `${listboxId}-opt-${activeIndex}` : undefined
        }
        disabled={disabled}
        onClick={() => {
          if (open && !closing) {
            closeMenu(true);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          "ui-select-trigger inline-flex h-8.5 cursor-pointer items-center justify-between gap-2 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 dark:shadow-[0_1px_2px_rgb(0_0_0/0.3)]",
          triggerClassName
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selectedOption?.icon && (
            <span className="shrink-0">{selectedOption.icon}</span>
          )}
          <span
            className={cn(
              "truncate",
              !selectedOption && "text-muted-foreground"
            )}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronsUpDown
          className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            data-lenis-prevent
            data-state={closing ? "closed" : "open"}
            onKeyDown={handleKeyDown}
            style={{
              position: "fixed",
              top: menuPos.placement === "bottom" ? menuPos.top : undefined,
              bottom:
                menuPos.placement === "top"
                  ? window.innerHeight - menuPos.top
                  : undefined,
              left: menuPos.left,
              minWidth: menuPos.minWidth,
              maxWidth: "calc(100vw - 16px)",
              maxHeight: menuPos.maxHeight,
              transformOrigin:
                menuPos.placement === "top" ? "bottom left" : "top left",
            }}
            className={cn(
              "ui-select-menu z-50 overflow-y-auto rounded-[var(--radius-panel)] border border-border bg-popover p-1 text-popover-foreground shadow-[0_12px_32px_-6px_rgb(15_23_42/0.14)] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden dark:shadow-[0_16px_40px_-6px_rgb(0_0_0/0.6)]",
              menuClassName
            )}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={opt.value}
                  id={`${listboxId}-opt-${idx}`}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => commitOption(opt)}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-row)] px-2.5 py-2 text-left text-xs transition-colors duration-100 focus:outline-none disabled:pointer-events-none disabled:opacity-45",
                    isActive ? "bg-muted text-foreground" : "text-foreground/90"
                  )}
                >
                  {showCheckCircle && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors",
                        isSelected
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-transparent"
                      )}
                    >
                      {isSelected && <Check className="h-2.5 w-2.5 stroke-[2.75]" />}
                    </span>
                  )}

                  {opt.icon && <span className="shrink-0">{opt.icon}</span>}

                  <span className="min-w-0 flex-1 truncate font-medium">
                    {opt.label}
                  </span>

                  {!showCheckCircle && isSelected && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-foreground"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
