import type { SnapshotSourceFile, SnapshotTreeEntry } from "@/types/analysis";
import type {
  MonorepoIndicator,
  ProjectStructure,
  StructureDirectory,
} from "@/types/report-analysis";

import { basenameOf, extensionOf, isTestPath } from "./snapshot-input";

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function isDocumentationPath(path: string): boolean {
  const lower = path.toLowerCase();
  const extension = extensionOf(lower);
  if ([".md", ".mdx", ".rst", ".adoc"].includes(extension)) return true;
  return lower.split("/").some((segment) => segment === "docs" || segment === "documentation");
}

function isCiPath(path: string): boolean {
  const lower = path.toLowerCase();
  const basename = basenameOf(lower);
  return (
    lower.startsWith(".github/workflows/") ||
    lower.startsWith(".circleci/") ||
    basename === ".gitlab-ci.yml" ||
    basename === ".travis.yml" ||
    basename === "azure-pipelines.yml" ||
    basename === "jenkinsfile"
  );
}

function isContainerPath(path: string): boolean {
  const lower = path.toLowerCase();
  const basename = basenameOf(lower);
  return (
    basename === "dockerfile" ||
    basename.startsWith("dockerfile.") ||
    basename === ".dockerignore" ||
    /^(?:docker-)?compose(?:\.ya?ml)?$/.test(basename)
  );
}

function findMonorepoIndicators(
  tree: SnapshotTreeEntry[],
  sourceFiles: SnapshotSourceFile[],
): MonorepoIndicator[] {
  const indicators = new Map<string, string>();
  const treePaths = tree.map((entry) => entry.path).sort(compareStrings);

  for (const path of treePaths) {
    const basename = basenameOf(path.toLowerCase());
    if (basename === "pnpm-workspace.yaml") {
      indicators.set(path, "pnpm workspace file");
    } else if (basename === "turbo.json") {
      indicators.set(path, "Turborepo configuration");
    } else if (basename === "nx.json") {
      indicators.set(path, "Nx configuration");
    } else if (basename === "lerna.json") {
      indicators.set(path, "Lerna configuration");
    } else if (basename === "rush.json") {
      indicators.set(path, "Rush configuration");
    } else if (basename === "go.work") {
      indicators.set(path, "Go workspace file");
    }
  }

  const sortedSources = [...sourceFiles].sort((left, right) =>
    compareStrings(left.path, right.path),
  );

  for (const file of sortedSources) {
    const basename = basenameOf(file.path.toLowerCase());

    if (basename === "package.json") {
      try {
        const parsed: unknown = JSON.parse(file.content);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) continue;
        const workspaces = (parsed as Record<string, unknown>).workspaces;
        const hasWorkspaces =
          (Array.isArray(workspaces) && workspaces.length > 0) ||
          (typeof workspaces === "object" &&
            workspaces !== null &&
            Array.isArray((workspaces as Record<string, unknown>).packages) &&
            ((workspaces as Record<string, unknown>).packages as unknown[]).length > 0);
        if (hasWorkspaces) indicators.set(file.path, "package.json declares workspaces");
      } catch {
        // Malformed manifests are ignored safely.
      }
    } else if (basename === "cargo.toml") {
      const hasWorkspaceSection = file.content
        .replace(/\r\n/g, "\n")
        .split("\n")
        .some((line) => line.trim() === "[workspace]");
      if (hasWorkspaceSection) indicators.set(file.path, "Cargo workspace section");
    }
  }

  return Array.from(indicators.entries())
    .map(([path, detail]) => ({ path, detail }))
    .sort((left, right) => compareStrings(left.path, right.path))
    .slice(0, 30);
}

export function analyzeStructure(
  tree: SnapshotTreeEntry[],
  sourceFiles: SnapshotSourceFile[],
): ProjectStructure {
  const directoryTotals = new Map<string, { fileCount: number; bytes: number }>();
  let rootFileCount = 0;
  let maxDepth = 0;
  let testFileCount = 0;
  let documentationFileCount = 0;
  let hasCiConfig = false;
  let hasContainerConfig = false;

  for (const entry of tree) {
    const segments = entry.path.split("/").filter(Boolean);
    const depth = segments.length;
    if (depth > maxDepth) maxDepth = depth;

    if (depth <= 1) {
      rootFileCount += 1;
    } else {
      const topLevel = segments[0];
      if (topLevel) {
        const current = directoryTotals.get(topLevel) ?? { fileCount: 0, bytes: 0 };
        current.fileCount += 1;
        current.bytes += Math.max(0, entry.size);
        directoryTotals.set(topLevel, current);
      }
    }

    if (isTestPath(entry.path)) testFileCount += 1;
    if (isDocumentationPath(entry.path)) documentationFileCount += 1;
    if (isCiPath(entry.path)) hasCiConfig = true;
    if (isContainerPath(entry.path)) hasContainerConfig = true;
  }

  const topLevelDirectories: StructureDirectory[] = Array.from(directoryTotals.entries())
    .map(([path, value]) => ({
      path,
      fileCount: value.fileCount,
      bytes: value.bytes,
    }))
    .sort((left, right) => {
      if (right.fileCount !== left.fileCount) return right.fileCount - left.fileCount;
      if (right.bytes !== left.bytes) return right.bytes - left.bytes;
      return compareStrings(left.path, right.path);
    })
    .slice(0, 20);

  return {
    topLevelDirectories,
    rootFileCount,
    maxDepth,
    testFileCount,
    documentationFileCount,
    hasCiConfig,
    hasContainerConfig,
    monorepoIndicators: findMonorepoIndicators(tree, sourceFiles),
  };
}
