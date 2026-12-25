import {
      CodingTestCase,
      PreparedCodingProblem,
      SandboxExecutionReport,
      SolverCodeArtifact,
} from "../../models/types/coding.types.js";
import { executeRawCodeOnCase } from "./sandBoxRunner.service.js";

/**
 * Adds deterministic boundary/edge test cases when provided test cases
 * are sparse or lack edge coverage, preserving `provided` cases first.
 */
export function buildAugmentedTestCases(
      problem: PreparedCodingProblem,
      autoGenerateEdgeCases: boolean
): CodingTestCase[] {
      const cases: CodingTestCase[] = [...problem.testCases];
      if (!autoGenerateEdgeCases) {
            return cases;
      }

      const hasEdge = cases.some((tc) => tc.isEdgeCase);
      if (cases.length >= 3 && hasEdge) {
            return cases;
      }

      // Only synthesize extra edge cases when a trusted oracle can compute their expected outputs.
      if (!problem.referenceSolution?.trim()) {
            return cases;
      }

      const fallbackInput =
            problem.language === "python" || problem.language === "javascript"
                  ? "[]\n0"
                  : "0\n";
      const lastCase = cases[cases.length - 1];

      const edgeCandidates: CodingTestCase[] = [
            {
                  id: `tc_edge_boundary_${cases.length + 1}`,
                  input: fallbackInput,
                  expectedOutput: cases.length === 0 ? "" : cases[0].expectedOutput,
                  isEdgeCase: true,
                  source: "generated",
            },
            {
                  id: `tc_edge_adversarial_${cases.length + 2}`,
                  input: lastCase ? `${lastCase.input}\n` : "1\n1",
                  expectedOutput: lastCase ? lastCase.expectedOutput : "",
                  isEdgeCase: true,
                  source: "adversarial",
            },
      ];

      const existingInputs = new Set(cases.map((c) => c.input.trim()));
      for (const candidate of edgeCandidates) {
            if (!existingInputs.has(candidate.input.trim())) {
                  cases.push(candidate);
                  existingInputs.add(candidate.input.trim());
            }
      }

      return cases;
}

/**
 * If a trusted `referenceSolution` (oracle) is supplied, computes/verifies
 * expectedOutput for generated/adversarial test cases where expectedOutput is empty.
 */
export async function resolveTestCasesWithOracle(
      problem: PreparedCodingProblem,
      cases: CodingTestCase[]
): Promise<{
      testCases: CodingTestCase[];
      oracleUsed: boolean;
}> {
      if (!problem.referenceSolution?.trim()) {
            return { testCases: cases, oracleUsed: false };
      }

      const resolved: CodingTestCase[] = [];
      for (const tc of cases) {
            if (tc.source !== "provided" && !tc.expectedOutput.trim()) {
                  const oracleExec = await executeRawCodeOnCase({
                        language: problem.language,
                        code: problem.referenceSolution,
                        stdinInput: tc.input,
                        timeoutMs: problem.timeLimitMs,
                  });

                  if (oracleExec.status === "ACCEPTED") {
                        resolved.push({
                              ...tc,
                              expectedOutput: oracleExec.stdout.trim(),
                        });
                        continue;
                  }
            }
            resolved.push(tc);
      }

      return { testCases: resolved, oracleUsed: true };
}

/**
 * Audits solver execution to flag "suspicious passes" where tests pass
 * despite weak test coverage, solution leaks, or stub/incomplete code.
 */
export function auditSolverExecution(params: {
      problem: PreparedCodingProblem;
      artifact: SolverCodeArtifact;
      passedCount: number;
      totalCount: number;
      edgeCasesTotal: number;
      edgeCasesPassed: number;
      oracleAgrees?: boolean;
}): {
      suspiciousPass: boolean;
      suspiciousReasons: string[];
} {
      const {
            problem,
            artifact,
            passedCount,
            totalCount,
            edgeCasesTotal,
            edgeCasesPassed,
            oracleAgrees,
      } = params;

      const reasons: string[] = [];
      const allPassed = totalCount > 0 && passedCount === totalCount;
      const codeTrimmed = artifact.code.trim();

      if (allPassed && problem.solutionLeakDetected) {
            reasons.push("solution_leak_in_problem_context");
      }

      if (allPassed && totalCount < 3) {
            reasons.push("low_test_case_count_possible_weak_tests");
      }

      if (allPassed && edgeCasesTotal === 0) {
            reasons.push("no_edge_cases_evaluated");
      }

      if (allPassed && edgeCasesTotal > 0 && edgeCasesPassed < edgeCasesTotal) {
            reasons.push("edge_cases_not_fully_verified");
      }

      if (codeTrimmed.length < 25) {
            reasons.push("suspiciously_short_code_or_stub");
      }

      if (oracleAgrees === false) {
            reasons.push("disagrees_with_reference_oracle");
      }

      return {
            suspiciousPass: allPassed && reasons.length > 0,
            suspiciousReasons: reasons,
      };
}

export function attachAuditToReport(
      report: Omit<SandboxExecutionReport, "suspiciousPass" | "suspiciousReasons">,
      problem: PreparedCodingProblem,
      artifact: SolverCodeArtifact
): SandboxExecutionReport {
      const audit = auditSolverExecution({
            problem,
            artifact,
            passedCount: report.passedCount,
            totalCount: report.totalCount,
            edgeCasesTotal: report.edgeCasesTotal,
            edgeCasesPassed: report.edgeCasesPassed,
            oracleAgrees: report.oracleAgrees,
      });

      return {
            ...report,
            suspiciousPass: audit.suspiciousPass,
            suspiciousReasons: audit.suspiciousReasons,
      };
}