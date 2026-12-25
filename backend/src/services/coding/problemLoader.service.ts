import {
      CodingBattleRequestInput,
      codingBattleRequestSchema,
} from "../../models/coding/coding.schema.js";
import { CodingTestCase, CodingLanguage, PreparedCodingProblem } from "../../models/types/coding.types.js";

const LEAK_PATTERNS: Array<{ label: string; regex: RegExp }> = [
      {
            label: "direct_solution_marker",
            regex: /\b(optimal solution|reference solution|here is the (?:complete )?(?:code|solution)|answer is)\b/i,
      },
      {
            label: "fenced_solution_in_problem",
            regex: /```(?:python|javascript|typescript|java|cpp|c\+\+)\n[\s\S]{30,}```/i,
      },
      {
            label: "patch_diff_in_problem",
            regex: /^(?:diff --git|@@\s+-\d+,\d+\s+\+\d+,\d+\s+@@)/m,
      },
];

const SUPPORTED_CODING_LANGUAGES: ReadonlySet<CodingLanguage> = new Set([
      "javascript",
      "python",
      "typescript",
      "java",
      "cpp",
]);


function normalizeCodingLanguage(rawLanguage?: string): CodingLanguage {
      const cleaned = rawLanguage?.trim().toLowerCase();
      if (cleaned === "js") return "javascript";
      if (cleaned === "py") return "python";
      if (cleaned === "ts") return "typescript";
      if (cleaned === "c++") return "cpp";

      if (cleaned && SUPPORTED_CODING_LANGUAGES.has(cleaned as CodingLanguage)) {
            return cleaned as CodingLanguage;
      }

      return "javascript";
}

function stripHtmlToText(html: string): string {
      return html
            .replace(/<script[\s\S]*?<\/script>/gi, " ")
            .replace(/<style[\s\S]*?<\/style>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/g, " ")
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/\s+/g, " ")
            .trim();
}

export async function tryFetchProblemTextFromUrl(
      url: string
): Promise<string | null> {
      try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);
            const res = await fetch(url, {
                  signal: controller.signal,
                  headers: {
                        "User-Agent": "IBattleRun-ProblemLoader/1.0",
                  },
            });
            clearTimeout(timeout);

            if (!res.ok) return null;
            const contentType = res.headers.get("content-type") ?? "";
            const rawBody = await res.text();
            const text = contentType.includes("html")
                  ? stripHtmlToText(rawBody)
                  : rawBody.trim();

            return text.length > 40 ? text.slice(0, 12000) : null;
      } catch {
            return null;
      }
}

export function detectSolutionLeak(text: string): {
      solutionLeakDetected: boolean;
      leakSignals: string[];
} {
      const leakSignals: string[] = [];

      for (const item of LEAK_PATTERNS) {
            if (item.regex.test(text)) {
                  leakSignals.push(item.label);
            }
      }

      return {
            solutionLeakDetected: leakSignals.length > 0,
            leakSignals,
      };
}

export function computeAfterCutoff(
      releaseDate?: string,
      cutoffIso = "2024-05-01"
): boolean | undefined {
      if (!releaseDate) return undefined;
      const parsedRelease = Date.parse(releaseDate);
      const parsedCutoff = Date.parse(cutoffIso);
      if (Number.isNaN(parsedRelease) || Number.isNaN(parsedCutoff)) {
            return undefined;
      }
      return parsedRelease > parsedCutoff;
}

function normalizeTestCases(
      rawCases: CodingBattleRequestInput["testCases"]
): CodingTestCase[] {
      return rawCases.map((tc, idx) => ({
            id: tc.id ?? `tc_${idx + 1}`,
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            isEdgeCase: tc.isEdgeCase,
            source: tc.source ?? "provided",
      }));
}

export async function loadAndPrepareCodingProblem(
      rawInput: unknown
): Promise<PreparedCodingProblem> {
      const parsed = codingBattleRequestSchema.parse(rawInput);

      const language: CodingLanguage = normalizeCodingLanguage(parsed.language);

      let statement = parsed.prompt?.trim() ?? "";
      if (!statement && parsed.sourceUrl) {
            const scraped = await tryFetchProblemTextFromUrl(parsed.sourceUrl);
            statement =
                  scraped ??
                  `Problem URL provided (${parsed.sourceUrl}), but automated extraction was restricted. Paste problem statement manually if needed.`;
      }

      const combinedLeakCheckText = [
            statement,
            parsed.scrapedContext ?? "",
      ]
            .filter(Boolean)
            .join("\n\n");

      const { solutionLeakDetected, leakSignals } = detectSolutionLeak(
            combinedLeakCheckText
      );

      const scenarioId =
            parsed.scenarioId ??
            `coding_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      return {
            scenarioId,
            category: parsed.category,
            title: parsed.title?.trim() || `Coding Task (${parsed.language})`,
            prompt: statement,
            sourceUrl: parsed.sourceUrl,
            language,
            entrypoint: parsed.entrypoint?.trim() || "solve",
            difficulty: parsed.difficulty,
            releaseDate: parsed.releaseDate,
            afterModelCutoff: computeAfterCutoff(parsed.releaseDate),
            timeLimitMs: parsed.timeLimitMs,
            memoryLimitMb: parsed.memoryLimitMb,
            testCases: normalizeTestCases(parsed.testCases),
            referenceSolution: parsed.referenceSolution,
            solutionLeakDetected,
            leakSignals,
      };
}