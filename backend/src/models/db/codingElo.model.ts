import mongoose from "mongoose";
import { BattleRun } from "../../models/db/battleRun.model.js";
import config from "../../config/config.js";

const MONGO_URI = config.DATABASE_URL || process.env.MONGO_URI || "";

const sampleCodingRuns = [
      {
            mode: "coding",
            model_1: "GPT-OSS 120B",
            model_2: "Cohere",
            prompt:
                  "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
            runMetadata: {
                  mode: "coding",
                  isBenchmark: true,
                  scenarioId: "lc_0001_two_sum",
                  positionSwapped: false,
                  swapGroupId: "swap_lc_0001_gpt_cohere",
            },
            timings: {
                  generationTimeMs: {
                        solution_1: 3850,
                        solution_2: 4620,
                  },
                  totalTimeMs: 9840,
            },
            responseCharLengths: {
                  solution_1: 1120,
                  solution_2: 1390,
            },
            codingEval: {
                  winner: "solution_1",
                  solution_1_pass_rate: 1,
                  solution_2_pass_rate: 0.8,
                  solution_1_score: 9.5,
                  solution_2_score: 8,
                  edge_case_pass_rate: {
                        solution_1: 1,
                        solution_2: 0.6667,
                  },
                  sandbox: {
                        solution_1: {
                              passedCount: 10,
                              totalCount: 10,
                              passRate: 1,
                              edgeCasePassRate: 1,
                              allPassed: true,
                              suspiciousPass: false,
                              avgRuntimeMs: 72,
                        },
                        solution_2: {
                              passedCount: 8,
                              totalCount: 10,
                              passRate: 0.8,
                              edgeCasePassRate: 0.6667,
                              allPassed: false,
                              suspiciousPass: false,
                              avgRuntimeMs: 95,
                        },
                  },
                  audit: {
                        solution_1_suspicious_pass: false,
                        solution_2_suspicious_pass: false,
                        solution_leak_detected: false,
                  },
            },
      },
      {
            mode: "coding",
            model_1: "Cohere",
            model_2: "NVIDIA: Nemotron 3.5 Super VL",
            prompt:
                  "Given a string s containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid.",
            runMetadata: {
                  mode: "coding",
                  isBenchmark: true,
                  scenarioId: "lc_0020_valid_parentheses",
                  positionSwapped: false,
                  swapGroupId: "swap_lc_0020_cohere_nvidia",
            },
            timings: {
                  generationTimeMs: {
                        solution_1: 4910,
                        solution_2: 16400,
                  },
                  totalTimeMs: 22510,
            },
            responseCharLengths: {
                  solution_1: 1280,
                  solution_2: 1760,
            },
            codingEval: {
                  winner: "solution_2",
                  solution_1_pass_rate: 1,
                  solution_2_pass_rate: 1,
                  solution_1_score: 8.5,
                  solution_2_score: 9,
                  edge_case_pass_rate: {
                        solution_1: 0.6667,
                        solution_2: 1,
                  },
                  sandbox: {
                        solution_1: {
                              passedCount: 10,
                              totalCount: 10,
                              passRate: 1,
                              edgeCasePassRate: 0.6667,
                              allPassed: true,
                              suspiciousPass: false,
                              avgRuntimeMs: 88,
                        },
                        solution_2: {
                              passedCount: 10,
                              totalCount: 10,
                              passRate: 1,
                              edgeCasePassRate: 1,
                              allPassed: true,
                              suspiciousPass: false,
                              avgRuntimeMs: 104,
                        },
                  },
                  audit: {
                        solution_1_suspicious_pass: false,
                        solution_2_suspicious_pass: false,
                        solution_leak_detected: false,
                  },
            },
      },
      {
            mode: "coding",
            model_1: "GPT-OSS 120B",
            model_2: "NVIDIA: Nemotron 3.5 Super VL",
            prompt:
                  "Given an integer array nums, find the subarray with the largest sum, and return its sum.",
            runMetadata: {
                  mode: "coding",
                  isBenchmark: true,
                  scenarioId: "lc_0053_maximum_subarray",
                  positionSwapped: false,
                  swapGroupId: "swap_lc_0053_gpt_nvidia",
            },
            timings: {
                  generationTimeMs: {
                        solution_1: 4120,
                        solution_2: 17850,
                  },
                  totalTimeMs: 23190,
            },
            responseCharLengths: {
                  solution_1: 1410,
                  solution_2: 1920,
            },
            codingEval: {
                  winner: "solution_1",
                  solution_1_pass_rate: 1,
                  solution_2_pass_rate: 1,
                  solution_1_score: 9,
                  solution_2_score: 9.5,
                  edge_case_pass_rate: {
                        solution_1: 1,
                        solution_2: 1,
                  },
                  sandbox: {
                        solution_1: {
                              passedCount: 10,
                              totalCount: 10,
                              passRate: 1,
                              edgeCasePassRate: 1,
                              allPassed: true,
                              suspiciousPass: false,
                              avgRuntimeMs: 79,
                        },
                        solution_2: {
                              passedCount: 10,
                              totalCount: 10,
                              passRate: 1,
                              edgeCasePassRate: 1,
                              allPassed: true,
                              suspiciousPass: false,
                              avgRuntimeMs: 92,
                        },
                  },
                  audit: {
                        solution_1_suspicious_pass: false,
                        solution_2_suspicious_pass: false,
                        solution_leak_detected: false,
                  },
            },
      },
      {
            mode: "coding",
            model_1: "NVIDIA: Nemotron 3.5 Super VL",
            model_2: "Cohere",
            prompt:
                  "Given an array of strings strs, group the anagrams together. You can return the answer in any order.",
            runMetadata: {
                  mode: "coding",
                  isBenchmark: true,
                  scenarioId: "lc_0049_group_anagrams",
                  positionSwapped: false,
                  swapGroupId: "swap_lc_0049_nvidia_cohere",
            },
            timings: {
                  generationTimeMs: {
                        solution_1: 18900,
                        solution_2: 5140,
                  },
                  totalTimeMs: 25420,
            },
            responseCharLengths: {
                  solution_1: 1840,
                  solution_2: 1350,
            },
            codingEval: {
                  winner: "solution_1",
                  solution_1_pass_rate: 0.8,
                  solution_2_pass_rate: 0.6,
                  solution_1_score: 8.5,
                  solution_2_score: 6.5,
                  edge_case_pass_rate: {
                        solution_1: 0.6667,
                        solution_2: 0.3333,
                  },
                  sandbox: {
                        solution_1: {
                              passedCount: 8,
                              totalCount: 10,
                              passRate: 0.8,
                              edgeCasePassRate: 0.6667,
                              allPassed: false,
                              suspiciousPass: false,
                              avgRuntimeMs: 115,
                        },
                        solution_2: {
                              passedCount: 6,
                              totalCount: 10,
                              passRate: 0.6,
                              edgeCasePassRate: 0.3333,
                              allPassed: false,
                              suspiciousPass: false,
                              avgRuntimeMs: 108,
                        },
                  },
                  audit: {
                        solution_1_suspicious_pass: false,
                        solution_2_suspicious_pass: false,
                        solution_leak_detected: false,
                  },
            },
      },
      {
            mode: "coding",
            model_1: "GPT-OSS 120B",
            model_2: "Particle AI: Particle-1",
            prompt:
                  "You are given an array prices where prices[i] is the price of a given stock on the ith day. Maximize profit with a single buy and sell.",
            runMetadata: {
                  mode: "coding",
                  isBenchmark: true,
                  scenarioId: "lc_0121_best_time_to_buy_and_sell_stock",
                  positionSwapped: false,
                  swapGroupId: "swap_lc_0121_gpt_particle",
            },
            timings: {
                  generationTimeMs: {
                        solution_1: 3690,
                        solution_2: 29400,
                  },
                  totalTimeMs: 34210,
            },
            responseCharLengths: {
                  solution_1: 1190,
                  solution_2: 2110,
            },
            codingEval: {
                  winner: "solution_1",
                  solution_1_pass_rate: 1,
                  solution_2_pass_rate: 0.4,
                  solution_1_score: 9,
                  solution_2_score: 5.5,
                  edge_case_pass_rate: {
                        solution_1: 1,
                        solution_2: 0,
                  },
                  sandbox: {
                        solution_1: {
                              passedCount: 10,
                              totalCount: 10,
                              passRate: 1,
                              edgeCasePassRate: 1,
                              allPassed: true,
                              suspiciousPass: false,
                              avgRuntimeMs: 68,
                        },
                        solution_2: {
                              passedCount: 4,
                              totalCount: 10,
                              passRate: 0.4,
                              edgeCasePassRate: 0,
                              allPassed: false,
                              suspiciousPass: false,
                              avgRuntimeMs: 142,
                        },
                  },
                  audit: {
                        solution_1_suspicious_pass: false,
                        solution_2_suspicious_pass: false,
                        solution_leak_detected: false,
                  },
            },
      },
      {
            mode: "coding",
            model_1: "Cohere",
            model_2: "GPT-OSS 120B",
            prompt:
                  "Given an m x n 2D binary grid grid which represents a map of '1's (land) and '0's (water), return the number of islands.",
            runMetadata: {
                  mode: "coding",
                  isBenchmark: true,
                  scenarioId: "lc_0200_number_of_islands",
                  positionSwapped: true,
                  swapGroupId: "swap_lc_0200_cohere_gpt",
            },
            timings: {
                  generationTimeMs: {
                        solution_1: 5480,
                        solution_2: 4310,
                  },
                  totalTimeMs: 11260,
            },
            responseCharLengths: {
                  solution_1: 1560,
                  solution_2: 1490,
            },
            codingEval: {
                  winner: "solution_2",
                  solution_1_pass_rate: 0.6,
                  solution_2_pass_rate: 0.8,
                  solution_1_score: 7.5,
                  solution_2_score: 8.5,
                  edge_case_pass_rate: {
                        solution_1: 0.6667,
                        solution_2: 0.6667,
                  },
                  sandbox: {
                        solution_1: {
                              passedCount: 6,
                              totalCount: 10,
                              passRate: 0.6,
                              edgeCasePassRate: 0.6667,
                              allPassed: false,
                              suspiciousPass: false,
                              avgRuntimeMs: 124,
                        },
                        solution_2: {
                              passedCount: 8,
                              totalCount: 10,
                              passRate: 0.8,
                              edgeCasePassRate: 0.6667,
                              allPassed: false,
                              suspiciousPass: false,
                              avgRuntimeMs: 96,
                        },
                  },
                  audit: {
                        solution_1_suspicious_pass: false,
                        solution_2_suspicious_pass: false,
                        solution_leak_detected: false,
                  },
            },
      },
];

async function runSeed() {
      if (!MONGO_URI) {
            throw new Error("Missing MONGODB_URI or MONGO_URI in environment");
      }
      await mongoose.connect(MONGO_URI);
      const inserted = await BattleRun.insertMany(sampleCodingRuns);
      console.log(`Inserted ${inserted.length} coding runs`);
      await mongoose.disconnect();
}

runSeed().catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
});