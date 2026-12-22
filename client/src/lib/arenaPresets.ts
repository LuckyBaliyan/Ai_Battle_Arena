import type { ArenaProblemSpec } from "@/types/arena.types";

export const ARENA_PRESETS: ArenaProblemSpec[] = [
  {
    scenarioId: "bench_longest_valid_parens",
    title: "Longest valid parentheses",
    language: "javascript",
    entrypoint: "solve",
    complexityHint: "O(n) time",
    prompt:
      "Given a string s containing '(' and ')', return the length of the longest valid parentheses substring in O(n) time.",
    timeLimitMs: 3000,
    memoryLimitMb: 256,
    isBenchmark: true,
    testCases: [
      { id: "tc_1", input: 's = "(()"', expectedOutput: "2", isEdgeCase: false, source: "provided" },
      { id: "tc_2", input: 's = ")()())"', expectedOutput: "4", isEdgeCase: false, source: "provided" },
      { id: "tc_3", input: 's = "()(("', expectedOutput: "2", isEdgeCase: true, source: "adversarial" },
    ],
  },
  {
    scenarioId: "bench_token_bucket",
    title: "Token bucket limiter",
    language: "javascript",
    entrypoint: "solve",
    complexityHint: "O(1) per request",
    prompt:
      "Implement a token bucket rate limiter with capacity C and refill rate R tokens/sec. Export function solve(events) returning boolean allow decisions.",
    timeLimitMs: 2500,
    memoryLimitMb: 256,
    isBenchmark: true,
    testCases: [
      { id: "tb_1", input: "cap=2, rate=1, t=[0,0,1]", expectedOutput: "[true,true,true]", isEdgeCase: false, source: "provided" },
      { id: "tb_2", input: "cap=1, rate=1, t=[0,0.5,1]", expectedOutput: "[true,false,true]", isEdgeCase: false, source: "provided" },
      { id: "tb_3", input: "cap=0, rate=5, t=[0,1]", expectedOutput: "[false,false]", isEdgeCase: true, source: "adversarial" },
    ],
  },
  {
    scenarioId: "bench_lru_cache",
    title: "LRU cache",
    language: "javascript",
    entrypoint: "solve",
    complexityHint: "O(1) get/put",
    prompt:
      "Design an LRU cache supporting O(1) get(key) and put(key, value) with capacity cap. Export function solve(ops) returning get outputs.",
    timeLimitMs: 2500,
    memoryLimitMb: 256,
    isBenchmark: true,
    testCases: [
      { id: "lru_1", input: "cap=2, put(1,1), put(2,2), get(1)", expectedOutput: "[1]", isEdgeCase: false, source: "provided" },
      { id: "lru_2", input: "cap=2, put(1,1), put(2,2), put(3,3), get(1)", expectedOutput: "[-1]", isEdgeCase: false, source: "provided" },
      { id: "lru_3", input: "cap=1, put(1,5), put(1,9), get(1)", expectedOutput: "[9]", isEdgeCase: true, source: "adversarial" },
    ],
  },
];

export const STANDARD_PROMPTS = [
  {
    id: "std_dns_ttl",
    title: "Regional failover DNS TTL trade-offs",
    prompt:
      "Compare 30s vs 300s DNS TTLs for regional failover across mobile carrier resolvers and Anycast health checks.",
  },
  {
    id: "std_http3_tail",
    title: "HTTP/3 vs HTTP/2 tail latency",
    prompt:
      "Compare HTTP/3 vs HTTP/2 tail latency on lossy mobile links, including 0-RTT replay limits and UDP/443 firewall fallback.",
  },
];

export const REASONING_PROMPTS = [
  {
    id: "rsn_greedy_setup",
    title: "Greedy interval scheduler with setup times",
    prompt:
      "Prove whether Earliest-Finish-Time (EFT) remains optimal when every interval transition adds a uniform setup time S > 0.",
  },
  {
    id: "rsn_spsc_ring",
    title: "SPSC ring buffer memory ordering",
    prompt:
      "Prove why acquire/release memory ordering is sufficient for a single-producer single-consumer lock-free ring buffer.",
  },
];

// Validates a coding problem specification before allowing battle execution.
export function validateCodingProblem(spec: ArenaProblemSpec): string[] {
  const errors: string[] = [];
  if (!spec.title.trim()) errors.push("Problem title is required.");
  if (!spec.prompt.trim()) errors.push("Prompt description is required.");
  if (!spec.entrypoint.trim()) errors.push("Entrypoint function name is required.");
  if (!Number.isFinite(spec.timeLimitMs) || spec.timeLimitMs < 200) {
    errors.push("timeLimitMs must be at least 200 ms.");
  }
  if (!Number.isFinite(spec.memoryLimitMb) || spec.memoryLimitMb < 32) {
    errors.push("memoryLimitMb must be at least 32 MB.");
  }
  if (spec.testCases.length === 0) {
    errors.push("At least one test case is required.");
  }
  spec.testCases.forEach((tc, idx) => {
    if (!tc.input.trim()) {
      errors.push(`Test case #${idx + 1} is missing input.`);
    }
    if (!tc.expectedOutput.trim()) {
      errors.push(`Test case #${idx + 1} is missing expected output.`);
    }
  });
  return errors;
}
