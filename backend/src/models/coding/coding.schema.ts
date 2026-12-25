import { z } from "zod";

export const codingLanguageSchema = z.enum([
      "python",
      "javascript",
      "typescript",
      "java",
      "cpp",
]);

export const problemDifficultySchema = z.enum([
      "easy",
      "medium",
      "hard",
      "unknown",
]);

export const testCaseOriginSchema = z.enum([
      "provided",
      "generated",
      "adversarial",
]);

export const codingTestCaseSchema = z.object({
      id: z.string().min(1).optional(),
      input: z.string(),
      expectedOutput: z.string(),
      isEdgeCase: z.boolean().default(false),
      source: testCaseOriginSchema.default("provided"),
});

export const codingBattleRequestSchema = z
      .object({
            scenarioId: z.string().min(1).optional(),
            title: z.string().min(1).optional(),
            prompt: z.string().min(1).optional(),
            sourceUrl: z.string().url().optional(),
            scrapedContext: z.string().optional(),
            language: codingLanguageSchema.default("python"),
            entrypoint: z.string().min(1).optional(),
            category: z.string().min(1).default("coding"),
            difficulty: problemDifficultySchema.default("unknown"),
            releaseDate: z.string().optional(),
            timeLimitMs: z.number().int().positive().max(30000).default(2000),
            memoryLimitMb: z.number().int().positive().max(2048).default(256),
            testCases: z.array(codingTestCaseSchema).default([]),
            autoGenerateEdgeCases: z.boolean().default(true),
            referenceSolution: z.string().optional(),
            isBenchmark: z.boolean().default(false),
            swapGroupId: z.string().optional(),
            positionSwapped: z.boolean().optional(),
      })
      .refine(
            (data) => Boolean(data.prompt?.trim()) || Boolean(data.sourceUrl),
            {
                  message: "Either prompt or sourceUrl must be provided for coding mode.",
                  path: ["prompt"],
            }
      );

export const codingJudgeSchema = z.object({
      winner: z.enum(["solution_1", "solution_2"]),
      solution_1_score: z.number().min(0).max(10),
      solution_2_score: z.number().min(0).max(10),
      solution_1_reasoning: z.string().min(1),
      solution_2_reasoning: z.string().min(1),
      verdict: z.string().min(1),
});

export type CodingBattleRequestInput = z.infer<typeof codingBattleRequestSchema>;
export type CodingJudgeStructuredOutput = z.infer<typeof codingJudgeSchema>;

/**
 * Extracts fenced code if present; otherwise falls back to raw LLM output.
 */
export function extractCodeFromResponse(rawOutput: string): string {
      const fencedBlockRegex = /```(?:[a-zA-Z0-9_+-]+)?\n([\s\S]*?)```/g;
      const matches: string[] = [];
      let match: RegExpExecArray | null;

      while ((match = fencedBlockRegex.exec(rawOutput)) !== null) {
            if (match[1]?.trim()) {
                  matches.push(match[1].trim());
            }
      }

      if (matches.length > 0) {
            return matches.join("\n\n");
      }

      return rawOutput.trim();
}