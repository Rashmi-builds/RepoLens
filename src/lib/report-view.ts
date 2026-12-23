import type { AiFindingExplanation, AiInsightsState } from "@/types/ai-insights";
import type { AnalysisCategory, AnalysisFinding, AnalysisSeverity } from "@/types/report-analysis";

export const SEVERITY_ORDER: readonly AnalysisSeverity[] = ["high", "medium", "low", "info"];

export const SEVERITY_LABELS: Record<AnalysisSeverity, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
  info: "Info",
};

export const SEVERITY_RANK: Record<AnalysisSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
  info: 3,
};

export const CATEGORY_ORDER: readonly AnalysisCategory[] = [
  "security",
  "correctness",
  "maintainability",
  "testing",
  "dependencies",
];

export const CATEGORY_LABELS: Record<AnalysisCategory, string> = {
  security: "Security",
  correctness: "Correctness",
  maintainability: "Maintainability",
  testing: "Testing",
  dependencies: "Dependencies",
};

export type SeverityCounts = Record<AnalysisSeverity, number>;

export type SeverityBreakdownItem = {
  severity: AnalysisSeverity;
  label: string;
  count: number;
  percent: number;
};

export type CategoryBreakdownItem = {
  category: AnalysisCategory;
  label: string;
  count: number;
  sharePercent: number;
  barPercent: number;
};

export type FindingSeverityGroup = {
  severity: AnalysisSeverity;
  label: string;
  count: number;
  findings: AnalysisFinding[];
};

export type FindingFileGroup = {
  path: string;
  count: number;
  highestSeverity: AnalysisSeverity;
  findings: AnalysisFinding[];
};

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

export function getRatioPercent(numerator: number, denominator: number): number | null {
  if (
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator) ||
    denominator <= 0 ||
    numerator < 0
  ) {
    return null;
  }

  return clampPercent((numerator / denominator) * 100);
}

export function getScorePercent(value: number | null, max: number): number | null {
  if (value === null || !Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
    return null;
  }

  return clampPercent((value / max) * 100);
}

export function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${Math.round(value)}%`;
}

export function getSeverityCounts(findings: AnalysisFinding[]): SeverityCounts {
  const counts: SeverityCounts = { high: 0, medium: 0, low: 0, info: 0 };

  for (const finding of findings) {
    counts[finding.severity] += 1;
  }

  return counts;
}

export function getSeverityBreakdown(findings: AnalysisFinding[]): SeverityBreakdownItem[] {
  const counts = getSeverityCounts(findings);
  const total = findings.length;

  return SEVERITY_ORDER.map((severity) => {
    const count = counts[severity];
    return {
      severity,
      label: SEVERITY_LABELS[severity],
      count,
      percent: total > 0 ? clampPercent((count / total) * 100) : 0,
    };
  });
}

export function getCategoryBreakdown(findings: AnalysisFinding[]): CategoryBreakdownItem[] {
  const counts = new Map<AnalysisCategory, number>();
  for (const category of CATEGORY_ORDER) {
    counts.set(category, 0);
  }

  for (const finding of findings) {
    counts.set(finding.category, (counts.get(finding.category) ?? 0) + 1);
  }

  const total = findings.length;
  const countsByCategory = CATEGORY_ORDER.map((category) => counts.get(category) ?? 0);
  const maxCount = countsByCategory.reduce((max, count) => Math.max(max, count), 0);

  return CATEGORY_ORDER.map((category, index) => {
    const count = countsByCategory[index] ?? 0;
    return {
      category,
      label: CATEGORY_LABELS[category],
      count,
      sharePercent: total > 0 ? clampPercent((count / total) * 100) : 0,
      barPercent: maxCount > 0 ? clampPercent((count / maxCount) * 100) : 0,
    };
  });
}

export function getHighestSeverity(findings: AnalysisFinding[]): AnalysisSeverity {
  let highest: AnalysisSeverity = "info";

  for (const finding of findings) {
    if (SEVERITY_RANK[finding.severity] < SEVERITY_RANK[highest]) {
      highest = finding.severity;
    }
  }

  return highest;
}

export function groupFindingsBySeverity(findings: AnalysisFinding[]): FindingSeverityGroup[] {
  return SEVERITY_ORDER.flatMap((severity) => {
    const grouped = findings.filter((finding) => finding.severity === severity);
    if (grouped.length === 0) return [];

    return [
      {
        severity,
        label: SEVERITY_LABELS[severity],
        count: grouped.length,
        findings: grouped,
      },
    ];
  });
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function groupFindingsByFile(findings: AnalysisFinding[]): FindingFileGroup[] {
  const byPath = new Map<string, AnalysisFinding[]>();

  for (const finding of findings) {
    const existing = byPath.get(finding.evidence.path);
    if (existing) {
      existing.push(finding);
    } else {
      byPath.set(finding.evidence.path, [finding]);
    }
  }

  return [...byPath.entries()]
    .map(([path, groupedFindings]) => ({
      path,
      count: groupedFindings.length,
      highestSeverity: getHighestSeverity(groupedFindings),
      findings: groupedFindings,
    }))
    .sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count;

      const severityDifference =
        SEVERITY_RANK[left.highestSeverity] - SEVERITY_RANK[right.highestSeverity];
      if (severityDifference !== 0) return severityDifference;

      return compareStrings(left.path, right.path);
    });
}

export function getAffectedFileCount(findings: AnalysisFinding[]): number {
  return new Set(findings.map((finding) => finding.evidence.path)).size;
}

export function getAiExplanations(state: AiInsightsState): AiFindingExplanation[] {
  if (state.status === "completed" || state.status === "stale") {
    return state.insights.explanations;
  }

  return [];
}

export function buildAiExplanationMap(
  explanations: AiFindingExplanation[],
): Map<string, AiFindingExplanation> {
  return new Map(explanations.map((explanation) => [explanation.findingId, explanation]));
}

export function getUnmatchedAiExplanations(
  explanations: AiFindingExplanation[],
  findings: AnalysisFinding[],
): AiFindingExplanation[] {
  const findingIds = new Set(findings.map((finding) => finding.id));
  return explanations.filter((explanation) => !findingIds.has(explanation.findingId));
}
