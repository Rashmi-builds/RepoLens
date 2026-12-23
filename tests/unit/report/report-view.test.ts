import { describe, expect, it } from "vitest";

import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  SEVERITY_LABELS,
  SEVERITY_ORDER,
  buildAiExplanationMap,
  clampPercent,
  formatPercent,
  getAffectedFileCount,
  getAiExplanations,
  getCategoryBreakdown,
  getHighestSeverity,
  getRatioPercent,
  getScorePercent,
  getSeverityBreakdown,
  getSeverityCounts,
  getUnmatchedAiExplanations,
  groupFindingsByFile,
  groupFindingsBySeverity,
} from "@/lib/report-view";
import type {
  AiFindingExplanation,
  AiInsightsState,
  CompletedAiInsights,
  FailedAiInsights,
} from "@/types/ai-insights";
import type { AnalysisFinding } from "@/types/report-analysis";

function makeFinding(
  overrides: Partial<AnalysisFinding> & Pick<AnalysisFinding, "id">,
): AnalysisFinding {
  return {
    ruleId: "js/console-log",
    title: `Finding ${overrides.id}`,
    description: "Deterministic finding description.",
    category: "maintainability",
    severity: "low",
    evidence: { path: "src/index.ts", line: 1 },
    ...overrides,
  };
}

const FINDINGS: AnalysisFinding[] = [
  makeFinding({
    id: "medium-security",
    category: "security",
    severity: "medium",
    evidence: { path: "src/auth.ts", line: 2 },
  }),
  makeFinding({
    id: "high-correctness",
    category: "correctness",
    severity: "high",
    evidence: { path: "src/app.ts", line: 10 },
  }),
  makeFinding({
    id: "low-security",
    category: "security",
    severity: "low",
    evidence: { path: "src/auth.ts", line: 8 },
  }),
  makeFinding({
    id: "info-testing",
    category: "testing",
    severity: "info",
    evidence: { path: "src/app.ts", line: 20 },
  }),
  makeFinding({
    id: "medium-dependencies",
    category: "dependencies",
    severity: "medium",
    evidence: { path: "package.json" },
  }),
];

const EXPLANATIONS: AiFindingExplanation[] = [
  {
    findingId: "high-correctness",
    explanation: "Explanation for the high finding.",
    whyItMatters: "Why the high finding matters.",
    suggestedAction: "Fix the high finding.",
  },
  {
    findingId: "medium-security",
    explanation: "Explanation for the medium finding.",
    whyItMatters: "Why the medium finding matters.",
    suggestedAction: "Fix the medium finding.",
  },
  {
    findingId: "stored-but-missing",
    explanation: "Explanation for a finding no longer in the result.",
    whyItMatters: "Why that finding mattered.",
    suggestedAction: "Review the referenced file.",
  },
];

const COMPLETED_INSIGHTS: CompletedAiInsights = {
  status: "completed",
  schemaVersion: 1,
  analyzerVersion: "3.0.0",
  provider: "ollama",
  model: "llama3.2:3b",
  promptVersion: "1",
  generatedAt: "2026-01-01T00:00:00.000Z",
  summary: "Stored AI summary.",
  explanations: EXPLANATIONS,
  limitations: ["Only stored findings were explained."],
};

const FAILED_INSIGHTS: FailedAiInsights = {
  status: "failed",
  schemaVersion: 1,
  analyzerVersion: "3.0.0",
  provider: "ollama",
  model: "llama3.2:3b",
  promptVersion: "1",
  failedAt: "2026-01-01T00:00:00.000Z",
  error: {
    code: "AI_RATE_LIMITED",
    message: "The provider rate limit was reached.",
    retryable: true,
  },
};

describe("report-view numeric guards", () => {
  it("clamps finite percentages and treats non-finite values as zero", () => {
    expect(clampPercent(-10)).toBe(0);
    expect(clampPercent(0)).toBe(0);
    expect(clampPercent(42.5)).toBe(42.5);
    expect(clampPercent(100)).toBe(100);
    expect(clampPercent(140)).toBe(100);
    expect(clampPercent(Number.NaN)).toBe(0);
    expect(clampPercent(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("returns null for unsafe ratios and clamps valid ratios", () => {
    expect(getRatioPercent(1, 4)).toBe(25);
    expect(getRatioPercent(0, 10)).toBe(0);
    expect(getRatioPercent(3, 2)).toBe(100);
    expect(getRatioPercent(1, 0)).toBeNull();
    expect(getRatioPercent(1, -2)).toBeNull();
    expect(getRatioPercent(-1, 10)).toBeNull();
    expect(getRatioPercent(Number.NaN, 10)).toBeNull();
    expect(getRatioPercent(1, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("returns null for a missing score or invalid maximum", () => {
    expect(getScorePercent(70, 100)).toBe(70);
    expect(getScorePercent(120, 100)).toBe(100);
    expect(getScorePercent(-5, 100)).toBe(0);
    expect(getScorePercent(null, 100)).toBeNull();
    expect(getScorePercent(70, 0)).toBeNull();
    expect(getScorePercent(70, -100)).toBeNull();
    expect(getScorePercent(70, Number.NaN)).toBeNull();
    expect(getScorePercent(Number.POSITIVE_INFINITY, 100)).toBeNull();
  });

  it("formats percentages with rounding and a safe missing-value fallback", () => {
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(33.4)).toBe("33%");
    expect(formatPercent(33.6)).toBe("34%");
    expect(formatPercent(100)).toBe("100%");
    expect(formatPercent(null)).toBe("—");
    expect(formatPercent(Number.NaN)).toBe("—");
    expect(formatPercent(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("report-view finding aggregations", () => {
  it("keeps severity and category presentation in deterministic order", () => {
    expect(SEVERITY_ORDER).toEqual(["high", "medium", "low", "info"]);
    expect(SEVERITY_ORDER.map((severity) => SEVERITY_LABELS[severity])).toEqual([
      "High",
      "Medium",
      "Low",
      "Info",
    ]);
    expect(CATEGORY_ORDER).toEqual([
      "security",
      "correctness",
      "maintainability",
      "testing",
      "dependencies",
    ]);
    expect(CATEGORY_ORDER.map((category) => CATEGORY_LABELS[category])).toEqual([
      "Security",
      "Correctness",
      "Maintainability",
      "Testing",
      "Dependencies",
    ]);
  });

  it("counts findings by severity", () => {
    expect(getSeverityCounts(FINDINGS)).toEqual({ high: 1, medium: 2, low: 1, info: 1 });
    expect(getSeverityCounts([])).toEqual({ high: 0, medium: 0, low: 0, info: 0 });
  });

  it("builds a severity breakdown without dividing by zero", () => {
    expect(getSeverityBreakdown([])).toEqual([
      { severity: "high", label: "High", count: 0, percent: 0 },
      { severity: "medium", label: "Medium", count: 0, percent: 0 },
      { severity: "low", label: "Low", count: 0, percent: 0 },
      { severity: "info", label: "Info", count: 0, percent: 0 },
    ]);

    expect(getSeverityBreakdown(FINDINGS)).toEqual([
      { severity: "high", label: "High", count: 1, percent: 20 },
      { severity: "medium", label: "Medium", count: 2, percent: 40 },
      { severity: "low", label: "Low", count: 1, percent: 20 },
      { severity: "info", label: "Info", count: 1, percent: 20 },
    ]);
  });

  it("builds a category breakdown with share and relative bar percentages", () => {
    expect(getCategoryBreakdown([])).toEqual(
      CATEGORY_ORDER.map((category) => ({
        category,
        label: CATEGORY_LABELS[category],
        count: 0,
        sharePercent: 0,
        barPercent: 0,
      })),
    );

    expect(getCategoryBreakdown(FINDINGS)).toEqual([
      {
        category: "security",
        label: "Security",
        count: 2,
        sharePercent: 40,
        barPercent: 100,
      },
      {
        category: "correctness",
        label: "Correctness",
        count: 1,
        sharePercent: 20,
        barPercent: 50,
      },
      {
        category: "maintainability",
        label: "Maintainability",
        count: 0,
        sharePercent: 0,
        barPercent: 0,
      },
      {
        category: "testing",
        label: "Testing",
        count: 1,
        sharePercent: 20,
        barPercent: 50,
      },
      {
        category: "dependencies",
        label: "Dependencies",
        count: 1,
        sharePercent: 20,
        barPercent: 50,
      },
    ]);
  });

  it("finds the highest severity and defaults empty sets to info", () => {
    expect(getHighestSeverity(FINDINGS)).toBe("high");
    expect(getHighestSeverity([FINDINGS[2]!, FINDINGS[4]!])).toBe("medium");
    expect(getHighestSeverity([FINDINGS[3]!])).toBe("info");
    expect(getHighestSeverity([])).toBe("info");
  });

  it("groups findings by severity in high-to-info order without empty groups", () => {
    const groups = groupFindingsBySeverity(FINDINGS);

    expect(groups.map((group) => group.severity)).toEqual(["high", "medium", "low", "info"]);
    expect(groups.map((group) => group.count)).toEqual([1, 2, 1, 1]);
    expect(groups[0]?.label).toBe("High");
    expect(groups[1]?.findings.map((finding) => finding.id)).toEqual([
      "medium-security",
      "medium-dependencies",
    ]);
    expect(groups[3]?.findings.map((finding) => finding.id)).toEqual(["info-testing"]);
  });

  it("groups findings by file with deterministic ordering", () => {
    const groups = groupFindingsByFile(FINDINGS);

    expect(groups.map((group) => group.path)).toEqual([
      "src/app.ts",
      "src/auth.ts",
      "package.json",
    ]);
    expect(groups.map((group) => group.count)).toEqual([2, 2, 1]);
    expect(groups.map((group) => group.highestSeverity)).toEqual(["high", "medium", "medium"]);
    expect(groups[0]?.findings.map((finding) => finding.id)).toEqual([
      "high-correctness",
      "info-testing",
    ]);
    expect(groups[1]?.findings.map((finding) => finding.id)).toEqual([
      "medium-security",
      "low-security",
    ]);
  });

  it("breaks file-group ties by severity and then path", () => {
    const pathTie = groupFindingsByFile([
      makeFinding({ id: "b", severity: "medium", evidence: { path: "b.ts" } }),
      makeFinding({ id: "a", severity: "medium", evidence: { path: "a.ts" } }),
    ]);
    expect(pathTie.map((group) => group.path)).toEqual(["a.ts", "b.ts"]);

    const severityTie = groupFindingsByFile([
      makeFinding({ id: "low", severity: "low", evidence: { path: "a.ts" } }),
      makeFinding({ id: "high", severity: "high", evidence: { path: "z.ts" } }),
    ]);
    expect(severityTie.map((group) => group.path)).toEqual(["z.ts", "a.ts"]);
  });

  it("counts distinct affected files", () => {
    expect(getAffectedFileCount(FINDINGS)).toBe(3);
    expect(getAffectedFileCount([])).toBe(0);
  });
});

describe("report-view AI explanation mapping", () => {
  it("exposes explanations only for completed or stale AI states", () => {
    const completedState: AiInsightsState = { status: "completed", insights: COMPLETED_INSIGHTS };
    const staleState: AiInsightsState = {
      status: "stale",
      insights: COMPLETED_INSIGHTS,
      message: "Cached explanations are outdated.",
      canRegenerate: true,
    };

    expect(getAiExplanations(completedState)).toEqual(EXPLANATIONS);
    expect(getAiExplanations(staleState)).toEqual(EXPLANATIONS);

    const statesWithoutExplanations: AiInsightsState[] = [
      { status: "not_available", message: "Run analysis first." },
      { status: "not_configured", message: "No AI provider configured." },
      { status: "misconfigured", message: "AI configuration is invalid." },
      { status: "no_findings", message: "No findings to explain." },
      {
        status: "unavailable",
        provider: "ollama",
        model: "llama3.2:3b",
        providerLabel: "Ollama (local)",
        message: "Ollama is unavailable.",
      },
      {
        status: "available",
        provider: "ollama",
        model: "llama3.2:3b",
        providerLabel: "Ollama (local)",
        message: "Ready to generate explanations.",
      },
      {
        status: "failed",
        insights: FAILED_INSIGHTS,
        message: "Generation failed.",
        canRetry: true,
        providerLabel: "Ollama (local)",
      },
    ];

    for (const state of statesWithoutExplanations) {
      expect(getAiExplanations(state)).toEqual([]);
    }
  });

  it("maps explanations by finding id", () => {
    const map = buildAiExplanationMap(EXPLANATIONS);

    expect(map.size).toBe(3);
    expect(map.get("high-correctness")).toBe(EXPLANATIONS[0]);
    expect(map.get("medium-security")).toBe(EXPLANATIONS[1]);
    expect(map.get("missing")).toBeUndefined();
  });

  it("keeps stored explanations that no longer match a deterministic finding", () => {
    const unmatched = getUnmatchedAiExplanations(EXPLANATIONS, FINDINGS);

    expect(unmatched).toEqual([EXPLANATIONS[2]]);
    expect(getUnmatchedAiExplanations(EXPLANATIONS, FINDINGS.slice(0, 1))).toEqual([
      EXPLANATIONS[0],
      EXPLANATIONS[2],
    ]);
    expect(getUnmatchedAiExplanations(EXPLANATIONS, [])).toEqual(EXPLANATIONS);
  });
});
