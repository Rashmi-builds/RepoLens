import { describe, expect, it } from "vitest";

import { analyzeSnapshot } from "@/server/analysis";
import { buildAiInsightsContext } from "@/server/ai/context";
import type { CompletedDeterministicAnalysis } from "@/types/report-analysis";
import { makeNextAppSnapshot } from "../../fixtures/snapshots/next-app";

function makeFindings(count: number): CompletedDeterministicAnalysis["findings"] {
  const severities = ["info", "low", "medium", "high"] as const;
  return Array.from({ length: count }, (_, index) => ({
    id: `rule-${index}:src/file-${index}.ts:${index + 1}`,
    ruleId: `rule-${String(index % 5).padStart(2, "0")}`,
    title: `Finding ${index}`,
    description: `Deterministic description ${index}`,
    category: "security",
    severity: severities[index % severities.length] ?? "info",
    evidence: {
      path: `src/file-${index}.ts`,
      line: index + 1,
      excerpt: `SUPER_SECRET_EXCERPT_${index}`,
    },
  }));
}

describe("buildAiInsightsContext", () => {
  it("sends bounded metadata and paths only, never score, excerpts, or source content", () => {
    const result = analyzeSnapshot(makeNextAppSnapshot());
    const firstFinding = result.findings[0];
    expect(firstFinding).toBeDefined();
    const context = buildAiInsightsContext(result, "octocat/fixture-app");
    const serialized = JSON.stringify(context);

    expect(context.repository.fullName).toBe("octocat/fixture-app");
    expect(context.analysis.analyzerVersion).toBe(result.analyzerVersion);
    expect(context.analysis.totalFindings).toBe(result.findings.length);
    expect(context.analysis.contextFindingsLimit).toBe(10);
    expect(context.analysis.findings.length).toBe(result.findings.length);
    expect(context.analysis.coverage.limitations).toEqual(result.coverage.limitations);
    expect(serialized).not.toContain('"score"');
    expect(serialized).not.toContain("excerpt");
    expect(serialized).not.toContain("evidencePaths");
    expect(serialized).not.toContain('console.log("debug")');
    expect(serialized).not.toContain('console.log("comment only")');
    expect(serialized).not.toContain('import { it } from "vitest"');
    expect(serialized).not.toContain("left-pad");
    expect(serialized).not.toContain('"content"');
    expect(serialized).not.toContain('"deductions"');
  });

  it("selects at most 10 findings deterministically with higher severities first", () => {
    const base = analyzeSnapshot(makeNextAppSnapshot());
    const findings = makeFindings(12);
    const result: CompletedDeterministicAnalysis = { ...base, findings };

    const first = buildAiInsightsContext(result, "octocat/fixture-app");
    const second = buildAiInsightsContext(
      { ...result, findings: [...findings].reverse() },
      "octocat/fixture-app",
    );

    expect(first.analysis.findings).toHaveLength(10);
    expect(first.analysis.totalFindings).toBe(12);
    expect(first.analysis.findings).toEqual(second.analysis.findings);
    expect(JSON.stringify(first)).not.toContain("SUPER_SECRET_EXCERPT");
    expect(first.analysis.findings.every((finding) => !("excerpt" in finding))).toBe(true);

    const selectedIds = new Set(first.analysis.findings.map((finding) => finding.findingId));
    expect(selectedIds.has("rule-0:src/file-0.ts:1")).toBe(true);
    expect(selectedIds.has("rule-10:src/file-10.ts:11")).toBe(true);
    expect(selectedIds.has("rule-4:src/file-4.ts:5")).toBe(false);
    const severities = first.analysis.findings.map((finding) => finding.severity);
    expect(severities.slice(0, 3)).toEqual(["high", "high", "high"]);
  });
});
