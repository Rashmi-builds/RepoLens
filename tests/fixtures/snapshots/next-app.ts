import type { SnapshotSourceFile, SnapshotTreeEntry } from "@/types/analysis";
import type { SnapshotAnalysisInput } from "@/server/analysis";

const PACKAGE_JSON = JSON.stringify(
  {
    name: "fixture-app",
    private: true,
    scripts: {
      dev: "next dev",
      build: "next build",
      lint: "eslint .",
    },
    dependencies: {
      next: "15.0.0",
      react: "19.0.0",
      "left-pad": "*",
    },
    devDependencies: {
      typescript: "5.0.0",
      tailwindcss: "4.0.0",
      vitest: "1.0.0",
    },
    packageManager: "pnpm@9.0.0",
  },
  null,
  2,
);

const PAGE_TSX = [
  "export default function Page() {",
  '  // console.log("comment only");',
  '  console.log("debug");',
  "  // TODO: remove debug logging",
  "  return null;",
  "}",
  "",
].join("\n");

const TEST_TSX = [
  'import { it } from "vitest";',
  'console.log("test log");',
  "it('works', () => {});",
  "",
].join("\n");

const FILES: Array<{ path: string; content: string }> = [
  { path: "package.json", content: PACKAGE_JSON },
  { path: "next.config.ts", content: "export default {};\n" },
  { path: "src/app/page.tsx", content: PAGE_TSX },
  { path: "src/app/page.test.tsx", content: TEST_TSX },
  { path: "README.md", content: "# Fixture App\n" },
  { path: ".github/workflows/ci.yml", content: "name: CI\n" },
  { path: "Dockerfile", content: "FROM node:20\n" },
];

function toSourceFile(file: { path: string; content: string }): SnapshotSourceFile {
  return {
    path: file.path,
    size: Buffer.byteLength(file.content, "utf8"),
    content: file.content,
  };
}

export function makeNextAppSnapshot(): SnapshotAnalysisInput {
  const sourceFiles = FILES.map(toSourceFile);
  const tree: SnapshotTreeEntry[] = [
    ...sourceFiles.map((file) => ({
      path: file.path,
      size: file.size,
      kind: "source" as const,
    })),
    { path: "public/logo.png", size: 1200, kind: "other" },
  ];

  return {
    commitSha: "1111111111111111111111111111111111111111",
    tree,
    sourceFiles,
    fileCount: tree.length,
    sourceFileCount: sourceFiles.length,
    retainedBytes: sourceFiles.reduce((sum, file) => sum + file.size, 0),
    treeTruncated: false,
  };
}
