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
import {
      normalizeStdinInput,
      outputsMatch,
      parseInputArgs,
} from "./inputNormalizer.service.js";

/**
 * Strips ESM export keywords so CommonJS `node -e` can execute exported functions safely.
 */
function sanitizeJsForNode(code: string): string {
      return code
            .replace(/^\s*export\s+default\s+/gm, "")
            .replace(/^\s*export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, "");
}

/**
 * Detects whether the solver code reads from standard input.
 */
function codeUsesStdin(language: CodingLanguage, code: string): boolean {
      if (language === "python") {
            return /\b(sys\.stdin|input\s*\(|fileinput\b)/.test(code);
      }
      if (language === "javascript" || language === "typescript") {
            return /\b(process\.stdin|readline|readFileSync\s*\(\s*0|readFileSync\s*\(\s*['"]\/dev\/stdin['"])/.test(
                  code
            );
      }
      return true;
}

/**
 * Detects the callable entrypoint function name in the code (falling back to configured entrypoint).
 */
function resolveCallableName(
      language: CodingLanguage,
      code: string,
      preferredEntrypoint?: string
): string | null {
      const candidate = preferredEntrypoint?.trim() || "solve";
      if (language === "python") {
            const preferredMatch = new RegExp(`def\\s+${candidate}\\s*\\(`).test(code);
            if (preferredMatch) return candidate;
            const anyDef = /\bdef\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/.exec(code);
            return anyDef ? anyDef[1] : null;
      }

      const jsPreferred = new RegExp(
            `(?:function\\s+${candidate}\\b|(?:const|let|var)\\s+${candidate}\\s*=)`
      ).test(code);
      if (jsPreferred) return candidate;

      const anyFn =
            /(?:function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(|(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>)/.exec(
                  code
            );
      return anyFn ? anyFn[1] || anyFn[2] : null;
}

/**
 * Builds a runnable JS script that invokes a function entrypoint with parsed arguments when stdin is unused.
 */
function buildJsEntrypointWrapper(
      cleanCode: string,
      fnName: string,
      rawInput: string
): string {
      const argsJson = JSON.stringify(parseInputArgs(rawInput));
      return [
            cleanCode,
            "",
            `const __args = ${argsJson};`,
            `const __result = typeof ${fnName} === "function" ? ${fnName}(...__args) : undefined;`,
            `if (__result !== undefined) {`,
            `  console.log(typeof __result === "string" ? __result : JSON.stringify(__result));`,
            `}`,
      ].join("\n");
}

/**
 * Builds a runnable Python script that invokes a function entrypoint with parsed arguments when stdin is unused.
 */
function buildPythonEntrypointWrapper(
      code: string,
      fnName: string,
      rawInput: string
): string {
      const argsJson = JSON.stringify(parseInputArgs(rawInput));
      return [
            code,
            "",
            "import json as __json",
            `__args = __json.loads(${JSON.stringify(argsJson)})`,
            `__result = ${fnName}(*__args)`,
            "if __result is not None:",
            "    print(__result if isinstance(__result, str) else __json.dumps(__result))",
      ].join("\n");
}

/**
 * Spawns a child process with stdin input and enforces a hard timeout.
 */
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
                  try {
                        child.kill("SIGKILL");
                  } catch {
                        // Ignore kill errors if process already exited
                  }
                  if (!finished) {
                        finished = true;
                        resolve({
                              status: "TIME_LIMIT_EXCEEDED",
                              stdout,
                              stderr: stderr || "Execution timed out",
                              runtimeMs: Math.round(performance.now() - startedAt),
                        });
                  }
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

/**
 * Executes solver code against a single test case using either normalized stdin or an entrypoint harness.
 */
export async function executeRawCodeOnCase(params: {
      language: CodingLanguage;
      code: string;
      stdinInput: string;
      timeoutMs: number;
      entrypoint?: string;
}): Promise<{
      status: SandboxCaseStatus;
      stdout: string;
      stderr: string;
      runtimeMs: number;
}> {
      const { language, code, stdinInput, timeoutMs, entrypoint } = params;
      const usesStdin = codeUsesStdin(language, code);

      if (language === "python") {
            if (!usesStdin) {
                  const fnName = resolveCallableName(language, code, entrypoint);
                  if (fnName) {
                        return spawnSandboxedProcess({
                              command: process.platform === "win32" ? "python" : "python3",
                              args: ["-c", buildPythonEntrypointWrapper(code, fnName, stdinInput)],
                              stdinInput: "",
                              timeoutMs,
                        });
                  }
            }
            return spawnSandboxedProcess({
                  command: process.platform === "win32" ? "python" : "python3",
                  args: ["-c", code],
                  stdinInput: normalizeStdinInput(stdinInput),
                  timeoutMs,
            });
      }

      if (language === "javascript") {
            const cleanCode = sanitizeJsForNode(code);
            if (!usesStdin) {
                  const fnName = resolveCallableName(language, cleanCode, entrypoint);
                  if (fnName) {
                        return spawnSandboxedProcess({
                              command: "node",
                              args: ["-e", buildJsEntrypointWrapper(cleanCode, fnName, stdinInput)],
                              stdinInput: "",
                              timeoutMs,
                        });
                  }
            }
            return spawnSandboxedProcess({
                  command: "node",
                  args: ["-e", cleanCode],
                  stdinInput: normalizeStdinInput(stdinInput),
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

/**
 * Runs all prepared test cases for a solver artifact and attaches audit telemetry.
 */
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
                  entrypoint: problem.entrypoint,
            });

            let status: SandboxCaseStatus = rawExec.status;
            let passed = false;

            if (rawExec.status === "ACCEPTED") {
                  if (outputsMatch(rawExec.stdout, tc.expectedOutput)) {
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
