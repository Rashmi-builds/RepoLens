import { describe, expect, it } from "vitest";

import { analyzeSnapshot, ANALYZER_VERSION } from "@/server/analysis";
import { makeNextAppSnapshot } from "../../fixtures/snapshots/next-app";

describe("analyzeSnapshot", () => {
  it("produces deterministic stack, structure, findings, and score from the stored snapshot", () => {
    const input = makeNextAppSnapshot();
    const result = analyzeSnapshot(input);

    expect(result.status).toBe("completed");
    expect(result.schemaVersion).toBe(1);
    expect(result.analyzerVersion).toBe(ANALYZER_VERSION);
    expect(result.coverage.treeEntries).toBe(8);
    expect(result.coverage.retainedSourceFiles).toBe(7);
    expect(result.coverage.analyzedSourceFiles).toBe(7);
    expect(result.coverage.analyzedCodeFiles).toBe(3);
    expect(result.coverage.treeTruncated).toBe(false);
    expect(result.coverage.contentLimited).toBe(false);

    expect(result.languages.map((language) => language.name)).toEqual(["TypeScript", "Dockerfile"]);

    const stackNames = result.stack.map((item) => item.name);
    expect(stackNames).toEqual(
      expect.arrayContaining([
        "Next.js",
        "React",
        "Tailwind CSS",
        "Vitest",
        "TypeScript",
        "pnpm",
        "Node.js",
        "GitHub Actions",
        "Docker",
      ]),
    );
    expect(stackNames).not.toContain("Angular");

    const nextItem = result.stack.find((item) => item.name === "Next.js");
    expect(nextItem?.category).toBe("framework");
    expect(nextItem?.confidence).toBe("confirmed");
    expect(nextItem?.evidence.some((entry) => entry.path === "package.json")).toBe(true);
    expect(nextItem?.evidence.some((entry) => entry.path === "next.config.ts")).toBe(true);

    expect(result.structure.rootFileCount).toBe(4);
    expect(result.structure.maxDepth).toBe(3);
    expect(result.structure.testFileCount).toBe(1);
    expect(result.structure.documentationFileCount).toBe(1);
    expect(result.structure.hasCiConfig).toBe(true);
    expect(result.structure.hasContainerConfig).toBe(true);
    expect(result.structure.topLevelDirectories[0]).toMatchObject({
      path: "src",
      fileCount: 2,
    });

    expect(result.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ruleId: "js/console-log",
          evidence: expect.objectContaining({ path: "src/app/page.tsx", line: 3 }),
        }),
        expect.objectContaining({
          ruleId: "quality/todo-marker",
          evidence: expect.objectContaining({ path: "src/app/page.tsx", line: 4 }),
        }),
        expect.objectContaining({
          ruleId: "dependencies/wildcard-version",
          evidence: expect.objectContaining({ path: "package.json" }),
        }),
        expect.objectContaining({
          ruleId: "testing/missing-test-script",
          evidence: expect.objectContaining({ path: "package.json" }),
        }),
      ]),
    );

    expect(
      result.findings.some(
        (finding) =>
          finding.ruleId === "js/console-log" && finding.evidence.path === "src/app/page.test.tsx",
      ),
    ).toBe(false);
    expect(
      result.findings.some((finding) => finding.evidence.excerpt?.includes("comment only")),
    ).toBe(false);

    const ids = result.findings.map((finding) => finding.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const finding of result.findings) {
      expect(finding.evidence.path.length).toBeGreaterThan(0);
    }

    expect(result.score.value).toBe(86);
    expect(result.score.max).toBe(100);
    expect(result.score.deductions).toHaveLength(3);
    expect(result.score.deductions.map((deduction) => deduction.points)).toEqual([3, 8, 3]);
  });

  it("is deterministic regardless of input array order", () => {
    const input = makeNextAppSnapshot();
    const first = analyzeSnapshot(input);
    const second = analyzeSnapshot({
      ...input,
      tree: [...input.tree].reverse(),
      sourceFiles: [...input.sourceFiles].reverse(),
    });

    expect(second).toEqual(first);
  });

  it("does not score when no retained code files exist", () => {
    const content = "# Just documentation\n";
    const result = analyzeSnapshot({
      commitSha: "2222222222222222222222222222222222222222",
      tree: [{ path: "README.md", size: content.length, kind: "source" }],
      sourceFiles: [{ path: "README.md", size: content.length, content }],
      fileCount: 1,
      sourceFileCount: 1,
      retainedBytes: content.length,
      treeTruncated: false,
    });

    expect(result.status).toBe("completed");
    expect(result.score.value).toBeNull();
    expect(result.score.deductions).toEqual([]);
    expect(result.score.notScoredReason).toMatch(/no retained source code files/i);
    expect(result.coverage.analyzedCodeFiles).toBe(0);
    expect(result.findings).toEqual([]);
  });

  it("records explicit limitations when the tree or source retention is partial", () => {
    const content = "export const value = 1;\n";
    const result = analyzeSnapshot({
      commitSha: "3333333333333333333333333333333333333333",
      tree: [
        { path: "src/index.ts", size: content.length, kind: "source" },
        { path: "src/other.ts", size: 10, kind: "source" },
      ],
      sourceFiles: [{ path: "src/index.ts", size: content.length, content }],
      fileCount: 2,
      sourceFileCount: 1,
      retainedBytes: content.length,
      treeTruncated: true,
    });

    expect(result.coverage.treeTruncated).toBe(true);
    expect(result.coverage.contentLimited).toBe(true);
    expect(result.coverage.limitations.join(" ")).toMatch(/truncated/i);
    expect(result.coverage.limitations.join(" ")).toMatch(/only 1 of 2/i);
    expect(result.score.value).toBe(100);
  });
});
