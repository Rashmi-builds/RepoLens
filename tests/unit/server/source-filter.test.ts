import { describe, expect, it } from "vitest";

import {
  isIgnoredRepositoryPath,
  isMinifiedContent,
  isProbablyBinary,
  isSourceCandidate,
} from "@/server/github/source-filter";

describe("source filter", () => {
  it("retains the Stage 3 manifest allowlist as source candidates", () => {
    for (const path of [
      "go.mod",
      "go.work",
      "build.gradle",
      "build.gradle.kts",
      "settings.gradle",
      "settings.gradle.kts",
      "gradle.properties",
      "Directory.Build.props",
      "Directory.Packages.props",
      "Service/Service.csproj",
    ]) {
      expect(isSourceCandidate(path), path).toBe(true);
    }
  });

  it("keeps existing extraction filters unchanged", () => {
    for (const path of [
      ".env.local",
      ".env.example",
      "package-lock.json",
      "pnpm-lock.yaml",
      "go.sum",
      "node_modules/react/index.js",
      "dist/app.js",
      "src/app.min.js",
      "src/source-map.js.map",
      "coverage/lcov.info",
    ]) {
      expect(isIgnoredRepositoryPath(path), path).toBe(true);
      expect(isSourceCandidate(path), path).toBe(false);
    }

    expect(isSourceCandidate("src/app/page.tsx")).toBe(true);
    expect(isSourceCandidate("Dockerfile")).toBe(true);
  });

  it("still detects binaries and minified contents", () => {
    expect(isProbablyBinary(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00]))).toBe(true);
    expect(isProbablyBinary(Buffer.from("plain text"))).toBe(false);
    expect(isMinifiedContent(`${"const x=1;".repeat(200)}\n`)).toBe(true);
    expect(isMinifiedContent("const x = 1;\nconsole.log(x);\n")).toBe(false);
  });
});
