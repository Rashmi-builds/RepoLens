import type { DeterministicAnalysisResult } from "@/types/report-analysis";
import { DETERMINISTIC_ANALYSIS_SCHEMA_VERSION } from "@/types/report-analysis";

import { detectLanguages } from "./languages";
import { runRules } from "./rules";
import { computeScore } from "./score";
import { isCodePath, type SnapshotAnalysisInput } from "./snapshot-input";
import { analyzeStructure } from "./structure";
import { detectTechStack } from "./tech-stack";
import { ANALYZER_VERSION } from "./version";

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function analyzeSnapshot(
  input: SnapshotAnalysisInput,
): Extract<DeterministicAnalysisResult, { status: "completed" }> {
  const tree = [...input.tree].sort((left, right) => compareStrings(left.path, right.path));
  const sourceFiles = [...input.sourceFiles].sort((left, right) =>
    compareStrings(left.path, right.path),
  );

  const languages = detectLanguages(tree);
  const stack = detectTechStack(tree, sourceFiles);
  const structure = analyzeStructure(tree, sourceFiles);
  const findings = runRules(tree, sourceFiles);

  const sourceTreeEntries = tree.filter((entry) => entry.kind === "source").length;
  const analyzedCodeFiles = sourceFiles.filter((file) => isCodePath(file.path)).length;
  const contentLimited = input.treeTruncated || sourceFiles.length < sourceTreeEntries;

  const limitations = [
    "Quality findings cover only retained, non-ignored text source files; vendored, build, generated, binary files and lockfiles are excluded during ingestion.",
  ];

  if (input.treeTruncated) {
    limitations.push(
      "The stored file tree was truncated during ingestion; structure and language counts cover only stored tree entries.",
    );
  }

  if (sourceFiles.length === 0) {
    limitations.push(
      "No source files were retained from this snapshot, so quality rules and scoring could not run.",
    );
  } else if (contentLimited) {
    limitations.push(
      `Only ${sourceFiles.length} of ${sourceTreeEntries} source-kind tree entries were retained for content scanning.`,
    );
  }

  const coverage = {
    treeEntries: tree.length,
    retainedSourceFiles: input.sourceFileCount,
    analyzedSourceFiles: sourceFiles.length,
    analyzedCodeFiles,
    treeTruncated: input.treeTruncated,
    contentLimited,
    limitations,
  };

  return {
    status: "completed",
    schemaVersion: DETERMINISTIC_ANALYSIS_SCHEMA_VERSION,
    analyzerVersion: ANALYZER_VERSION,
    coverage,
    languages,
    stack,
    structure,
    findings,
    score: computeScore(findings, coverage),
  };
}
