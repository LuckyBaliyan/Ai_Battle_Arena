import { useEffect, useRef, useState } from "react";
import { Check, Copy, Maximize2, Minimize2 } from "lucide-react";
import { ModelProviderBadge } from "@/components/shared/ModelProviderBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatJudgeOrDash, formatRateOrDash } from "@/lib/arenaRunService";
import { computeLineDiff, detectTruncatedOutput } from "@/lib/lineDiff";
import type { LlmCatalogItem } from "@/types/analytics.types";
import type { ArenaLegResult, ArenaMode } from "@/types/arena.types";

type PaneTab = "rendered" | "code" | "diff" | "raw";

const PANE_STORAGE_KEY = "codearena-pane-sizes";

interface SavedPaneSizes {
  leftPct: number;
  heightPx: number;
}

function loadSavedSizes(): SavedPaneSizes {
  if (typeof window === "undefined") return { leftPct: 50, heightPx: 400 };
  try {
    const raw = window.localStorage.getItem(PANE_STORAGE_KEY);
    if (!raw) return { leftPct: 50, heightPx: 400 };
    const parsed = JSON.parse(raw) as Partial<SavedPaneSizes>;
    return {
      leftPct:
        typeof parsed.leftPct === "number"
          ? Math.min(70, Math.max(30, parsed.leftPct))
          : 50,
      heightPx:
        typeof parsed.heightPx === "number"
          ? Math.max(360, parsed.heightPx)
          : 400,
    };
  } catch {
    return { leftPct: 50, heightPx: 400 };
  }
}

const CODE_TOKEN_RE =
  /(\b(?:export|import|from|function|const|let|var|return|if|else|for|while|def|class|async|await|try|catch|new|switch|case|break|continue|true|false|null|undefined|None|True|False)\b|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b\d+(?:\.\d+)?\b)/g;

// Highlights keywords, strings, numbers, and comments on a code line safely.
function renderHighlightedCodeLine(line: string) {
  const slashComment = line.indexOf("//");
  const hashComment = line.trimStart().startsWith("#") ? line.indexOf("#") : -1;
  const commentIdx =
    slashComment >= 0 ? slashComment : hashComment >= 0 ? hashComment : -1;

  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : "";

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;

  for (const match of codePart.matchAll(CODE_TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      nodes.push(
        <span key={`t-${lastIndex}`}>{codePart.slice(lastIndex, idx)}</span>
      );
    }
    const token = match[0];
    const isString = token.startsWith('"') || token.startsWith("'");
    const isNumber = /^\d/.test(token);
    nodes.push(
      <span
        key={`k-${idx}`}
        className={
          isString
            ? "text-emerald-600 dark:text-emerald-400"
            : isNumber
              ? "text-amber-600 dark:text-amber-300"
              : "text-blue-600 dark:text-blue-400"
        }
      >
        {token}
      </span>
    );
    lastIndex = idx + token.length;
  }

  if (lastIndex < codePart.length) {
    nodes.push(<span key={`tail-${lastIndex}`}>{codePart.slice(lastIndex)}</span>);
  }

  return (
    <>
      {nodes}
      {commentPart && (
        <span className="italic text-muted-foreground">{commentPart}</span>
      )}
    </>
  );
}

// Renders inline code (`code`), bold (**text**), and [n] citations safely without raw HTML injection.
function renderInlineRich(text: string) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[\d+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (/^\[\d+\]$/.test(part)) {
      return (
        <span
          key={idx}
          className="mx-0.5 font-mono text-[11px] text-chart-2"
        >
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

// Splits a 5-stage reasoning markdown document into its Final Answer and collapsible Reasoning stages.
function splitReasoningDocument(text: string): {
  finalAnswer: string | null;
  reasoningTrace: string | null;
} {
  const normalized = text.replace(/\r\n/g, "\n");
  const finalIdx = normalized.search(/^###\s+Final Answer\b/im);
  if (finalIdx < 0) {
    return { finalAnswer: null, reasoningTrace: null };
  }
  const before = normalized.slice(0, finalIdx).trim();
  const after = normalized.slice(finalIdx).trim();
  return {
    finalAnswer: after || null,
    reasoningTrace: before || null,
  };
}

// Renders Markdown/GFM headings, tables, fenced code blocks, callouts, and lists cleanly.
function renderMarkdownDocument(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim() || "code";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;

      blocks.push(
        <div
          key={`code-${i}`}
          className="my-2.5 overflow-hidden rounded-xl border border-border bg-background/70"
        >
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-1 text-[10px] text-muted-foreground">
            <span className="font-mono uppercase">{lang}</span>
            <span className="tabular-nums">{codeLines.length} lines</span>
          </div>
          <div className="p-3 font-mono text-[12px] leading-relaxed">
            {codeLines.map((cl, cIdx) => (
              <div key={cIdx} className="flex gap-3">
                <span className="w-6 shrink-0 select-none text-right text-muted-foreground/50 tabular-nums">
                  {cIdx + 1}
                </span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-foreground">
                  {renderHighlightedCodeLine(cl)}
                </span>
              </div>
            ))}
          </div>
        </div>
      );
      continue;
    }

    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|/.test(lines[i + 1])
    ) {
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseRow(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        bodyRows.push(parseRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-2.5 overflow-x-auto rounded-xl border border-border"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border bg-muted/60">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-3 py-2 font-semibold text-foreground"
                  >
                    {renderInlineRich(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-1.5 text-muted-foreground">
                      {renderInlineRich(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (/^#{1,4}\s+/.test(line)) {
      const clean = line.replace(/^#{1,4}\s+/, "");
      blocks.push(
        <h4
          key={`h-${i}`}
          className="font-heading mt-3 mb-1 text-sm font-bold text-foreground"
        >
          {renderInlineRich(clean)}
        </h4>
      );
      i += 1;
      continue;
    }

    if (line.trim().startsWith(">")) {
      const quotes: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quotes.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="my-2 rounded-r-xl border-l-2 border-primary bg-primary/8 px-3 py-2 text-xs text-foreground"
        >
          {quotes.map((ql, qIdx) => (
            <p key={qIdx}>{renderInlineRich(ql)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className="my-1.5 list-disc space-y-1 pl-5 text-xs text-foreground/90"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineRich(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="my-1.5 list-decimal space-y-1 pl-5 text-xs text-foreground/90"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineRich(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    blocks.push(
      <p
        key={`p-${i}`}
        className="my-1.5 text-xs leading-relaxed text-foreground/90"
      >
        {renderInlineRich(line)}
      </p>
    );
    i += 1;
  }

  return blocks;
}

interface ArenaResponsePanesProps {
  mode: ArenaMode;
  leg: ArenaLegResult;
  catalog: LlmCatalogItem[];
  isLoading?: boolean;
  highlightedLine?: { side: "left" | "right"; line: number } | null;
}

// Renders resizable, fullscreen-capable 50/50 split response panes with skeleton loading and rich formatting.
export function ArenaResponsePanes({
  mode,
  leg,
  catalog,
  isLoading = false,
  highlightedLine,
}: ArenaResponsePanesProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [sizes, setSizes] = useState<SavedPaneSizes>(loadSavedSizes);
  const [leftTab, setLeftTab] = useState<PaneTab>(
    mode === "coding" ? "code" : "rendered"
  );
  const [rightTab, setRightTab] = useState<PaneTab>(
    mode === "coding" ? "code" : "rendered"
  );
  const [fullscreenSide, setFullscreenSide] = useState<
    "left" | "right" | null
  >(null);
  const [copiedSide, setCopiedSide] = useState<"left" | "right" | null>(null);

  // Persists pane width and height preferences to localStorage.
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(PANE_STORAGE_KEY, JSON.stringify(sizes));
    }
  }, [sizes]);

  // Exits fullscreen mode when pressing Escape.
  useEffect(() => {
    if (!fullscreenSide) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setFullscreenSide(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [fullscreenSide]);

  // Starts dragging the horizontal split divider between left and right panes.
  function startHorizontalResize(event: React.MouseEvent) {
    event.preventDefault();
    const container = containerRef.current;
    if (!container) return;

    const onMouseMove = (moveEv: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((moveEv.clientX - rect.left) / rect.width) * 100;
      setSizes((prev) => ({
        ...prev,
        leftPct: Math.min(70, Math.max(30, pct)),
      }));
    };

    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }

  // Starts dragging the bottom resize handle to adjust pane height (min 360px, max 85vh).
  function startVerticalResize(event: React.MouseEvent) {
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = sizes.heightPx;
    const maxHeight = Math.round(window.innerHeight * 0.85);

    const onMouseMove = (moveEv: MouseEvent) => {
      const nextHeight = startHeight + (moveEv.clientY - startY);
      setSizes((prev) => ({
        ...prev,
        heightPx: Math.min(maxHeight, Math.max(360, nextHeight)),
      }));
    };

    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }

  // Copies a pane's solution text to the clipboard.
  async function handleCopy(side: "left" | "right", text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSide(side);
      window.setTimeout(() => setCopiedSide(null), 1500);
    } catch {
      // Clipboard unavailable.
    }
  }

  const panes: Array<{
    side: "left" | "right";
    snap: ArenaLegResult["leftModel"];
    otherSnap: ArenaLegResult["leftModel"];
    tab: PaneTab;
    setTab: (t: PaneTab) => void;
    widthStyle: string | undefined;
  }> = [
    {
      side: "left",
      snap: leg.leftModel,
      otherSnap: leg.rightModel,
      tab: leftTab,
      setTab: setLeftTab,
      widthStyle:
        fullscreenSide === "left"
          ? "100%"
          : fullscreenSide === "right"
            ? "0%"
            : `${sizes.leftPct}%`,
    },
    {
      side: "right",
      snap: leg.rightModel,
      otherSnap: leg.leftModel,
      tab: rightTab,
      setTab: setRightTab,
      widthStyle:
        fullscreenSide === "right"
          ? "100%"
          : fullscreenSide === "left"
            ? "0%"
            : `${100 - sizes.leftPct}%`,
    },
  ];

  return (
    <div className="editorial-reveal space-y-1.5">
      <div
        ref={containerRef}
        className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card lg:flex-row"
      >
        {panes.map((pane, idx) => {
          if (fullscreenSide && fullscreenSide !== pane.side) return null;
          const text = pane.snap.codeText || pane.snap.rawText;
          const otherText = pane.otherSnap.codeText || pane.otherSnap.rawText;
          const truncatedMsg = isLoading ? null : detectTruncatedOutput(text);
          const lines = text.replace(/\r\n/g, "\n").split("\n");
          const diffLines =
            pane.tab === "diff" ? computeLineDiff(text, otherText) : [];

          return (
            <div key={pane.side} className="contents">
              {idx === 1 && !fullscreenSide && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize left and right panes"
                  tabIndex={0}
                  onMouseDown={startHorizontalResize}
                  onDoubleClick={() =>
                    setSizes((prev) => ({ ...prev, leftPct: 50 }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft") {
                      setSizes((prev) => ({
                        ...prev,
                        leftPct: Math.max(30, prev.leftPct - 3),
                      }));
                    } else if (e.key === "ArrowRight") {
                      setSizes((prev) => ({
                        ...prev,
                        leftPct: Math.min(70, prev.leftPct + 3),
                      }));
                    }
                  }}
                  className="hidden w-1 shrink-0 cursor-col-resize bg-border/80 transition-colors hover:bg-primary focus-visible:bg-primary focus-visible:outline-none lg:block"
                />
              )}

              <div
                style={{
                  width: fullscreenSide ? "100%" : undefined,
                  flexBasis: fullscreenSide ? "100%" : pane.widthStyle,
                }}
                className="flex min-w-0 flex-col border-b border-border last:border-b-0 max-lg:!basis-auto lg:border-b-0"
              >
                {/* Pane Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <ModelProviderBadge
                      modelName={pane.snap.modelName}
                      modelId={pane.snap.modelId}
                      catalog={catalog}
                      size="sm"
                    />
                    <span className="truncate text-xs font-semibold text-foreground">
                      {pane.snap.modelName}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {isLoading
                        ? "Generating..."
                        : pane.snap.generationTimeMs !== null
                          ? `${(pane.snap.generationTimeMs / 1000).toFixed(2)}s`
                          : "—"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 text-[11px] tabular-nums">
                    {!isLoading && mode === "coding" && (
                      <>
                        <span className="text-chart-4">
                          Pass {formatRateOrDash(pane.snap.passRate)}
                        </span>
                        <span className="text-chart-4">
                          Edge {formatRateOrDash(pane.snap.edgeCasePassRate)}
                        </span>
                      </>
                    )}
                    {!isLoading &&
                      mode === "reasoning" &&
                      pane.snap.verificationScore !== null &&
                      pane.snap.verificationScore !== undefined && (
                        <span
                          className={
                            pane.snap.verificationScore >= 7
                              ? "font-medium text-chart-4"
                              : "font-medium text-destructive"
                          }
                        >
                          {pane.snap.verificationScore >= 7
                            ? "Verified"
                            : "Needs review"}
                        </span>
                      )}
                    {!isLoading && (
                      <span className="font-medium text-foreground">
                        Judge {formatJudgeOrDash(pane.snap.judgeScore)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setFullscreenSide((prev) =>
                          prev === pane.side ? null : pane.side
                        )
                      }
                      aria-label={
                        fullscreenSide === pane.side
                          ? "Exit fullscreen"
                          : "Expand pane"
                      }
                      className="cursor-pointer text-muted-foreground transition-transform active:scale-95 hover:text-foreground"
                    >
                      {fullscreenSide === pane.side ? (
                        <Minimize2 className="h-3.5 w-3.5" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Format Tabs + Copy */}
                <div className="flex items-center justify-between border-b border-border/70 px-4 py-1.5 text-[11px]">
                  <div className="flex items-center gap-2">
                    {(["rendered", "code", "diff", "raw"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => pane.setTab(t)}
                        className={`cursor-pointer rounded-md px-2 py-0.5 font-medium capitalize transition-colors ${
                          pane.tab === t
                            ? "bg-muted text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy(pane.side, text)}
                    disabled={isLoading || !text}
                    aria-label="Copy solution"
                    className="cursor-pointer text-muted-foreground transition-transform active:scale-95 hover:text-foreground disabled:opacity-40"
                  >
                    {copiedSide === pane.side ? (
                      <Check className="h-3.5 w-3.5 text-chart-4" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {truncatedMsg && (
                  <div className="border-b border-destructive/30 bg-destructive/10 px-4 py-1.5 text-[11px] text-destructive">
                    {truncatedMsg}
                  </div>
                )}

                {/* Safe Scrollable Body with Wrapped Lines & Breathing Room */}
                <div
                  data-lenis-prevent
                  style={{
                    height: fullscreenSide ? "75vh" : `${sizes.heightPx}px`,
                  }}
                  className="overflow-y-auto px-5 py-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                >
                  {isLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-11/12" />
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-4 w-5/6" />
                      <Skeleton className="h-4 w-1/2" />
                      <Skeleton className="h-4 w-4/5" />
                    </div>
                  ) : !text ? (
                    <p className="text-xs text-muted-foreground">
                      No output recorded.
                    </p>
                  ) : pane.tab === "diff" ? (
                    <div className="font-mono text-[12px] leading-relaxed">
                      {diffLines.map((dl, i) => (
                        <div
                          key={i}
                          className={`flex gap-3 px-2 py-0.5 ${
                            dl.type === "add"
                              ? "bg-chart-4/12 text-foreground"
                              : dl.type === "remove"
                                ? "bg-destructive/12 text-destructive"
                                : "text-foreground/80"
                          }`}
                        >
                          <span className="w-6 shrink-0 select-none text-right text-[10px] opacity-50 tabular-nums">
                            {dl.oldLine ?? ""}
                          </span>
                          <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                            {dl.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : pane.tab === "raw" ? (
                    <pre className="font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-words text-foreground/90">
                      {pane.snap.rawText || text}
                    </pre>
                  ) : pane.tab === "code" ? (
                    <div className="font-mono text-[12px] leading-relaxed">
                      {lines.map((line, i) => {
                        const lineNum = i + 1;
                        const isHighlighted =
                          highlightedLine?.side === pane.side &&
                          highlightedLine.line === lineNum;
                        return (
                          <div
                            key={i}
                            className={`flex gap-3 px-1 ${
                              isHighlighted ? "bg-primary/15" : ""
                            }`}
                          >
                            <span className="w-6 shrink-0 select-none text-right text-muted-foreground/50 tabular-nums">
                              {lineNum}
                            </span>
                            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-foreground">
                              {renderHighlightedCodeLine(line)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    (() => {
                      const fullText = pane.snap.rawText || text;
                      if (mode === "reasoning") {
                        const { finalAnswer, reasoningTrace } =
                          splitReasoningDocument(fullText);
                        if (finalAnswer) {
                          return (
                            <div className="space-y-4">
                              <div className="space-y-1">
                                {renderMarkdownDocument(finalAnswer)}
                              </div>
                              {reasoningTrace && (
                                <details className="rounded-xl border border-border bg-background/50 p-3">
                                  <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground hover:text-foreground">
                                    Reasoning trace
                                  </summary>
                                  <div className="mt-2.5 space-y-1 border-t border-border/60 pt-2.5">
                                    {renderMarkdownDocument(reasoningTrace)}
                                  </div>
                                </details>
                              )}
                            </div>
                          );
                        }
                      }
                      return (
                        <div className="space-y-1">
                          {renderMarkdownDocument(fullText)}
                        </div>
                      );
                    })()
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Vertical Resize Handle */}
      {!fullscreenSide && (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize pane height"
          tabIndex={0}
          onMouseDown={startVerticalResize}
          onDoubleClick={() =>
            setSizes((prev) => ({ ...prev, heightPx: 400 }))
          }
          onKeyDown={(e) => {
            const maxH = Math.round(window.innerHeight * 0.85);
            if (e.key === "ArrowUp") {
              setSizes((prev) => ({
                ...prev,
                heightPx: Math.max(360, prev.heightPx - 24),
              }));
            } else if (e.key === "ArrowDown") {
              setSizes((prev) => ({
                ...prev,
                heightPx: Math.min(maxH, prev.heightPx + 24),
              }));
            }
          }}
          className="mx-auto flex h-3 w-24 cursor-row-resize items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>
      )}
    </div>
  );
}
