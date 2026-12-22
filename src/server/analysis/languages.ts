import type { SnapshotTreeEntry } from "@/types/analysis";
import type { LanguageStat } from "@/types/report-analysis";

import { basenameOf, extensionOf } from "./snapshot-input";

const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  ".ts": "TypeScript",
  ".tsx": "TypeScript",
  ".mts": "TypeScript",
  ".cts": "TypeScript",
  ".js": "JavaScript",
  ".jsx": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".py": "Python",
  ".rb": "Ruby",
  ".go": "Go",
  ".rs": "Rust",
  ".java": "Java",
  ".kt": "Kotlin",
  ".kts": "Kotlin",
  ".swift": "Swift",
  ".c": "C",
  ".h": "C",
  ".cc": "C++",
  ".cpp": "C++",
  ".cxx": "C++",
  ".hpp": "C++",
  ".cs": "C#",
  ".php": "PHP",
  ".vue": "Vue",
  ".svelte": "Svelte",
  ".html": "HTML",
  ".htm": "HTML",
  ".css": "CSS",
  ".scss": "SCSS",
  ".sass": "Sass",
  ".less": "Less",
  ".sql": "SQL",
  ".sh": "Shell",
  ".bash": "Shell",
  ".zsh": "Shell",
  ".ps1": "PowerShell",
  ".graphql": "GraphQL",
  ".gql": "GraphQL",
  ".dart": "Dart",
  ".scala": "Scala",
  ".ex": "Elixir",
  ".exs": "Elixir",
  ".lua": "Lua",
  ".r": "R",
};

const SPECIAL_FILENAME_LANGUAGE_MAP: Record<string, string> = {
  dockerfile: "Dockerfile",
  makefile: "Makefile",
  gemfile: "Ruby",
  rakefile: "Ruby",
};

type Accumulator = {
  fileCount: number;
  bytes: number;
  paths: string[];
};

function detectLanguage(path: string): string | null {
  const basename = basenameOf(path).toLowerCase();
  const special = SPECIAL_FILENAME_LANGUAGE_MAP[basename];
  if (special) return special;

  const extension = extensionOf(path);
  return EXTENSION_LANGUAGE_MAP[extension] ?? null;
}

export function detectLanguages(tree: SnapshotTreeEntry[]): LanguageStat[] {
  const totals = new Map<string, Accumulator>();

  for (const entry of tree) {
    if (entry.kind !== "source") continue;

    const language = detectLanguage(entry.path);
    if (!language) continue;

    const current = totals.get(language) ?? { fileCount: 0, bytes: 0, paths: [] };
    current.fileCount += 1;
    current.bytes += Math.max(0, entry.size);
    if (current.paths.length < 3) current.paths.push(entry.path);
    totals.set(language, current);
  }

  const totalBytes = Array.from(totals.values()).reduce((sum, value) => sum + value.bytes, 0);

  return Array.from(totals.entries())
    .map(([name, value]) => ({
      name,
      fileCount: value.fileCount,
      bytes: value.bytes,
      percent: totalBytes > 0 ? Math.round((value.bytes / totalBytes) * 1000) / 10 : 0,
      evidencePaths: [...value.paths].sort(),
    }))
    .sort((left, right) => {
      if (right.bytes !== left.bytes) return right.bytes - left.bytes;
      return left.name.localeCompare(right.name);
    });
}
