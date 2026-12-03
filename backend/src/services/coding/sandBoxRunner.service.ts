import { spawn } from "child_process";
import {
      CodingLanguage,
      PreparedCodingProblem,
      SandboxCaseResult,
      SandboxCaseStatus,
      SandboxExecutionReport,
      SolverCodeArtifact,
} from "../../models/types/coding.types.js";
import {
      attachAuditToReport,
      buildAugmentedTestCases,
      resolveTestCasesWithOracle,
} from "../coding/testAndAudit.service.js";

function normalizeOutput(value: string): string {
      return value.replace(/\r\n/g, "\n").trim();
}

function spawnSandboxedProcess(params: {
      command: string;
      args: string[];
      stdinInput: string;
      timeoutMs: number;
}): Promise<{
      status: SandboxCaseStatus;
      stdout: string;
      stderr: string;
      runtimeMs: number;
}> {
      const { command, args, stdinInput, timeoutMs } = params;
      const startedAt = performance.now();

      return new Promise((resolve) => {
            let stdout = "";
            let stderr = "";
            let timedOut = false;
            let finished = false;

            const child = spawn(command, args, {
                  stdio: ["pipe", "pipe", "pipe"],
                  windowsHide: true,
            });

            const timer = setTimeout(() => {
                  timedOut = true;
                  child.kill("SIGKILL");
            }, timeoutMs);

            child.stdout.on("data", (chunk) => {
                  stdout += chunk.toString();
            });

            child.stderr.on("data", (chunk) => {
                  stderr += chunk.toString();
            });

            child.on("error", (err) => {
                  if (finished) return;
                  finished = true;
                  clearTimeout(timer);
                  resolve({
                        status: "RUNTIME_ERROR",
                        stdout,
                        stderr: stderr || err.message,
                        runtimeMs: Math.round(performance.now() - startedAt),
                  });
            });

            child.on("close", (code) => {
                  if (finished) return;
                  finished = true;
                  clearTimeout(timer);
                  const runtimeMs = Math.round(performance.now() - startedAt);

                  if (timedOut) {
                        resolve({
                              status: "TIME_LIMIT_EXCEEDED",
                              stdout,
                              stderr: stderr || "Execution timed out",
                              runtimeMs,
                        });
                        return;
                  }

                  if (code !== 0) {
                        resolve({
                              status: "RUNTIME_ERROR",
                              stdout,
                              stderr,
                              runtimeMs,
                        });
                        return;
                  }

                  resolve({
                        status: "ACCEPTED",
                        stdout,
                        stderr,
                        runtimeMs,
                  });
            });

            try {
                  child.stdin.write(stdinInput);
                  child.stdin.end();
            } catch {
                  child.stdin.end();
            }
      });
}

export async function executeRawCodeOnCase(params: {
      language: CodingLanguage;
      code: string;
      stdinInput: string;
      timeoutMs: number;
}): Promise<{
      status: SandboxCaseStatus;
      stdout: string;
      stderr: string;
      runtimeMs: number;
}> {
      const { language, code, stdinInput, timeoutMs } = params;

      if (language === "python") {
            return spawnSandboxedProcess({
                  command: process.platform === "win32" ? "python" : "python3",
                  args: ["-c", code],
                  stdinInput,
                  timeoutMs,
            });
      }

      if (language === "javascript") {
            return spawnSandboxedProcess({
                  command: "node",
                  args: ["-e", code],
                  stdinInput,
                  timeoutMs,
            });
      }

      return {
            status: "RUNTIME_ERROR",
            stdout: "",
            stderr: `Local sandbox runner for '${language}' is not configured yet.`,
            runtimeMs: 0,
      };
}

export async function runSandboxForSolver(params: {
      problem: PreparedCodingProblem;
      artifact: SolverCodeArtifact;
      autoGenerateEdgeCases?: boolean;
}): Promise<SandboxExecutionReport> {
      const { problem, artifact, autoGenerateEdgeCases = true } = params;

      const augmented = buildAugmentedTestCases(problem, autoGenerateEdgeCases);
      const { testCases: finalCases, oracleUsed } = await resolveTestCasesWithOracle(
            problem,
            augmented
      );

      const caseResults: SandboxCaseResult[] = [];
      for (const tc of finalCases) {
            const rawExec = await executeRawCodeOnCase({
                  language: problem.language,
                  code: artifact.code,
                  stdinInput: tc.input,
                  timeoutMs: problem.timeLimitMs,
            });

            let status: SandboxCaseStatus = rawExec.status;
            let passed = false;

            if (rawExec.status === "ACCEPTED") {
                  if (normalizeOutput(rawExec.stdout) === normalizeOutput(tc.expectedOutput)) {
                        passed = true;
                        status = "ACCEPTED";
                  } else {
                        passed = false;
                        status = "WRONG_ANSWER";
                  }
            }

            caseResults.push({
                  testCaseId: tc.id,
                  isEdgeCase: tc.isEdgeCase,
                  passed,
                  status,
                  runtimeMs: rawExec.runtimeMs,
                  actualOutput: rawExec.stdout.trim(),
                  errorMessage: passed ? undefined : rawExec.stderr.trim() || undefined,
            });
      }

      const totalCount = caseResults.length;
      const passedCount = caseResults.filter((r) => r.passed).length;
      const edgeCases = caseResults.filter((r) => r.isEdgeCase);
      const edgeCasesTotal = edgeCases.length;
      const edgeCasesPassed = edgeCases.filter((r) => r.passed).length;

      const runtimes = caseResults.map((r) => r.runtimeMs);
      const maxRuntimeMs = runtimes.length > 0 ? Math.max(...runtimes) : 0;
      const avgRuntimeMs =
            runtimes.length > 0
                  ? Math.round(runtimes.reduce((sum, n) => sum + n, 0) / runtimes.length)
                  : 0;

      const oracleAgrees =
            oracleUsed && totalCount > 0 ? passedCount === totalCount : undefined;

      const baseReport: Omit<
            SandboxExecutionReport,
            "suspiciousPass" | "suspiciousReasons"
      > = {
            solverKey: artifact.solverKey,
            allPassed: totalCount > 0 && passedCount === totalCount,
            passedCount,
            totalCount,
            passRate: totalCount > 0 ? Number((passedCount / totalCount).toFixed(4)) : 0,
            edgeCasesPassed,
            edgeCasesTotal,
            edgeCasePassRate:
                  edgeCasesTotal > 0
                        ? Number((edgeCasesPassed / edgeCasesTotal).toFixed(4))
                        : 0,
            maxRuntimeMs,
            avgRuntimeMs,
            oracleAgrees,
            caseResults,
      };

      return attachAuditToReport(baseReport, problem, artifact);
}