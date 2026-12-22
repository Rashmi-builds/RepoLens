export const DETERMINISTIC_ANALYSIS_SCHEMA_VERSION = 1 as const;

export type AnalysisSeverity = "high" | "medium" | "low" | "info";

export type AnalysisCategory =
  "security" | "correctness" | "maintainability" | "testing" | "dependencies";

export type AnalysisEvidence = {
  path: string;
  line?: number;
  excerpt?: string;
};

export type AnalysisFinding = {
  id: string;
  ruleId: string;
  title: string;
  description: string;
  category: AnalysisCategory;
  severity: AnalysisSeverity;
  evidence: AnalysisEvidence;
};

export type LanguageStat = {
  name: string;
  fileCount: number;
  bytes: number;
  percent: number;
  evidencePaths: string[];
};

export type TechStackCategory =
  | "framework"
  | "library"
  | "runtime"
  | "styling"
  | "database"
  | "orm"
  | "testing"
  | "tooling"
  | "infrastructure"
  | "package-manager";

export type TechStackEvidence = {
  path: string;
  detail?: string;
};

export type TechStackItem = {
  name: string;
  category: TechStackCategory;
  confidence: "confirmed" | "detected";
  evidence: TechStackEvidence[];
};

export type StructureDirectory = {
  path: string;
  fileCount: number;
  bytes: number;
};

export type MonorepoIndicator = {
  path: string;
  detail: string;
};

export type ProjectStructure = {
  topLevelDirectories: StructureDirectory[];
  rootFileCount: number;
  maxDepth: number;
  testFileCount: number;
  documentationFileCount: number;
  hasCiConfig: boolean;
  hasContainerConfig: boolean;
  monorepoIndicators: MonorepoIndicator[];
};

export type AnalysisScoreDeduction = {
  findingId: string;
  ruleId: string;
  points: number;
  reason: string;
};

export type AnalysisScore = {
  value: number | null;
  max: 100;
  label: string;
  deductions: AnalysisScoreDeduction[];
  notScoredReason?: string;
};

export type AnalysisCoverage = {
  treeEntries: number;
  retainedSourceFiles: number;
  analyzedSourceFiles: number;
  analyzedCodeFiles: number;
  treeTruncated: boolean;
  contentLimited: boolean;
  limitations: string[];
};

export type CompletedDeterministicAnalysis = {
  status: "completed";
  schemaVersion: typeof DETERMINISTIC_ANALYSIS_SCHEMA_VERSION;
  analyzerVersion: string;
  coverage: AnalysisCoverage;
  languages: LanguageStat[];
  stack: TechStackItem[];
  structure: ProjectStructure;
  findings: AnalysisFinding[];
  score: AnalysisScore;
};

export type FailedDeterministicAnalysis = {
  status: "failed";
  schemaVersion: typeof DETERMINISTIC_ANALYSIS_SCHEMA_VERSION;
  analyzerVersion: string;
  error: {
    code: "ANALYSIS_FAILED";
    message: string;
  };
};

export type DeterministicAnalysisResult =
  CompletedDeterministicAnalysis | FailedDeterministicAnalysis;

export type ReportAnalysisState =
  | { status: "not_run" }
  | { status: "failed"; message: string }
  | { status: "completed"; result: CompletedDeterministicAnalysis };
