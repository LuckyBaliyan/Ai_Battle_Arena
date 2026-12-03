import { modelRegistry } from "../models/classes/model.registry.js";
import graphCodingInvoke from "../services/graphs/codingGraph.ai.service.js";

const USE_REAL_REGISTRY = true; // Set true to use real registered models

function sleep(ms: number) {
      return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runCodingGraphJsTest() {
      const originalGet = modelRegistry.get.bind(modelRegistry);

      if (!USE_REAL_REGISTRY) {
            (modelRegistry as { get: (name: string) => unknown }).get = (modelName: string) => {
                  if (modelName === "fast-solver") {
                        return {
                              name: "fast-solver",
                              generate: async () => {
                                    await sleep(80);
                                    return {
                                          text: `\`\`\`javascript
const fs = require("fs");
const [a, b] = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);
console.log(a + b);
\`\`\``,
                                    };
                              },
                        };
                  }

                  if (modelName === "slow-buggy-solver") {
                        return {
                              name: "slow-buggy-solver",
                              generate: async () => {
                                    await sleep(240);
                                    return {
                                          text: `\`\`\`javascript
const fs = require("fs");
const [a, b] = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);
console.log(Math.abs(a + b));
\`\`\``,
                                    };
                              },
                        };
                  }

                  if (modelName === "mock-judge") {
                        return {
                              name: "mock-judge",
                              generateStructured: async () => {
                                    await sleep(50);
                                    return {
                                          winner: "solution_1",
                                          solution_1_score: 9.5,
                                          solution_2_score: 5.5,
                                          solution_1_reasoning: "Handles negative and zero inputs accurately.",
                                          solution_2_reasoning: "Uses Math.abs() which breaks negative sums.",
                                          verdict: "solution_1 wins due to full correctness across edge cases.",
                                    };
                              },
                        };
                  }

                  return originalGet(modelName);
            };
      }

      try {
            const model1 = USE_REAL_REGISTRY ? "groq-gpt-oss-120b" : "fast-solver";
            const model2 = USE_REAL_REGISTRY ? "openrouter-model-3" : "slow-buggy-solver";
            const judgeModelName = USE_REAL_REGISTRY ? "groq-gpt-oss-120b" : "mock-judge";

            const payload = await graphCodingInvoke(
                  {
                        title: "Sum Two Integers",
                        prompt: "Read two integers from stdin and print their sum.",
                        language: "javascript",
                        difficulty: "easy",
                        releaseDate: "2024-02-01",
                        timeLimitMs: 2000,
                        memoryLimitMb: 256,
                        testCases: [
                              {
                                    id: "tc_1",
                                    input: "2 3\n",
                                    expectedOutput: "5",
                                    isEdgeCase: false,
                                    source: "provided",
                              },
                              {
                                    id: "tc_2",
                                    input: "-10 4\n",
                                    expectedOutput: "-6",
                                    isEdgeCase: true,
                                    source: "provided",
                              },
                              {
                                    id: "tc_3",
                                    input: "0 0\n",
                                    expectedOutput: "0",
                                    isEdgeCase: true,
                                    source: "provided",
                              },
                        ],
                  },
                  model1,
                  model2,
                  (ev) => {
                        if (ev.event === "solver_completed") {
                              console.log("\n[EVENT solver_completed]:", JSON.stringify(ev.data, null, 2));
                        }
                  },
                  { judgeModelName }
            );

            console.log("\n=== SOLUTION 1 FULL ===");
            console.log(JSON.stringify(payload.solutions.solution_1, null, 2));

            console.log("\n=== SOLUTION 2 FULL ===");
            console.log(JSON.stringify(payload.solutions.solution_2, null, 2));

            console.log("\n=== SANDBOX CASE RESULTS (SOL 1 & SOL 2) ===");
            console.log(
                  JSON.stringify(
                        {
                              solution_1: payload.codingEval.sandbox.solution_1,
                              solution_2: payload.codingEval.sandbox.solution_2,
                        },
                        null,
                        2
                  )
            );

            console.log("\n=== JUDGE & AUDIT ===");
            console.log(
                  JSON.stringify(
                        {
                              winner: payload.codingEval.winner,
                              solution_1_score: payload.codingEval.solution_1_score,
                              solution_2_score: payload.codingEval.solution_2_score,
                              solution_1_reasoning: payload.codingEval.solution_1_reasoning,
                              solution_2_reasoning: payload.codingEval.solution_2_reasoning,
                              verdict: payload.codingEval.verdict,
                              audit: payload.codingEval.audit,
                              timings: payload.timings,
                        },
                        null,
                        2
                  )
            );
      } finally {
            (modelRegistry as { get: (name: string) => unknown }).get = originalGet;
      }
}

runCodingGraphJsTest().catch((err) => {
      console.error("Coding graph JS test failed:", err);
      process.exit(1);
});