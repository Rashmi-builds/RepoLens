import { describe, expect, it } from "vitest";

import { analyzeSnapshot } from "@/server/analysis";
import { maskJavaScriptCommentsAndStrings } from "@/server/analysis/snapshot-input";
import type { SnapshotSourceFile } from "@/types/analysis";

function makeInput(files: Array<{ path: string; content: string }>, treeTruncated = false) {
  const sourceFiles: SnapshotSourceFile[] = files.map((file) => ({
    path: file.path,
    size: Buffer.byteLength(file.content, "utf8"),
    content: file.content,
  }));
  return {
    commitSha: "4444444444444444444444444444444444444444",
    tree: sourceFiles.map((file) => ({
      path: file.path,
      size: file.size,
      kind: "source" as const,
    })),
    sourceFiles,
    fileCount: sourceFiles.length,
    sourceFileCount: sourceFiles.length,
    retainedBytes: sourceFiles.reduce((sum, file) => sum + file.size, 0),
    treeTruncated,
  };
}

describe("maskJavaScriptCommentsAndStrings", () => {
  it("preserves line positions while masking comments and string contents", () => {
    const lines = maskJavaScriptCommentsAndStrings(
      ['const safe = "eval(1)"; // eval(2)', "/* debugger */", "eval(3);"].join("\n"),
    );

    expect(lines).toHaveLength(3);
    expect(lines[0]).not.toContain("eval");
    expect(lines[1]).not.toContain("debugger");
    expect(lines[2]).toContain("eval");
  });
});

describe("deterministic quality rules", () => {
  it("finds real JS/TS issues and ignores comments and strings", () => {
    const result = analyzeSnapshot(
      makeInput([
        {
          path: "src/app.ts",
          content: [
            'const text = "eval(1); debugger; console.log(2)";',
            "// eval(3); debugger; console.log(4)",
            "/* new Function('x'); console.log(5) */",
            "eval('1 + 1');",
            "debugger;",
            "console.log('debug');",
          ].join("\n"),
        },
      ]),
    );

    const evalFinding = result.findings.find((finding) => finding.ruleId === "js/eval");
    expect(evalFinding?.evidence).toMatchObject({ path: "src/app.ts", line: 4 });

    const debuggerFinding = result.findings.find((finding) => finding.ruleId === "js/debugger");
    expect(debuggerFinding?.evidence).toMatchObject({ path: "src/app.ts", line: 5 });

    const consoleFinding = result.findings.find((finding) => finding.ruleId === "js/console-log");
    expect(consoleFinding?.evidence).toMatchObject({ path: "src/app.ts", line: 6 });
    expect(result.findings.filter((finding) => finding.ruleId === "js/console-log")).toHaveLength(
      1,
    );
  });

  it("detects suppression comments and TODO markers with exact lines", () => {
    const result = analyzeSnapshot(
      makeInput([
        {
          path: "src/lib.ts",
          content: [
            "// @ts-ignore",
            "// @ts-nocheck",
            "// eslint-disable-next-line no-console",
            "// TODO: replace this helper",
            "// FIXME: handle edge case",
          ].join("\n"),
        },
      ]),
    );

    expect(
      result.findings
        .filter((finding) => finding.ruleId === "js/ts-ignore")
        .map((finding) => finding.evidence.line),
    ).toEqual([1, 2]);
    expect(
      result.findings.find((finding) => finding.ruleId === "js/eslint-disable")?.evidence.line,
    ).toBe(3);
    expect(
      result.findings
        .filter((finding) => finding.ruleId === "quality/todo-marker")
        .map((finding) => finding.evidence.line),
    ).toEqual([4, 5]);
  });

  it("excludes tests, fixtures, examples, and config files from console.log findings", () => {
    const result = analyzeSnapshot(
      makeInput([
        { path: "src/app.ts", content: "console.log('app');\n" },
        { path: "src/app.test.ts", content: "console.log('test');\n" },
        { path: "tests/helper.ts", content: "console.log('helper');\n" },
        { path: "examples/demo.ts", content: "console.log('demo');\n" },
        { path: "vite.config.ts", content: "console.log('config');\n" },
      ]),
    );

    const consoleFindings = result.findings.filter(
      (finding) => finding.ruleId === "js/console-log",
    );
    expect(consoleFindings.map((finding) => finding.evidence.path)).toEqual(["src/app.ts"]);
  });

  it("detects wildcard dependencies and missing test scripts from package.json", () => {
    const withTest = analyzeSnapshot(
      makeInput([
        {
          path: "package.json",
          content: JSON.stringify(
            {
              scripts: { test: "vitest run" },
              dependencies: { react: "*", next: "latest", safe: "1.2.3" },
            },
            null,
            2,
          ),
        },
      ]),
    );
    expect(
      withTest.findings.filter((finding) => finding.ruleId === "dependencies/wildcard-version"),
    ).toHaveLength(2);
    expect(
      withTest.findings.some((finding) => finding.ruleId === "testing/missing-test-script"),
    ).toBe(false);

    const withoutTest = analyzeSnapshot(
      makeInput([
        { path: "package.json", content: JSON.stringify({ scripts: { build: "next build" } }) },
      ]),
    );
    const missingTest = withoutTest.findings.find(
      (finding) => finding.ruleId === "testing/missing-test-script",
    );
    expect(missingTest?.evidence.path).toBe("package.json");
  });

  it("flags large code files but not large non-code files", () => {
    const largeCode = "const value = 1;\n".repeat(1001);
    const largeData = JSON.stringify({ data: "x".repeat(70 * 1024) });
    const result = analyzeSnapshot(
      makeInput([
        { path: "src/large.ts", content: largeCode },
        { path: "data/large.json", content: largeData },
      ]),
    );

    const largeFindings = result.findings.filter(
      (finding) => finding.ruleId === "quality/large-source-file",
    );
    expect(largeFindings).toHaveLength(1);
    expect(largeFindings[0]?.evidence.path).toBe("src/large.ts");
    expect(largeFindings[0]?.evidence.excerpt).toMatch(/1,001 lines/);
  });

  it("redacts secret-like tokens from evidence excerpts", () => {
    const token = `ghp_${"a".repeat(36)}`;
    const result = analyzeSnapshot(
      makeInput([{ path: "src/app.ts", content: `// TODO remove ${token}\n` }]),
    );

    const finding = result.findings.find((item) => item.ruleId === "quality/todo-marker");
    expect(finding?.evidence.excerpt).toContain("[redacted]");
    expect(finding?.evidence.excerpt).not.toContain(token);
  });

  it("caps repeated findings deterministically", () => {
    const content = Array.from({ length: 30 }, () => "console.log('x');").join("\n");
    const result = analyzeSnapshot(makeInput([{ path: "src/app.ts", content }]));

    const consoleFindings = result.findings.filter(
      (finding) => finding.ruleId === "js/console-log",
    );
    expect(consoleFindings).toHaveLength(20);
    expect(consoleFindings.map((finding) => finding.evidence.line)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    );
  });
});
