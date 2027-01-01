export type DemoModeKey = "Coding" | "Reasoning" | "Standard";

export type DemoModelId = "gemini" | "claude" | "cohere" | "mistral" | "gpt" | "qwen";

export interface DemoModelSpec {
  id: DemoModelId;
  name: string;
  accentColor: string;
  latencyMs: number;
  baseStrength: number; // 0-1 relative capability for dynamic pair comparisons
  codingStyle: "class" | "closure";
  codingScore: number;
  reasoningScore: number;
  standardScore: number;
  clarityScore: number;
  speedScore: number;
}

export interface CodeSegment {
  text: string;
  tone: "keyword" | "fn" | "accent" | "type" | "num" | "ident" | "punct";
}

export const TOKEN_TONE_CLASSES: Record<CodeSegment["tone"], string> = {
  keyword: "text-violet-600 [[data-hero-theme=dark]_&]:text-violet-400",
  fn: "text-blue-600 [[data-hero-theme=dark]_&]:text-blue-400",
  accent: "text-orange-600 [[data-hero-theme=dark]_&]:text-orange-400",
  type: "text-cyan-700 [[data-hero-theme=dark]_&]:text-cyan-400",
  num: "text-amber-600 [[data-hero-theme=dark]_&]:text-amber-400",
  ident: "text-foreground",
  punct: "text-muted-foreground",
};

export const DEMO_MODES: DemoModeKey[] = ["Coding", "Reasoning", "Standard"];

export const DEMO_MODELS: DemoModelSpec[] = [
  {
    id: "claude",
    name: "Claude",
    accentColor: "#D97757",
    latencyMs: 1400,
    baseStrength: 9.4,
    codingStyle: "closure",
    codingScore: 9.1,
    reasoningScore: 9.4,
    standardScore: 9.1,
    clarityScore: 8.6,
    speedScore: 8.1,
  },
  {
    id: "gemini",
    name: "Gemini",
    accentColor: "#2563EB",
    latencyMs: 1100,
    baseStrength: 8.4,
    codingStyle: "class",
    codingScore: 6.4,
    reasoningScore: 7.5,
    standardScore: 8.4,
    clarityScore: 8.2,
    speedScore: 8.8,
  },
  {
    id: "gpt",
    name: "GPT",
    accentColor: "#10A37F",
    latencyMs: 920,
    baseStrength: 9.1,
    codingStyle: "closure",
    codingScore: 9.1,
    reasoningScore: 9.2,
    standardScore: 9.0,
    clarityScore: 9.1,
    speedScore: 8.9,
  },
  {
    id: "qwen",
    name: "Qwen",
    accentColor: "#4F46E5",
    latencyMs: 980,
    baseStrength: 8.7,
    codingStyle: "closure",
    codingScore: 8.9,
    reasoningScore: 8.8,
    standardScore: 8.4,
    clarityScore: 8.4,
    speedScore: 8.8,
  },
  {
    id: "mistral",
    name: "Mistral",
    accentColor: "#F97316",
    latencyMs: 790,
    baseStrength: 8.5,
    codingStyle: "class",
    codingScore: 8.4,
    reasoningScore: 8.5,
    standardScore: 8.7,
    clarityScore: 8.6,
    speedScore: 9.4,
  },
  {
    id: "cohere",
    name: "Cohere",
    accentColor: "#059669",
    latencyMs: 1050,
    baseStrength: 8.2,
    codingStyle: "class",
    codingScore: 7.9,
    reasoningScore: 8.1,
    standardScore: 8.8,
    clarityScore: 8.9,
    speedScore: 8.4,
  },
];

export const MODE_PROMPTS: Record<
  DemoModeKey,
  { breadcrumb: string; prompt: string; chipLabel: string }
> = {
  Coding: {
    breadcrumb: "Rate Limiter",
    prompt: "Write a token bucket rate limiter in TS.",
    chipLabel: "3 cases",
  },
  Reasoning: {
    breadcrumb: "Critical Path",
    prompt: "Find earliest Deploy finish if Build drops to 2m.",
    chipLabel: "DAG check",
  },
  Standard: {
    breadcrumb: "HTTP/3 Latency",
    prompt: "Compare HTTP/3 QUIC vs HTTP/2 tail latency.",
    chipLabel: "Prose + Metrics",
  },
};

export const RECENT_BATTLES = [
  { id: "r1", title: "Rate Limiter", status: "active" as const, mode: "Coding" as DemoModeKey },
  { id: "r2", title: "Critical Path", status: "done" as const, mode: "Reasoning" as DemoModeKey },
  { id: "r3", title: "HTTP/3 Latency", status: "warn" as const, mode: "Standard" as DemoModeKey },
] as const;

export const CODING_TEST_CASES = [
  { id: "tc1", label: "Burst limit" },
  { id: "tc2", label: "Refill after 1s" },
  { id: "tc3", label: "Zero capacity" },
] as const;

// Returns concise syntax-colored code lines matching the v6 mockups.
export function getCodingLinesForModel(model: DemoModelSpec): CodeSegment[][] {
  if (model.codingStyle === "closure") {
    return [
      [
        { text: "function ", tone: "keyword" },
        { text: "limiter", tone: "accent" },
        { text: "(cap: ", tone: "ident" },
        { text: "number", tone: "type" },
        { text: ", rate: ", tone: "ident" },
        { text: "number", tone: "type" },
        { text: ") {", tone: "punct" },
      ],
      [
        { text: "  let ", tone: "keyword" },
        { text: "left = cap, last = Date.now();", tone: "ident" },
      ],
      [
        { text: "  return ", tone: "keyword" },
        { text: "(now = Date.now()) => {", tone: "ident" },
      ],
      [
        { text: "    const ", tone: "keyword" },
        { text: "gain = (now - last) / ", tone: "ident" },
        { text: "1000", tone: "num" },
        { text: " * rate;", tone: "ident" },
      ],
      [
        { text: "    left = Math.min(cap, left + gain);", tone: "ident" },
      ],
      [
        { text: "    last = now;", tone: "ident" },
      ],
      [
        { text: "    if ", tone: "keyword" },
        { text: "(left < ", tone: "ident" },
        { text: "1", tone: "num" },
        { text: ") ", tone: "punct" },
        { text: "return false;", tone: "keyword" },
      ],
      [
        { text: "    left--;", tone: "ident" },
      ],
      [
        { text: "    return true;", tone: "keyword" },
      ],
      [{ text: "  };", tone: "punct" }],
      [{ text: "}", tone: "punct" }],
    ];
  }

  return [
    [
      { text: "function ", tone: "keyword" },
      { text: "limiter", tone: "fn" },
      { text: "(cap: ", tone: "ident" },
      { text: "number", tone: "type" },
      { text: ") {", tone: "punct" },
    ],
    [
      { text: "  let ", tone: "keyword" },
      { text: "left = cap;", tone: "ident" },
    ],
    [
      { text: "  return ", tone: "keyword" },
      { text: "() => {", tone: "ident" },
    ],
    [
      { text: "    if ", tone: "keyword" },
      { text: "(left <= ", tone: "ident" },
      { text: "0", tone: "num" },
      { text: ") ", tone: "punct" },
      { text: "return false;", tone: "keyword" },
    ],
    [
      { text: "    left--;", tone: "ident" },
    ],
    [
      { text: "    return true;", tone: "keyword" },
    ],
    [{ text: "  };", tone: "punct" }],
    [{ text: "}", tone: "punct" }],
  ];
}

// Returns numbered reasoning steps and a final answer card for Reasoning mode.
export function getReasoningContent(isStronger: boolean): {
  steps: { num: number; title: string; detail: string }[];
  finalAnswer: string;
} {
  if (isStronger) {
    return {
      steps: [
        { num: 1, title: "Parallel roots", detail: "Lint [0–3m], Build [0–2m]" },
        { num: 2, title: "Fan-out join", detail: "Tests [2–7m], Scan [3–7m]" },
        { num: 3, title: "Deploy gate", detail: "max(7, 7) + 2m = 9m" },
      ],
      finalAnswer: "Earliest finish: 9m (Build -> Tests -> Deploy)",
    };
  }
  return {
    steps: [
      { num: 1, title: "Parallel roots", detail: "Lint [0–3m], Build [0–2m]" },
      { num: 2, title: "Fan-out join", detail: "Tests [2–7m], Scan [3–7m]" },
      { num: 3, title: "Deploy gate", detail: "max(7, 7) = 7m" },
    ],
    finalAnswer: "Earliest finish: 7m (omits 2m Deploy)",
  };
}

// Returns formatted prose and mini comparison bar metrics for Standard mode.
export function getStandardContent(model: DemoModelSpec): {
  lead: string;
  bullets: string[];
  metrics: { label: string; value: number }[];
} {
  const clarity = Math.round(model.clarityScore * 10);
  const depth = Math.round(model.standardScore * 10);
  const speed = Math.round(model.speedScore * 10);

  if (model.baseStrength >= 8.9) {
    return {
      lead: "HTTP/3 eliminates TCP head-of-line blocking by multiplexing streams independently over QUIC.",
      bullets: [
        "0-RTT handshakes cut p99 latency on mobile reconnects.",
        "Connection migration survives Wi-Fi to 5G handoffs.",
      ],
      metrics: [
        { label: "Clarity", value: clarity },
        { label: "Depth", value: depth },
        { label: "Speed", value: speed },
      ],
    };
  }

  return {
    lead: "HTTP/2 multiplexes over a single TCP socket, so one lost packet stalls every active stream.",
    bullets: [
      "HTTP/3 isolates packet loss to the affected stream.",
      "Faster TLS resumption improves tail response times.",
    ],
    metrics: [
      { label: "Clarity", value: clarity },
      { label: "Depth", value: depth },
      { label: "Speed", value: speed },
    ],
  };
}
