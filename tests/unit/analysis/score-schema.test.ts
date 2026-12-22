import { describe, expect, it } from "vitest";

import { analyzeSnapshot, deterministicAnalysisResultSchema } from "@/server/analysis";
import { computeScore } from "@/server/analysis/score";
import type { AnalysisCoverage } from "@/types/report-analysis";
import { makeNextAppSnapshot } from "../../fixtures/snapshots/next-app";

const COVERAGE: AnalysisCoverage = {
  treeEntries: 1,
  retainedSourceFiles: 1,
  analyzedSourceFiles: 1,
  analyzedCodeFiles: 1,
  treeTruncated: false,
  contentLimited: false,
  limitations: [],
};

describe("computeScore", () => {
  it("returns no score when no code files were analyzed", () => {
    const score = computeScore([], { ...COVERAGE, analyzedCodeFiles: 0 });
    expect(score.value).toBeNull();
    expect(score.deductions).toEqual([]);
    expect(score.notScoredReason).toMatch(/no retained source code files/i);
  });

  it("derives deductions from findings and caps deductions per rule", () => {
    const findings = Array.from({ length: 4 }, (_, index) => ({
      id: `js/eval:src/a.ts:${index + 1}`,
      ruleId: "js/eval",
      title: "Dynamic code execution",
      description: "test",
      category: "security" as const,
      severity: "high" as const,
      evidence: { path: "src/a.ts", line: index + 1 },
    }));

    const score = computeScore(findings, COVERAGE);
    expect(score.value).toBe(70);
    expect(score.deductions).toHaveLength(2);
    expect(score.deductions.every((deduction) => deduction.points === 15)).toBe(true);
  });

  it("ignores info findings for points", () => {
    const score = computeScore(
      [
        {
          id: "quality/todo-marker:src/a.ts:1",
          ruleId: "quality/todo-marker",
          title: "TODO-style marker in source",
          description: "test",
          category: "maintainability",
          severity: "info",
          evidence: { path: "src/a.ts", line: 1 },
        },
      ],
      COVERAGE,
    );

    expect(score.value).toBe(100);
    expect(score.deductions).toEqual([]);
  });
});

describe("deterministicAnalysisResultSchema", () => {
  it("validates completed and failed results", () => {
    const completed = analyzeSnapshot(makeNextAppSnapshot());
    const parsedCompleted = deterministicAnalysisResultSchema.safeParse(completed);
    expect(parsedCompleted.success).toBe(true);

    const failed = {
      status: "failed",
      schemaVersion: 1,
      analyzerVersion: "3.0.0",
      error: { code: "ANALYSIS_FAILED", message: "Safe failure message." },
    };
    expect(deterministicAnalysisResultSchema.safeParse(failed).success).toBe(true);
  });

  it("rejects findings without a file path", () => {
    const completed = analyzeSnapshot(makeNextAppSnapshot());
    const invalid = {
      ...completed,
      findings: [
        {
          id: "bad",
          ruleId: "bad",
          title: "Bad finding",
          description: "Missing evidence path",
          category: "maintainability",
          severity: "low",
          evidence: { path: "" },
        },
      ],
    };

    expect(deterministicAnalysisResultSchema.safeParse(invalid).success).toBe(false);
  });
});
