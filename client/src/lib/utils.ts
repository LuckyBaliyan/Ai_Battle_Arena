import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Merges Tailwind CSS class names cleanly while resolving conflicting utility classes.
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

// Formats a nullable numeric value as a percentage string with fixed decimals or an em-dash fallback.
export function formatPercent(value: number | null | undefined, isFraction = true, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  const scaled = isFraction ? value * 100 : value;
  return `${scaled.toFixed(decimals)}%`;
}

// Formats a nullable numeric value with fixed decimals or returns an em-dash fallback.
export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return decimals > 0 ? value.toFixed(decimals) : Math.round(value).toLocaleString();
}

// Formats a point delta cleanly to at most 1 decimal place, eliminating IEEE-754 float noise.
export function formatDeltaPts(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

// Formats a nullable millisecond duration into a readable ms string or em-dash fallback.
export function formatMs(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return `${Math.round(value).toLocaleString()} ms`;
}

// Formats an ISO timestamp string into a concise relative time label.
export function formatRelativeTime(isoString: string | null | undefined): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}
