import { AI_MAX_CONTEXT_FINDINGS } from "@/types/ai-insights";
import type {
  AnalysisCategory,
  AnalysisSeverity,
  CompletedDeterministicAnalysis,
} from "@/types/report-analysis";

export type AiFindingContext = {
  findingId: string;
  ruleId: string;
  title: string;
  description: string;
  category: AnalysisCategory;
  severity: AnalysisSeverity;
  path: string;
  line?: number;
};

export type AiInsightsContext = {
  repository: {
    fullName: string;
  };
  analysis: {
    analyzerVersion: string;
    coverage: {
      treeEntries: number;
      retainedSourceFiles: number;
      analyzedSourceFiles: number;
      analyzedCodeFiles: number;
      treeTruncated: boolean;
      contentLimited: boolean;
      limitations: string[];
    };
    languages: Array<{
      name: string;
      fileCount: number;
      percent: number;
    }>;
    stack: Array<{
      name: string;
      category: string;
      confidence: "confirmed" | "detected";
    }>;
    structure: {
      rootFileCount: number;
      maxDepth: number;
      testFileCount: number;
      documentationFileCount: number;
      hasCiConfig: boolean;
      hasContainerConfig: boolean;
      topLevelDirectoryCount: number;
      monorepoIndicatorCount: number;
    };
    totalFindings: number;
    contextFindingsLimit: number;
    findings: AiFindingContext[];
  };
};

const SEVERITY_ORDER: Record<AnalysisSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
  info: 3,
};

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function toFindingContext(
  finding: CompletedDeterministicAnalysis["findings"][number],
): AiFindingContext {
  return {
    findingId: finding.id,
    ruleId: finding.ruleId,
    title: finding.title,
    description: finding.description,
    category: finding.category,
    severity: finding.severity,
    path: finding.evidence.path,
    ...(finding.evidence.line ? { line: finding.evidence.line } : {}),
  };
}

/**
 * Builds a deterministic, bounded payload for the AI model. It deliberately
 * excludes source contents, evidence excerpts, and the deterministic score.
 */
export function buildAiInsightsContext(
  result: CompletedDeterministicAnalysis,
  repositoryFullName: string,
): AiInsightsContext {
  const selectedFindings = [...result.findings]
    .sort((left, right) => {
      const severityOrder = SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity];
      if (severityOrder !== 0) return severityOrder;
      const ruleOrder = compareStrings(left.ruleId, right.ruleId);
      if (ruleOrder !== 0) return ruleOrder;
      const pathOrder = compareStrings(left.evidence.path, right.evidence.path);
      if (pathOrder !== 0) return pathOrder;
      return compareStrings(left.id, right.id);
    })
    .slice(0, AI_MAX_CONTEXT_FINDINGS)
    .map(toFindingContext);

  return {
    repository: {
      fullName: repositoryFullName,
    },
    analysis: {
      analyzerVersion: result.analyzerVersion,
      coverage: {
        treeEntries: result.coverage.treeEntries,
        retainedSourceFiles: result.coverage.retainedSourceFiles,
        analyzedSourceFiles: result.coverage.analyzedSourceFiles,
        analyzedCodeFiles: result.coverage.analyzedCodeFiles,
        treeTruncated: result.coverage.treeTruncated,
        contentLimited: result.coverage.contentLimited,
        limitations: [...result.coverage.limitations],
      },
      languages: result.languages.map((language) => ({
        name: language.name,
        fileCount: language.fileCount,
        percent: language.percent,
      })),
      stack: result.stack.map((item) => ({
        name: item.name,
        category: item.category,
        confidence: item.confidence,
      })),
      structure: {
        rootFileCount: result.structure.rootFileCount,
        maxDepth: result.structure.maxDepth,
        testFileCount: result.structure.testFileCount,
        documentationFileCount: result.structure.documentationFileCount,
        hasCiConfig: result.structure.hasCiConfig,
        hasContainerConfig: result.structure.hasContainerConfig,
        topLevelDirectoryCount: result.structure.topLevelDirectories.length,
        monorepoIndicatorCount: result.structure.monorepoIndicators.length,
      },
      totalFindings: result.findings.length,
      contextFindingsLimit: AI_MAX_CONTEXT_FINDINGS,
      findings: selectedFindings,
    },
  };
}
