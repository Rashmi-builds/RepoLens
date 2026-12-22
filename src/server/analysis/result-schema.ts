import { z } from "zod";

import { DETERMINISTIC_ANALYSIS_SCHEMA_VERSION } from "@/types/report-analysis";
import type { DeterministicAnalysisResult } from "@/types/report-analysis";

const evidenceSchema = z.object({
  path: z.string().min(1),
  line: z.number().int().positive().optional(),
  excerpt: z.string().max(200).optional(),
});

const findingSchema = z.object({
  id: z.string().min(1),
  ruleId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  category: z.enum(["security", "correctness", "maintainability", "testing", "dependencies"]),
  severity: z.enum(["high", "medium", "low", "info"]),
  evidence: evidenceSchema,
});

const languageSchema = z.object({
  name: z.string().min(1),
  fileCount: z.number().int().nonnegative(),
  bytes: z.number().int().nonnegative(),
  percent: z.number().min(0).max(100),
  evidencePaths: z.array(z.string().min(1)).max(10),
});

const stackEvidenceSchema = z.object({
  path: z.string().min(1),
  detail: z.string().max(160).optional(),
});

const stackItemSchema = z.object({
  name: z.string().min(1),
  category: z.enum([
    "framework",
    "library",
    "runtime",
    "styling",
    "database",
    "orm",
    "testing",
    "tooling",
    "infrastructure",
    "package-manager",
  ]),
  confidence: z.enum(["confirmed", "detected"]),
  evidence: z.array(stackEvidenceSchema).min(1).max(10),
});

const structureSchema = z.object({
  topLevelDirectories: z
    .array(
      z.object({
        path: z.string().min(1),
        fileCount: z.number().int().nonnegative(),
        bytes: z.number().int().nonnegative(),
      }),
    )
    .max(30),
  rootFileCount: z.number().int().nonnegative(),
  maxDepth: z.number().int().nonnegative(),
  testFileCount: z.number().int().nonnegative(),
  documentationFileCount: z.number().int().nonnegative(),
  hasCiConfig: z.boolean(),
  hasContainerConfig: z.boolean(),
  monorepoIndicators: z
    .array(z.object({ path: z.string().min(1), detail: z.string().min(1) }))
    .max(30),
});

const scoreSchema = z.object({
  value: z.number().min(0).max(100).nullable(),
  max: z.literal(100),
  label: z.string().min(1),
  deductions: z.array(
    z.object({
      findingId: z.string().min(1),
      ruleId: z.string().min(1),
      points: z.number().int().nonnegative(),
      reason: z.string().min(1),
    }),
  ),
  notScoredReason: z.string().min(1).optional(),
});

const coverageSchema = z.object({
  treeEntries: z.number().int().nonnegative(),
  retainedSourceFiles: z.number().int().nonnegative(),
  analyzedSourceFiles: z.number().int().nonnegative(),
  analyzedCodeFiles: z.number().int().nonnegative(),
  treeTruncated: z.boolean(),
  contentLimited: z.boolean(),
  limitations: z.array(z.string().min(1)).max(10),
});

const completedSchema = z.object({
  status: z.literal("completed"),
  schemaVersion: z.literal(DETERMINISTIC_ANALYSIS_SCHEMA_VERSION),
  analyzerVersion: z.string().min(1),
  coverage: coverageSchema,
  languages: z.array(languageSchema),
  stack: z.array(stackItemSchema),
  structure: structureSchema,
  findings: z.array(findingSchema).max(100),
  score: scoreSchema,
});

const failedSchema = z.object({
  status: z.literal("failed"),
  schemaVersion: z.literal(DETERMINISTIC_ANALYSIS_SCHEMA_VERSION),
  analyzerVersion: z.string().min(1),
  error: z.object({
    code: z.literal("ANALYSIS_FAILED"),
    message: z.string().min(1).max(500),
  }),
});

export const deterministicAnalysisResultSchema: z.ZodType<DeterministicAnalysisResult> =
  z.discriminatedUnion("status", [completedSchema, failedSchema]);
