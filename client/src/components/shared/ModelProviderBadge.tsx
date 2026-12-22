import {
  resolveModelProviderIcon,
  type ProviderIconKey,
} from "@/lib/providerIconResolver";
import { cn } from "@/lib/utils";
import type { LlmCatalogItem } from "@/types/analytics.types";

interface ModelProviderBadgeProps {
  modelName?: string | null;
  modelId?: string | null;
  provider?: string | null;
  registryEntry?: LlmCatalogItem | null;
  catalog?: LlmCatalogItem[];
  size?: "sm" | "md";
  className?: string;
}

// Renders the bundled inline SVG glyph for a resolved provider key or a clean monogram placeholder.
function ProviderSvgGlyph({
  providerKey,
  monogram,
}: {
  providerKey: ProviderIconKey;
  monogram: string;
}) {
  switch (providerKey) {
    case "groq":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <path
            d="M13 2L4.5 13.5H11.5L10.5 22L19.5 10.5H12.5L13 2Z"
            stroke="#F55036"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "google":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <path
            d="M12 2.5C12.8 7.5 16.5 11.2 21.5 12C16.5 12.8 12.8 16.5 12 21.5C11.2 16.5 7.5 12.8 2.5 12C7.5 11.2 11.2 7.5 12 2.5Z"
            fill="#2E67FF"
          />
        </svg>
      );
    case "cohere":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <rect x="3" y="4" width="14" height="6" rx="3" fill="#39594D" />
          <rect x="7" y="10" width="14" height="5" rx="2.5" fill="#52997A" />
          <circle cx="9" cy="18.5" r="2.5" fill="#D18EE2" />
        </svg>
      );
    case "nvidia":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <path
            d="M4 12C6.8 7.5 11.2 5.5 16.5 7.5C19.5 8.6 21 11 20.5 13.5C19.8 16.8 15.8 18.5 11.5 17.5C8.2 16.7 6.5 14 7.5 11.5C8.3 9.5 11 8.8 13.5 9.8C15.2 10.5 15.8 12.2 14.5 13.5"
            stroke="#76B900"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );
    case "liquidai":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <path
            d="M12 3C12 3 6 10 6 14.5C6 17.8 8.7 20.5 12 20.5C15.3 20.5 18 17.8 18 14.5C18 10 12 3 12 3Z"
            fill="#00CDCC"
            fillOpacity="0.25"
            stroke="#00CDCC"
            strokeWidth="2"
          />
        </svg>
      );
    case "ernie":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <circle cx="8" cy="7.5" r="2.2" fill="#2932E1" />
          <circle cx="16" cy="7.5" r="2.2" fill="#2932E1" />
          <path
            d="M6.5 15.5C6.5 12.5 9 11 12 11C15 11 17.5 12.5 17.5 15.5C17.5 18 15 19.5 12 19.5C9 19.5 6.5 18 6.5 15.5Z"
            fill="#2932E1"
          />
        </svg>
      );
    case "particle":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="2.5" fill="#00EEBA" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(35 12 12)" stroke="#00EEBA" strokeWidth="1.6" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-35 12 12)" stroke="#00EEBA" strokeWidth="1.6" />
        </svg>
      );
    case "openai":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <path
            d="M12 2.8a4.2 4.2 0 0 1 3.9 2.6 4.2 4.2 0 0 1 4.2 4.2 4.2 4.2 0 0 1-1.6 3.3 4.2 4.2 0 0 1-2.6 7.5 4.2 4.2 0 0 1-3.9-2.6 4.2 4.2 0 0 1-4.2-4.2 4.2 4.2 0 0 1 1.6-3.3A4.2 4.2 0 0 1 12 2.8Zm0 5.9-2.8 1.6v3.4L12 15.3l2.8-1.6v-3.4L12 8.7Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "anthropic":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <path d="M9 19L13.5 5H15.5L20 19M4 19L8.5 5H10.5L15 19" stroke="#D97757" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "deepseek":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <path d="M4 14C7 9 12 6 19 8C16 12 15 16 10 18C7 19 5 17 4 14Z" fill="#4D6BFE" />
        </svg>
      );
    case "mistral":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <path d="M4 5H8V9H4V5ZM16 5H20V9H16V5ZM8 9H16V13H8V9ZM4 13H8V19H4V13ZM16 13H20V19H16V13Z" fill="#FA520F" />
        </svg>
      );
    case "meta":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <path d="M4 14C4 10 6.5 7 9 7C11.5 7 13 11 15 11C17.5 11 20 8 20 14C20 17 18 18 16 18C13.5 18 12 13 9.5 13C7 13 4 17 4 14Z" stroke="#0668E1" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "qwen":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <polygon points="12,3 20,8 20,16 12,21 4,16 4,8" stroke="#615CED" strokeWidth="1.9" fill="#615CED" fillOpacity="0.16" />
        </svg>
      );
    case "openrouter":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <circle cx="6" cy="12" r="2.2" fill="#6366F1" />
          <circle cx="18" cy="7" r="2.2" fill="#6366F1" />
          <circle cx="18" cy="17" r="2.2" fill="#6366F1" />
          <path d="M8.2 12H12L16 7.8M12 12L16 16.2" stroke="#6366F1" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "placeholder":
    default:
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
          <text
            x="12"
            y="15.5"
            textAnchor="middle"
            className="fill-muted-foreground text-[10px] font-bold"
          >
            {monogram}
          </text>
        </svg>
      );
  }
}

// Renders a compact, theme-aware 16px-20px provider SVG badge next to a model name.
export function ModelProviderBadge({
  modelName,
  modelId,
  provider,
  registryEntry,
  catalog,
  size = "sm",
  className,
}: ModelProviderBadgeProps) {
  const resolved = resolveModelProviderIcon({
    modelName,
    modelId,
    provider,
    registryEntry,
    catalog,
  });

  return (
    <span
      title={`Provider: ${resolved.label}`}
      aria-label={`${resolved.label} provider badge`}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-md border border-border bg-muted/60 text-foreground",
        size === "md" ? "h-5 w-5" : "h-4 w-4",
        className
      )}
    >
      <ProviderSvgGlyph
        providerKey={resolved.key}
        monogram={resolved.monogram}
      />
    </span>
  );
}
