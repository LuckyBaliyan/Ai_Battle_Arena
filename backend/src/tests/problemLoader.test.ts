import { loadAndPrepareCodingProblem } from "../services/coding/problemLoader.service.js";

async function runLoaderTests() {
      console.log("=== Test 1: Normal Problem + Provided Test Cases ===");
      const res1 = await loadAndPrepareCodingProblem({
            title: "Two Sum",
            prompt:
                  "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
            language: "python",
            difficulty: "easy",
            releaseDate: "2023-06-15",
            testCases: [
                  { input: "[2,7,11,15]\n9", expectedOutput: "[0,1]", isEdgeCase: false },
                  { input: "[3,3]\n6", expectedOutput: "[0,1]", isEdgeCase: true },
            ],
      });
      console.log(JSON.stringify(res1, null, 2));

      console.log("\n=== Test 2: Solution Leak Detection ===");
      const res2 = await loadAndPrepareCodingProblem({
            prompt: `Fix bug in reverse helper.
Here is the solution:
\`\`\`python
def reverse_list(arr):
    return arr[::-1]
\`\`\``,
            language: "python",
            testCases: [],
      });
      console.log({
            solutionLeakDetected: res2.solutionLeakDetected,
            leakSignals: res2.leakSignals,
      });

      console.log("\n=== Test 3: Cutoff Date Flag (Before vs After 2024-05-01) ===");
      const resBefore = await loadAndPrepareCodingProblem({
            prompt: "Old problem statement",
            language: "cpp",
            releaseDate: "2023-10-01",
            testCases: [],
      });
      const resAfter = await loadAndPrepareCodingProblem({
            prompt: "New problem statement",
            language: "cpp",
            releaseDate: "2025-03-10",
            testCases: [],
      });
      console.log({
            beforeCutoff: resBefore.afterModelCutoff,
            afterCutoff: resAfter.afterModelCutoff,
      });

      console.log("\n=== Test 4: URL Fallback When Fetch Fails / Is Blocked ===");
      const resUrl = await loadAndPrepareCodingProblem({
            sourceUrl: "https://example.invalid/non-existent-problem-12345",
            language: "javascript",
            testCases: [],
      });
      console.log({
            scenarioId: resUrl.scenarioId,
            promptPreview: resUrl.prompt.slice(0, 120),
      });
}

runLoaderTests().catch((err) => {
      console.error("Test failed:", err);
      process.exit(1);
});