export interface DiffLine {
  type: "equal" | "add" | "remove";
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

// Computes an anchored line-by-line LCS diff between two text artifacts.
export function computeLineDiff(leftText: string, rightText: string): DiffLine[] {
  const a = leftText.replace(/\r\n/g, "\n").split("\n");
  const b = rightText.replace(/\r\n/g, "\n").split("\n");
  const m = a.length;
  const n = b.length;

  // Guard against huge outputs to keep UI responsive.
  if (m * n > 250000) {
    const out: DiffLine[] = [];
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i++) {
      if (i < m && i < n && a[i] === b[i]) {
        out.push({ type: "equal", text: a[i], oldLine: i + 1, newLine: i + 1 });
      } else {
        if (i < m) out.push({ type: "remove", text: a[i], oldLine: i + 1, newLine: null });
        if (i < n) out.push({ type: "add", text: b[i], oldLine: null, newLine: i + 1 });
      }
    }
    return out;
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let oldLine = 1;
  let newLine = 1;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: "equal", text: a[i], oldLine, newLine });
      i += 1;
      j += 1;
      oldLine += 1;
      newLine += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: "remove", text: a[i], oldLine, newLine: null });
      i += 1;
      oldLine += 1;
    } else {
      result.push({ type: "add", text: b[j], oldLine: null, newLine });
      j += 1;
      newLine += 1;
    }
  }

  while (i < m) {
    result.push({ type: "remove", text: a[i], oldLine, newLine: null });
    i += 1;
    oldLine += 1;
  }
  while (j < n) {
    result.push({ type: "add", text: b[j], oldLine: null, newLine });
    j += 1;
    newLine += 1;
  }

  return result;
}

// Detects unclosed fenced code blocks or unbalanced braces indicative of truncated/broken code output.
export function detectTruncatedOutput(text: string): string | null {
  if (!text || !text.trim()) return null;
  const fenceMatches = text.match(/```/g);
  if (fenceMatches && fenceMatches.length % 2 === 1) {
    return "Unclosed code fence detected — output may be truncated.";
  }

  let braceBalance = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") braceBalance += 1;
    else if (ch === "}") braceBalance -= 1;
  }
  if (braceBalance > 1) {
    return "Unbalanced braces detected — potential SyntaxError or truncated response.";
  }
  return null;
}
