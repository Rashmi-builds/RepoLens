import type { SnapshotSourceFile, SnapshotTreeEntry } from "@/types/analysis";

export const MAX_FINDINGS = 100;
export const MAX_FINDINGS_PER_RULE = 20;
export const MAX_FINDING_EXCERPT_LENGTH = 160;

export const JS_TS_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
]);

export const TS_EXTENSIONS = new Set([".ts", ".tsx", ".mts", ".cts"]);

export const CODE_EXTENSIONS = new Set([
  ...JS_TS_EXTENSIONS,
  ".py",
  ".rb",
  ".go",
  ".rs",
  ".java",
  ".kt",
  ".kts",
  ".swift",
  ".c",
  ".h",
  ".cc",
  ".cpp",
  ".cxx",
  ".hpp",
  ".cs",
  ".php",
  ".vue",
  ".svelte",
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".sass",
  ".less",
  ".sql",
  ".sh",
  ".bash",
  ".zsh",
  ".ps1",
  ".graphql",
  ".gql",
  ".dart",
  ".scala",
  ".ex",
  ".exs",
  ".lua",
  ".r",
]);

export type SnapshotAnalysisInput = {
  commitSha: string;
  tree: SnapshotTreeEntry[];
  sourceFiles: SnapshotSourceFile[];
  fileCount: number;
  sourceFileCount: number;
  retainedBytes: number;
  treeTruncated: boolean;
};

export function basenameOf(path: string): string {
  const segments = path.split("/");
  return segments[segments.length - 1] ?? path;
}

export function extensionOf(path: string): string {
  const basename = basenameOf(path).toLowerCase();
  const dotIndex = basename.lastIndexOf(".");
  if (dotIndex <= 0) return "";
  return basename.slice(dotIndex);
}

export function splitLines(content: string): string[] {
  return content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
}

export function isJavaScriptPath(path: string): boolean {
  return JS_TS_EXTENSIONS.has(extensionOf(path));
}

export function isTypeScriptPath(path: string): boolean {
  return TS_EXTENSIONS.has(extensionOf(path));
}

export function isCodePath(path: string): boolean {
  return CODE_EXTENSIONS.has(extensionOf(path));
}

export function isTestPath(path: string): boolean {
  const lower = path.toLowerCase();
  const segments = lower.split("/");
  const basename = segments[segments.length - 1] ?? "";

  if (
    segments.some((segment) =>
      ["test", "tests", "__tests__", "spec", "specs", "__fixtures__", "fixtures"].includes(segment),
    )
  ) {
    return true;
  }

  return (
    /\.(?:test|spec)\.[^.]+$/.test(basename) ||
    /^test_.+\.py$/.test(basename) ||
    /_test\.go$/.test(basename) ||
    /_spec\.rb$/.test(basename)
  );
}

export function isExampleOrFixturePath(path: string): boolean {
  if (isTestPath(path)) return true;

  const segments = path.toLowerCase().split("/");
  return segments.some((segment) =>
    [
      "test",
      "tests",
      "__tests__",
      "spec",
      "specs",
      "fixtures",
      "__fixtures__",
      "example",
      "examples",
      "demo",
      "demos",
    ].includes(segment),
  );
}

export function isConfigPath(path: string): boolean {
  const basename = basenameOf(path).toLowerCase();
  return (
    /\.(?:config|conf)\.[^.]+$/.test(basename) ||
    basename.startsWith(".eslintrc") ||
    basename.startsWith(".prettierrc") ||
    basename === "tsconfig.json" ||
    basename === "jsconfig.json"
  );
}

export function redactSecrets(value: string): string {
  return value
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, "[redacted]")
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[redacted]")
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, "[redacted]")
    .replace(
      /((?:api[_-]?key|secret|token|password|passwd|pwd)\s*[:=]\s*["']?)[^\s"',;]{8,}/gi,
      "$1[redacted]",
    );
}

export function sanitizeExcerpt(value: string, maxLength = MAX_FINDING_EXCERPT_LENGTH): string {
  const compact = redactSecrets(value.replace(/\s+/g, " ").trim());
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, Math.max(0, maxLength - 3))}...`;
}

/**
 * Replaces comments and string/template contents with spaces while keeping
 * line breaks intact, so line-oriented rules can ignore obvious literals.
 */
export function maskJavaScriptCommentsAndStrings(content: string): string[] {
  const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines: string[] = [];
  let current = "";
  let state: "normal" | "single" | "double" | "template" | "line-comment" | "block-comment" =
    "normal";

  for (let index = 0; index < normalized.length; index += 1) {
    const char = normalized[index];

    if (state === "line-comment") {
      if (char === "\n") {
        lines.push(current);
        current = "";
        state = "normal";
      } else {
        current += " ";
      }
      continue;
    }

    if (state === "block-comment") {
      if (char === "*" && normalized[index + 1] === "/") {
        current += "  ";
        index += 1;
        state = "normal";
      } else if (char === "\n") {
        lines.push(current);
        current = "";
      } else {
        current += " ";
      }
      continue;
    }

    if (state === "single" || state === "double" || state === "template") {
      const quote = state === "single" ? "'" : state === "double" ? '"' : "`";

      if (char === "\\") {
        current += " ";
        if (index + 1 < normalized.length) {
          const next = normalized[index + 1];
          index += 1;
          if (next === "\n") {
            lines.push(current);
            current = "";
          } else {
            current += " ";
          }
        }
        continue;
      }

      if (char === quote) {
        current += " ";
        state = "normal";
        continue;
      }

      if (char === "\n") {
        lines.push(current);
        current = "";
        if (state !== "template") state = "normal";
        continue;
      }

      current += " ";
      continue;
    }

    if (char === "/" && normalized[index + 1] === "/") {
      current += "  ";
      index += 1;
      state = "line-comment";
      continue;
    }

    if (char === "/" && normalized[index + 1] === "*") {
      current += "  ";
      index += 1;
      state = "block-comment";
      continue;
    }

    if (char === "'" || char === '"' || char === "`") {
      current += " ";
      state = char === "'" ? "single" : char === '"' ? "double" : "template";
      continue;
    }

    if (char === "\n") {
      lines.push(current);
      current = "";
      continue;
    }

    current += char ?? "";
  }

  lines.push(current);
  return lines;
}
