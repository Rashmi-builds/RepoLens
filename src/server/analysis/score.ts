import type {
  AnalysisCoverage,
  AnalysisFinding,
  AnalysisScore,
  AnalysisScoreDeduction,
  AnalysisSeverity,
} from "@/types/report-analysis";

import { ANALYSIS_SCORE_LABEL } from "./version";

const SEVERITY_POINTS: Record<AnalysisSeverity, number> = {
  high: 15,
  medium: 8,
  low: 3,
  info: 0,
};

const MAX_POINTS_PER_RULE = 30;

export function computeScore(
  findings: AnalysisFinding[],
  coverage: AnalysisCoverage,
): AnalysisScore {
  if (coverage.analyzedCodeFiles === 0) {
    return {
      value: null,
      max: 100,
      label: ANALYSIS_SCORE_LABEL,
      deductions: [],
      notScoredReason: "No retained source code files were available to evaluate.",
    };
  }

  const deductions: AnalysisScoreDeduction[] = [];
  const usedByRule = new Map<string, number>();
  let totalDeduction = 0;

  for (const finding of findings) {
    const basePoints = SEVERITY_POINTS[finding.severity];
    if (basePoints <= 0) continue;

    const alreadyUsed = usedByRule.get(finding.ruleId) ?? 0;
    const points = Math.min(basePoints, Math.max(0, MAX_POINTS_PER_RULE - alreadyUsed));
    if (points <= 0) continue;

    usedByRule.set(finding.ruleId, alreadyUsed + points);
    totalDeduction += points;

    deductions.push({
      findingId: finding.id,
      ruleId: finding.ruleId,
      points,
      reason: `${finding.severity} severity finding: ${finding.title}`,
    });
  }

  return {
    value: Math.max(0, 100 - totalDeduction),
    max: 100,
    label: ANALYSIS_SCORE_LABEL,
    deductions,
  };
}
