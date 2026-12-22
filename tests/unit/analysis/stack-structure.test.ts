import { describe, expect, it } from "vitest";

import { analyzeStructure } from "@/server/analysis/structure";
import { detectTechStack } from "@/server/analysis/tech-stack";
import type { SnapshotSourceFile, SnapshotTreeEntry } from "@/types/analysis";

function source(path: string, content: string): SnapshotSourceFile {
  return { path, size: Buffer.byteLength(content, "utf8"), content };
}

function treeFor(files: SnapshotSourceFile[], extra: string[] = []): SnapshotTreeEntry[] {
  return [
    ...files.map((file) => ({ path: file.path, size: file.size, kind: "source" as const })),
    ...extra.map((path) => ({ path, size: 100, kind: "other" as const })),
  ];
}

describe("detectTechStack", () => {
  it("detects ecosystem tools from actual manifest contents and ignores malformed JSON", () => {
    const files = [
      source(
        "requirements.txt",
        "Django>=5.0\n# flask is only mentioned in this comment\nfastapi==0.115\n",
      ),
      source("Gemfile", 'gem "rails"\ngem "rspec"\n'),
      source("Cargo.toml", '[dependencies]\naxum = "0.7"\nserde = "1"\n'),
      source("composer.json", JSON.stringify({ require: { "laravel/framework": "^11.0" } })),
      source("package.json", "{ malformed"),
    ];
    const stack = detectTechStack(treeFor(files), files);

    expect(stack.map((item) => item.name)).toEqual(
      expect.arrayContaining([
        "Django",
        "FastAPI",
        "Ruby on Rails",
        "RSpec",
        "Axum",
        "Serde",
        "Laravel",
      ]),
    );
    expect(stack.map((item) => item.name)).not.toContain("Flask");
    expect(stack.map((item) => item.name)).not.toContain("Next.js");
    for (const item of stack) {
      expect(item.evidence.length).toBeGreaterThan(0);
      for (const evidence of item.evidence) {
        expect(evidence.path.length).toBeGreaterThan(0);
      }
    }
  });

  it("uses path-only evidence for manifests that were not retained as source", () => {
    const files = [source("main.go", "package main\nfunc main() {}\n")];
    const tree: SnapshotTreeEntry[] = [
      { path: "main.go", size: 31, kind: "source" },
      { path: "go.mod", size: 50, kind: "other" },
      { path: "Dockerfile", size: 20, kind: "source" },
      { path: ".github/workflows/ci.yml", size: 20, kind: "source" },
      { path: "infra/main.tf", size: 20, kind: "source" },
    ];

    const stack = detectTechStack(tree, files);
    const names = stack.map((item) => item.name);

    expect(names).toEqual(
      expect.arrayContaining(["Go modules", "Docker", "GitHub Actions", "Terraform"]),
    );
    const goModules = stack.find((item) => item.name === "Go modules");
    expect(goModules?.confidence).toBe("detected");
    expect(goModules?.evidence).toEqual([{ path: "go.mod", detail: "module file" }]);
    expect(names).not.toContain("Next.js");
  });

  it("detects package manager from packageManager and workspace files", () => {
    const files = [
      source(
        "package.json",
        JSON.stringify({ packageManager: "pnpm@9.0.0", engines: { node: ">=20" } }),
      ),
    ];
    const tree: SnapshotTreeEntry[] = [
      ...treeFor(files),
      { path: "pnpm-workspace.yaml", size: 20, kind: "source" },
      { path: "turbo.json", size: 20, kind: "source" },
    ];

    const stack = detectTechStack(tree, files);
    expect(stack.find((item) => item.name === "pnpm")?.confidence).toBe("confirmed");
    expect(stack.find((item) => item.name === "Node.js")?.confidence).toBe("confirmed");
    expect(stack.find((item) => item.name === "Turborepo")?.category).toBe("tooling");
  });
});

describe("analyzeStructure", () => {
  it("summarizes real tree paths and monorepo indicators", () => {
    const files = [
      source("package.json", JSON.stringify({ workspaces: ["packages/*"] })),
      source("packages/a/src/index.ts", "export {};\n"),
      source("packages/a/src/index.test.ts", "export {};\n"),
      source("docs/guide.md", "# Guide\n"),
      source("Dockerfile", "FROM node:20\n"),
    ];
    const tree = treeFor(files, [
      ".github/workflows/ci.yml",
      "packages/a/package.json",
      "assets/logo.png",
    ]);
    const structure = analyzeStructure(tree, files);

    expect(structure.rootFileCount).toBe(2);
    expect(structure.maxDepth).toBe(4);
    expect(structure.testFileCount).toBe(1);
    expect(structure.documentationFileCount).toBe(1);
    expect(structure.hasCiConfig).toBe(true);
    expect(structure.hasContainerConfig).toBe(true);
    expect(structure.monorepoIndicators).toEqual([
      { path: "package.json", detail: "package.json declares workspaces" },
    ]);
    expect(structure.topLevelDirectories[0]).toMatchObject({ path: "packages", fileCount: 3 });
  });
});
