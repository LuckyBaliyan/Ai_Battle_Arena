export interface GenerateOptions {
  variant?:
    | "ui"
    | "generation"
    | "text"
    | "small-text"
    | "image"
    | "auto"
    | "transform"
    | "scan"
    | "analyze";
  mode?: "skeleton" | "skeleton-texts";
  delay?: number;
  duration?: number;
  fade?: number;
  to?: HTMLElement;
}

export interface GenerateRun {
  finished: Promise<void>;
  cancel: () => void;
}

export function generate(
  el: HTMLElement,
  options?: GenerateOptions,
): GenerateRun;
