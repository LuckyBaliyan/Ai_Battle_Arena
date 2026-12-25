/**
 * Parses a single value token into a typed JS value (number, float, boolean, array, object, or string).
 */
export function parseLiteralValue(raw: string): unknown {
      const trimmed = raw.trim();
      if (!trimmed) return "";

      if (trimmed === "true") return true;
      if (trimmed === "false") return false;
      if (trimmed === "null") return null;

      if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
            const num = Number(trimmed);
            if (Number.isFinite(num)) return num;
      }

      if (
            (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
            (trimmed.startsWith("'") && trimmed.endsWith("'"))
      ) {
            return trimmed.slice(1, -1);
      }

      if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
            try {
                  return JSON.parse(trimmed);
            } catch {
                  // Handle space-separated arrays like "[1 2 3]"
                  const inner = trimmed.slice(1, -1).trim();
                  if (!inner) return [];
                  return inner.split(/[\s,]+/).map((part) => parseLiteralValue(part));
            }
      }

      if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
            try {
                  return JSON.parse(trimmed);
            } catch {
                  return trimmed;
            }
      }

      return trimmed;
}

/**
 * Splits a top-level comma/space separated assignment string without splitting inside quotes or brackets.
 */
function splitNamedAssignments(raw: string): Array<{ key: string; value: string }> | null {
      const assignRegex = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*/g;
      const matches: Array<{ key: string; start: number; valueStart: number }> = [];

      let match: RegExpExecArray | null;
      while ((match = assignRegex.exec(raw)) !== null) {
            // Ignore '=' inside quotes or brackets by checking nesting depth before match.index
            let depth = 0;
            let inQuote: string | null = null;
            for (let i = 0; i < match.index; i++) {
                  const ch = raw[i];
                  if (inQuote) {
                        if (ch === inQuote && raw[i - 1] !== "\\") inQuote = null;
                  } else if (ch === '"' || ch === "'") {
                        inQuote = ch;
                  } else if (ch === "[" || ch === "{" || ch === "(") {
                        depth++;
                  } else if (ch === "]" || ch === "}" || ch === ")") {
                        depth = Math.max(0, depth - 1);
                  }
            }
            if (depth === 0 && !inQuote) {
                  matches.push({
                        key: match[1],
                        start: match.index,
                        valueStart: match.index + match[0].length,
                  });
            }
      }

      if (matches.length === 0) return null;

      return matches.map((m, idx) => {
            const end = idx + 1 < matches.length ? matches[idx + 1].start : raw.length;
            const value = raw.slice(m.valueStart, end).replace(/,\s*$/, "").trim();
            return { key: m.key, value };
      });
}

/**
 * Splits top-level comma-separated values while respecting brackets and quotes.
 */
function splitTopLevelCommas(raw: string): string[] {
      const parts: string[] = [];
      let current = "";
      let depth = 0;
      let inQuote: string | null = null;

      for (let i = 0; i < raw.length; i++) {
            const ch = raw[i];
            if (inQuote) {
                  current += ch;
                  if (ch === inQuote && raw[i - 1] !== "\\") inQuote = null;
                  continue;
            }
            if (ch === '"' || ch === "'") {
                  inQuote = ch;
                  current += ch;
                  continue;
            }
            if (ch === "[" || ch === "{" || ch === "(") depth++;
            if (ch === "]" || ch === "}" || ch === ")") depth = Math.max(0, depth - 1);

            if (ch === "," && depth === 0) {
                  if (current.trim()) parts.push(current.trim());
                  current = "";
                  continue;
            }
            current += ch;
      }

      if (current.trim()) parts.push(current.trim());
      return parts;
}

/**
 * Parses any frontend test-case input string into typed arguments for function-entrypoint execution.
 */
export function parseInputArgs(rawInput: string): unknown[] {
      const trimmed = rawInput.trim();
      if (!trimmed) return [""];

      const assignments = splitNamedAssignments(trimmed);
      if (assignments && assignments.length > 0) {
            return assignments.map((a) => parseLiteralValue(a.value));
      }

      // Single JSON array/object/string/number/boolean
      if (
            (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
            (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
            (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
            (trimmed.startsWith("'") && trimmed.endsWith("'"))
      ) {
            return [parseLiteralValue(trimmed)];
      }

      if (!trimmed.includes("\n") && trimmed.includes(",")) {
            const parts = splitTopLevelCommas(trimmed);
            if (parts.length > 1) {
                  return parts.map((p) => parseLiteralValue(p));
            }
      }

      return [parseLiteralValue(trimmed)];
}

/**
 * Flattens a parsed JS value into clean whitespace-separated tokens for stdin-based programs.
 */
function flattenValueToStdin(val: unknown): string {
      if (Array.isArray(val)) {
            return val.map((v) => flattenValueToStdin(v)).join(" ");
      }
      if (val && typeof val === "object") {
            return JSON.stringify(val);
      }
      return String(val ?? "");
}

/**
 * Normalizes any frontend input string (named variables, JSON, quotes, or raw stdin) into clean stdin.
 */
export function normalizeStdinInput(rawInput: string): string {
      const trimmed = rawInput.replace(/\r\n/g, "\n").trim();
      if (!trimmed) return "";

      // 1. Named assignments like "n = 3 k = 2 a = [1 2 3]" or "s = \"(()\""
      const assignments = splitNamedAssignments(trimmed);
      if (assignments && assignments.length > 0) {
            return (
                  assignments
                        .map((a) => flattenValueToStdin(parseLiteralValue(a.value)))
                        .join(" ") + "\n"
            );
      }

      // 2. Quoted single string like "\"(()\""
      if (
            (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
            (trimmed.startsWith("'") && trimmed.endsWith("'"))
      ) {
            return trimmed.slice(1, -1) + "\n";
      }

      // 3. Single-line JSON array like "[1, 2, 3]" -> "1 2 3"
      if (!trimmed.includes("\n") && trimmed.startsWith("[") && trimmed.endsWith("]")) {
            const parsed = parseLiteralValue(trimmed);
            if (Array.isArray(parsed)) {
                  return flattenValueToStdin(parsed) + "\n";
            }
      }

      return trimmed + "\n";
}

/**
 * Normalizes program output for comparison, handling whitespace, quotes, and JSON array spacing.
 */
export function normalizeOutputForCompare(value: string): string {
      const trimmed = value.replace(/\r\n/g, "\n").trim();
      if (!trimmed) return "";

      if (
            (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
            (trimmed.startsWith("'") && trimmed.endsWith("'"))
      ) {
            return trimmed.slice(1, -1).trim();
      }

      if (
            (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
            (trimmed.startsWith("{") && trimmed.endsWith("}"))
      ) {
            try {
                  return JSON.stringify(JSON.parse(trimmed));
            } catch {
                  return trimmed.replace(/\s+/g, " ");
            }
      }

      return trimmed
            .split("\n")
            .map((line) => line.trim().replace(/\s+/g, " "))
            .join("\n");
}

/**
 * Compares actual sandbox stdout against expected test-case output with format-safe normalization.
 */
export function outputsMatch(actual: string, expected: string): boolean {
      const normActual = normalizeOutputForCompare(actual);
      const normExpected = normalizeOutputForCompare(expected);
      if (normActual === normExpected) return true;

      // Also allow space-separated vs newline-separated token equivalence when token sequences match
      const actualTokens = normActual.split(/\s+/).filter(Boolean);
      const expectedTokens = normExpected.split(/\s+/).filter(Boolean);
      if (
            actualTokens.length > 0 &&
            actualTokens.length === expectedTokens.length &&
            actualTokens.every((tok, idx) => tok === expectedTokens[idx])
      ) {
            return true;
      }

      return false;
}
