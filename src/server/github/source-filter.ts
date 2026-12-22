import "server-only";

/**
 * Central size and count limits. They keep archive processing bounded and keep
 * stored snapshots comfortably inside the Neon Free plan's 1 GB project limit.
 */
export const SNAPSHOT_LIMITS = {
  maxRepositorySizeKb: 30 * 1024,
  maxArchiveBytes: 20 * 1024 * 1024,
  maxUncompressedBytes: 75 * 1024 * 1024,
  maxEntries: 8_000,
  maxTreeEntries: 5_000,
  maxSourceFiles: 250,
  maxSourceFileBytes: 128 * 1024,
  maxRetainedBytes: 4 * 1024 * 1024,
} as const;

const IGNORED_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  ".hg",
  ".svn",
  "dist",
  "build",
  "out",
  "coverage",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".astro",
  ".output",
  ".turbo",
  ".cache",
  ".parcel-cache",
  ".vercel",
  "vendor",
  "bower_components",
  "jspm_packages",
  "__pycache__",
  ".venv",
  "venv",
  ".tox",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".gradle",
  ".idea",
  ".vscode",
  ".yarn",
  ".pnpm-store",
  "target",
  "pods",
  "deriveddata",
]);

const IGNORED_FILENAMES = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "npm-shrinkwrap.json",
  "composer.lock",
  "gemfile.lock",
  "poetry.lock",
  "cargo.lock",
  "uv.lock",
  "pipfile.lock",
  "go.sum",
  "flake.lock",
]);

const MINIFIED_FILE_PATTERN = /\.(?:min|bundle|chunk)\.(?:js|mjs|cjs|css)$|\.(?:map|snap)$/i;

const SOURCE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".rb",
  ".go",
  ".rs",
  ".java",
  ".kt",
  ".kts",
  ".swift",
  ".c",
  ".h",
  ".cc",
  ".cpp",
  ".cxx",
  ".hpp",
  ".cs",
  ".csproj",
  ".php",
  ".vue",
  ".svelte",
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".sass",
  ".less",
  ".sql",
  ".sh",
  ".bash",
  ".zsh",
  ".ps1",
  ".yml",
  ".yaml",
  ".toml",
  ".json",
  ".md",
  ".mdx",
  ".txt",
  ".graphql",
  ".gql",
  ".xml",
  ".dart",
  ".scala",
  ".ex",
  ".exs",
  ".lua",
  ".r",
  ".prisma",
  ".proto",
  ".tf",
]);

const SOURCE_FILENAMES = new Set([
  "dockerfile",
  "makefile",
  "cmakelists.txt",
  "procfile",
  "gemfile",
  "rakefile",
  "justfile",
  "jenkinsfile",
  "vagrantfile",
  "brewfile",
  "podfile",
  // Stage 3 manifest allowlist for deterministic stack detection.
  "go.mod",
  "go.work",
  "build.gradle",
  "build.gradle.kts",
  "settings.gradle",
  "settings.gradle.kts",
  "gradle.properties",
  "directory.build.props",
  "directory.packages.props",
]);

function basenameOf(path: string): string {
  const segments = path.split("/");
  return segments[segments.length - 1] ?? path;
}

export function isIgnoredRepositoryPath(path: string): boolean {
  const segments = path.toLowerCase().split("/");
  const filename = segments[segments.length - 1] ?? "";

  if (segments.some((segment) => IGNORED_DIRECTORIES.has(segment))) return true;
  if (filename.startsWith(".env")) return true;
  if (IGNORED_FILENAMES.has(filename)) return true;
  if (MINIFIED_FILE_PATTERN.test(filename)) return true;
  if (filename.endsWith(".lock")) return true;

  return false;
}

export function isSourceCandidate(path: string): boolean {
  if (isIgnoredRepositoryPath(path)) return false;

  const basename = basenameOf(path).toLowerCase();
  if (SOURCE_FILENAMES.has(basename)) return true;

  const dotIndex = basename.lastIndexOf(".");
  if (dotIndex <= 0) return false;
  return SOURCE_EXTENSIONS.has(basename.slice(dotIndex));
}

export function isProbablyBinary(buffer: Buffer): boolean {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8192));
  return sample.includes(0);
}

export function isMinifiedContent(content: string): boolean {
  if (content.length < 1_000) return false;

  const lines = content.split(/\r?\n/);
  let nonEmptyLines = 0;
  let longestLine = 0;

  for (const line of lines) {
    if (line.trim().length > 0) nonEmptyLines += 1;
    if (line.length > longestLine) longestLine = line.length;
  }

  if (nonEmptyLines === 0) return false;
  if (longestLine > 5_000) return true;

  return nonEmptyLines <= 3 && content.length / nonEmptyLines > 800;
}
