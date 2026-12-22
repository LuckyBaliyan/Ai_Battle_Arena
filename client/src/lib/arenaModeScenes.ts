import type { ArenaMode } from "@/types/arena.types";

export type IssueSeverity = "weakness" | "error";

export interface SceneSegment {
  text: string;
  citation?: string;
  issueId?: string;
  severity?: IssueSeverity;
  note?: string;
}

export interface SceneLine {
  id: string;
  kind: "code" | "prose" | "step" | "test";
  prefix?: string;
  segments: SceneSegment[];
  passed?: boolean;
}

export interface ExampleBattleScene {
  mode: ArenaMode;
  title: string;
  description: string;
  statusLine: string;
  taskTitle: string;
  lines: SceneLine[];
  winnerLabel: string;
  winnerSummary: string;
  issues: Array<{
    id: string;
    severity: IssueSeverity;
    note: string;
  }>;
}

// Clearly marked example scenes displayed in the /arena battle-mode showcase board.
export const EXAMPLE_BATTLE_SCENES: ExampleBattleScene[] = [
  {
    mode: "coding",
    title: "Coding",
    description: "Run solutions against test suites in a sandbox.",
    statusLine: "2 models · 4 tests · 2.4s",
    taskTitle: "Longest valid parentheses in O(n) space.",
    lines: [
      {
        id: "c1",
        kind: "code",
        prefix: "1",
        segments: [{ text: "export function solve(s) {" }],
      },
      {
        id: "c2",
        kind: "code",
        prefix: "2",
        segments: [{ text: "  let left = 0, right = 0, maxLen = 0;" }],
      },
      {
        id: "c3",
        kind: "code",
        prefix: "3",
        segments: [
          {
            text: "  for (const ch of s) { if (ch === '(') left++; else right++;",
          },
        ],
      },
      {
        id: "c4",
        kind: "code",
        prefix: "4",
        segments: [
          { text: "    if (left === right) maxLen = Math.max(maxLen, 2 * right);" },
        ],
      },
      {
        id: "c5",
        kind: "code",
        prefix: "5",
        segments: [
          { text: "    else if (right > left) left = right = 0;" },
          {
            text: " // misses reverse pass",
            issueId: "coding-1",
            severity: "error",
            note: 'Fails on "(()" because left > right never resets without a right-to-left scan.',
          },
        ],
      },
      {
        id: "c6",
        kind: "test",
        prefix: "PASS",
        passed: true,
        segments: [{ text: 'solve(")()())") -> 4  (1.2 ms)' }],
      },
      {
        id: "c7",
        kind: "test",
        prefix: "FAIL",
        passed: false,
        segments: [
          {
            text: 'solve("(()") -> expected 2, got 0',
            issueId: "coding-2",
            severity: "weakness",
            note: "Edge-case suite caught unmatched opener suffix.",
          },
        ],
      },
    ],
    winnerLabel: "claude-3.7-sonnet wins",
    winnerSummary: "passes all 4 sandbox tests with two-pass O(1) scan (9.4 vs 7.2).",
    issues: [
      {
        id: "coding-1",
        severity: "error",
        note: 'Fails on "(()" because left > right never resets without a right-to-left scan.',
      },
      {
        id: "coding-2",
        severity: "weakness",
        note: "Edge-case suite caught unmatched opener suffix.",
      },
    ],
  },
  {
    mode: "standard",
    title: "Standard",
    description: "Compare direct answers with optional web search.",
    statusLine: "2 models · 3 sources · 2.9s",
    taskTitle: "Compare HTTP/3 vs HTTP/2 tail latency on lossy mobile links.",
    lines: [
      {
        id: "s1",
        kind: "prose",
        segments: [
          {
            text: "QUIC eliminates TCP head-of-line blocking by multiplexing independent streams over UDP, cutting p99 mobile tail latency by 18–34%",
          },
          { text: " ", citation: "[1]" },
          { text: " during 2% packet loss." },
        ],
      },
      {
        id: "s2",
        kind: "prose",
        segments: [
          { text: "Connection migration keeps sessions alive across Wi-Fi to 5G handoffs, " },
          {
            text: "though gpt-4.1 claims 0-RTT always improves first-byte time",
            issueId: "std-1",
            severity: "weakness",
            note: "0-RTT resumption requires prior session state and carries replay risk on non-idempotent requests.",
          },
          { text: " ", citation: "[2]" },
          { text: " without noting replay-safety limits or " },
          {
            text: "corporate UDP/443 firewall blocks",
            issueId: "std-2",
            severity: "error",
            note: "Enterprise networks frequently block QUIC UDP/443, requiring TCP fallback.",
          },
          { text: " ", citation: "[3]" },
          { text: "." },
        ],
      },
    ],
    winnerLabel: "claude-3.7-sonnet wins",
    winnerSummary: "accurately qualifies 0-RTT replay limits and UDP fallback (9.3 vs 8.1).",
    issues: [
      {
        id: "std-1",
        severity: "weakness",
        note: "0-RTT resumption requires prior session state and carries replay risk on non-idempotent requests.",
      },
      {
        id: "std-2",
        severity: "error",
        note: "Enterprise networks frequently block QUIC UDP/443, requiring TCP fallback.",
      },
    ],
  },
  {
    mode: "reasoning",
    title: "Reasoning",
    description: "Evaluate step-by-step proofs and structured logic.",
    statusLine: "2 models · 4 steps · 3.1s",
    taskTitle: "Greedy interval scheduler with uniform setup times.",
    lines: [
      {
        id: "r1",
        kind: "step",
        prefix: "01",
        segments: [
          { text: "Shift each interval [s_i, f_i] to [s_i, f_i + S] for uniform setup S > 0." },
        ],
      },
      {
        id: "r2",
        kind: "step",
        prefix: "02",
        segments: [
          { text: "Any feasible schedule maps bijectively to non-overlapping shifted intervals." },
        ],
      },
      {
        id: "r3",
        kind: "step",
        prefix: "03",
        segments: [
          {
            text: "Counter-model assumes EFT breaks under uniform S",
            issueId: "rsn-1",
            severity: "error",
            note: "Proposed counterexample [0,3], [2,5], [4,7] with S=1 still yields 2 intervals under EFT.",
          },
          { text: " without checking shifted finish order." },
        ],
      },
      {
        id: "r4",
        kind: "step",
        prefix: "04",
        segments: [
          {
            text: "Exchange argument holds whenever S is constant across jobs",
            issueId: "rsn-2",
            severity: "weakness",
            note: "Pair-dependent setup times S(i,j) break the exchange invariant.",
          },
          { text: "." },
        ],
      },
    ],
    winnerLabel: "o3-mini-high wins",
    winnerSummary: "clean reduction to shifted intervals; competitor claimed a false counterexample.",
    issues: [
      {
        id: "rsn-1",
        severity: "error",
        note: "Proposed counterexample [0,3], [2,5], [4,7] with S=1 still yields 2 intervals under EFT.",
      },
      {
        id: "rsn-2",
        severity: "weakness",
        note: "Pair-dependent setup times S(i,j) break the exchange invariant.",
      },
    ],
  },
];
