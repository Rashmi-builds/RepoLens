import type { SnapshotSourceFile, SnapshotTreeEntry } from "@/types/analysis";
import type { AnalysisFinding } from "@/types/report-analysis";

import {
  MAX_FINDINGS,
  MAX_FINDINGS_PER_RULE,
  basenameOf,
  isCodePath,
  isConfigPath,
  isExampleOrFixturePath,
  isJavaScriptPath,
  isTypeScriptPath,
  maskJavaScriptCommentsAndStrings,
  sanitizeExcerpt,
  splitLines,
} from "./snapshot-input";

type PreparedSource = {
  file: SnapshotSourceFile;
  lines: string[];
  maskedLines: string[] | null;
};

type RuleDraft = Omit<AnalysisFinding, "id">;

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function prepareSources(sourceFiles: SnapshotSourceFile[]): PreparedSource[] {
  return [...sourceFiles]
    .sort((left, right) => compareStrings(left.path, right.path))
    .map((file) => {
      const lines = splitLines(file.content);
      return {
        file,
        lines,
        maskedLines: isJavaScriptPath(file.path)
          ? maskJavaScriptCommentsAndStrings(file.content)
          : null,
      };
    });
}

function countLines(content: string): number {
  if (!content) return 0;
  const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  return normalized.endsWith("\n") ? Math.max(0, lines.length - 1) : lines.length;
}

function formatApproxBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function parseJsonRecord(content: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(content);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function getRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function findLineNumber(lines: string[], needle: string): number | undefined {
  const index = lines.findIndex((line) => line.includes(needle));
  return index >= 0 ? index + 1 : undefined;
}

function collectPatternFindings(options: {
  sources: PreparedSource[];
  ruleId: string;
  title: string;
  description: string;
  category: AnalysisFinding["category"];
  severity: AnalysisFinding["severity"];
  include: (source: PreparedSource) => boolean;
  getLines: (source: PreparedSource) => string[];
  pattern: RegExp;
}): RuleDraft[] {
  const findings: RuleDraft[] = [];

  for (const source of options.sources) {
    if (!options.include(source)) continue;
    const lines = options.getLines(source);

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      if (!options.pattern.test(line)) continue;

      const originalLine = source.lines[index] ?? line;
      findings.push({
        ruleId: options.ruleId,
        title: options.title,
        description: options.description,
        category: options.category,
        severity: options.severity,
        evidence: {
          path: source.file.path,
          line: index + 1,
          excerpt: sanitizeExcerpt(originalLine),
        },
      });

      if (findings.length >= MAX_FINDINGS_PER_RULE) return findings;
    }
  }

  return findings;
}

function collectEvalFindings(sources: PreparedSource[]): RuleDraft[] {
  return collectPatternFindings({
    sources,
    ruleId: "js/eval",
    title: "Dynamic code execution",
    description:
      "Uses eval() or new Function(), which can execute arbitrary code and makes review harder.",
    category: "security",
    severity: "high",
    include: (source) => isJavaScriptPath(source.file.path),
    getLines: (source) => source.maskedLines ?? source.lines,
    pattern: /\beval\s*\(|\bnew\s+Function\s*\(/,
  });
}

function collectDebuggerFindings(sources: PreparedSource[]): RuleDraft[] {
  return collectPatternFindings({
    sources,
    ruleId: "js/debugger",
    title: "Debugger statement left in source",
    description:
      "A debugger statement pauses execution when developer tools are open and should not ship.",
    category: "correctness",
    severity: "medium",
    include: (source) => isJavaScriptPath(source.file.path),
    getLines: (source) => source.maskedLines ?? source.lines,
    pattern: /\bdebugger\b/,
  });
}

function collectTsIgnoreFindings(sources: PreparedSource[]): RuleDraft[] {
  return collectPatternFindings({
    sources,
    ruleId: "js/ts-ignore",
    title: "TypeScript error suppression comment",
    description:
      "Uses @ts-ignore or @ts-nocheck, which suppresses TypeScript errors without checking them.",
    category: "maintainability",
    severity: "medium",
    include: (source) => isTypeScriptPath(source.file.path),
    getLines: (source) => source.lines,
    pattern: /@ts-(?:ignore|nocheck)\b/,
  });
}

function collectEslintDisableFindings(sources: PreparedSource[]): RuleDraft[] {
  return collectPatternFindings({
    sources,
    ruleId: "js/eslint-disable",
    title: "ESLint suppression comment",
    description:
      "Disables one or more ESLint rules for a line or block, which can hide maintainability problems.",
    category: "maintainability",
    severity: "low",
    include: (source) => isJavaScriptPath(source.file.path),
    getLines: (source) => source.lines,
    pattern: /eslint-disable(?:-next-line|-line)?\b/,
  });
}

function collectConsoleLogFindings(sources: PreparedSource[]): RuleDraft[] {
  return collectPatternFindings({
    sources,
    ruleId: "js/console-log",
    title: "console.log call left in source",
    description:
      "Logs to the console in application source. Remove debug logging or use a structured logger.",
    category: "maintainability",
    severity: "low",
    include: (source) =>
      isJavaScriptPath(source.file.path) &&
      !isExampleOrFixturePath(source.file.path) &&
      !isConfigPath(source.file.path),
    getLines: (source) => source.maskedLines ?? source.lines,
    pattern: /\bconsole\.log\s*\(/,
  });
}

function collectTodoFindings(sources: PreparedSource[]): RuleDraft[] {
  return collectPatternFindings({
    sources,
    ruleId: "quality/todo-marker",
    title: "TODO-style marker in source",
    description: "Marks unfinished or deferred work with a TODO, FIXME, HACK, or XXX comment.",
    category: "maintainability",
    severity: "info",
    include: (source) => isCodePath(source.file.path),
    getLines: (source) => source.lines,
    pattern: /\b(?:TODO|FIXME|HACK|XXX)\b/,
  });
}

function collectLargeFileFindings(sources: PreparedSource[]): RuleDraft[] {
  const findings: RuleDraft[] = [];
  const maxBytes = 64 * 1024;
  const maxLines = 1000;

  for (const source of sources) {
    if (!isCodePath(source.file.path)) continue;

    const lineCount = countLines(source.file.content);
    if (source.file.size <= maxBytes && lineCount <= maxLines) continue;

    findings.push({
      ruleId: "quality/large-source-file",
      title: "Large source file",
      description:
        "This source file exceeds the configured size threshold (>1,000 lines or >64 KB) and may be harder to maintain.",
      category: "maintainability",
      severity: "low",
      evidence: {
        path: source.file.path,
        excerpt: `File has ${lineCount.toLocaleString("en-US")} lines and ${formatApproxBytes(source.file.size)} (thresholds: 1,000 lines or 64 KB).`,
      },
    });

    if (findings.length >= MAX_FINDINGS_PER_RULE) return findings;
  }

  return findings;
}

function collectWildcardDependencyFindings(sources: PreparedSource[]): RuleDraft[] {
  const findings: RuleDraft[] = [];
  const dependencySections = [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ];

  for (const source of sources) {
    if (basenameOf(source.file.path) !== "package.json") continue;
    const parsed = parseJsonRecord(source.file.content);
    if (!parsed) continue;

    for (const section of dependencySections) {
      const dependencies = getRecord(parsed[section]);
      if (!dependencies) continue;

      for (const [dependency, rawVersion] of Object.entries(dependencies)) {
        if (typeof rawVersion !== "string") continue;
        const version = rawVersion.trim();
        if (version !== "*" && version.toLowerCase() !== "latest") continue;

        const line = findLineNumber(source.lines, `"${dependency}"`);
        findings.push({
          ruleId: "dependencies/wildcard-version",
          title: "Wildcard dependency version",
          description:
            "Dependency uses a floating version range (* or latest), so installs are not pinned.",
          category: "dependencies",
          severity: "medium",
          evidence: {
            path: source.file.path,
            ...(line ? { line } : {}),
            excerpt: sanitizeExcerpt(`${dependency}: ${version}`),
          },
        });

        if (findings.length >= MAX_FINDINGS_PER_RULE) return findings;
      }
    }
  }

  return findings;
}

function collectMissingTestScriptFindings(sources: PreparedSource[]): RuleDraft[] {
  const rootPackage = sources.find((source) => source.file.path === "package.json");
  if (!rootPackage) return [];

  const parsed = parseJsonRecord(rootPackage.file.content);
  if (!parsed) return [];

  const scripts = getRecord(parsed.scripts);
  const testScript = scripts?.test;
  if (typeof testScript === "string" && testScript.trim().length > 0) return [];

  const line = findLineNumber(rootPackage.lines, `"scripts"`);
  return [
    {
      ruleId: "testing/missing-test-script",
      title: "No test script declared",
      description: "The root package.json does not declare a non-empty scripts.test command.",
      category: "testing",
      severity: "low",
      evidence: {
        path: rootPackage.file.path,
        ...(line ? { line } : {}),
        excerpt: "No non-empty scripts.test entry is declared in package.json.",
      },
    },
  ];
}

export function runRules(
  _tree: SnapshotTreeEntry[],
  sourceFiles: SnapshotSourceFile[],
): AnalysisFinding[] {
  const sources = prepareSources(sourceFiles);
  const ruleCollectors: Array<() => RuleDraft[]> = [
    () => collectEvalFindings(sources),
    () => collectDebuggerFindings(sources),
    () => collectTsIgnoreFindings(sources),
    () => collectEslintDisableFindings(sources),
    () => collectConsoleLogFindings(sources),
    () => collectTodoFindings(sources),
    () => collectLargeFileFindings(sources),
    () => collectWildcardDependencyFindings(sources),
    () => collectMissingTestScriptFindings(sources),
  ];

  const findings: AnalysisFinding[] = [];
  const idCounts = new Map<string, number>();

  for (const collect of ruleCollectors) {
    const drafts = collect().slice(0, MAX_FINDINGS_PER_RULE);

    for (const draft of drafts) {
      if (findings.length >= MAX_FINDINGS) return findings;

      const linePart = draft.evidence.line ? `:${draft.evidence.line}` : "";
      const baseId = `${draft.ruleId}:${draft.evidence.path}${linePart}`;
      const count = (idCounts.get(baseId) ?? 0) + 1;
      idCounts.set(baseId, count);

      findings.push({
        ...draft,
        id: count === 1 ? baseId : `${baseId}#${count}`,
      });
    }
  }

  return findings;
}
