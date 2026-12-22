import type { SnapshotSourceFile, SnapshotTreeEntry } from "@/types/analysis";

export type RepositoryMetadata = {
  githubId: number;
  owner: string;
  name: string;
  fullName: string;
  htmlUrl: string;
  description: string | null;
  defaultBranch: string;
  primaryLanguage: string | null;
  license: string | null;
  topics: string[];
  stars: number;
  forks: number;
  isArchived: boolean;
  isFork: boolean;
  pushedAt: Date | null;
  githubCreatedAt: Date | null;
  sizeKb: number;
};

export type ExtractedRepositorySnapshot = {
  tree: SnapshotTreeEntry[];
  sourceFiles: SnapshotSourceFile[];
  fileCount: number;
  sourceFileCount: number;
  retainedBytes: number;
  treeTruncated: boolean;
};
