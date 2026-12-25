import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";

const require = createRequire(import.meta.url);
const tar = require("tar-stream");

if (process.env.E2E_TEST_MODE !== "1") {
  console.error("The E2E fake GitHub server refuses to start without E2E_TEST_MODE=1.");
  process.exit(1);
}

const port = Number(process.env.E2E_FAKE_GITHUB_PORT ?? "4010");
const COMMIT_SHA = "0123456789abcdef0123456789abcdef01234567";

const fixtureFiles = [
  {
    path: "package.json",
    content: `${JSON.stringify(
      {
        name: "repolens-e2e-sample-app",
        version: "1.0.0",
        private: true,
        scripts: {
          dev: "next dev",
          build: "next build",
          test: "vitest run",
        },
        dependencies: {
          next: "16.0.0",
          react: "19.0.0",
          pg: "^8.0.0",
          "legacy-helper": "*",
        },
        devDependencies: {
          typescript: "^5.0.0",
          vitest: "^3.0.0",
        },
      },
      null,
      2,
    )}\n`,
  },
  {
    path: "tsconfig.json",
    content: `${JSON.stringify(
      {
        compilerOptions: {
          target: "ES2017",
          lib: ["dom", "esnext"],
          strict: true,
          noEmit: true,
        },
        include: ["src/**/*.ts", "src/**/*.tsx"],
      },
      null,
      2,
    )}\n`,
  },
  {
    path: "README.md",
    content: "# E2E sample app\n\nA deterministic local fixture repository for RepoLens tests.\n",
  },
  {
    path: "next.config.ts",
    content: "const nextConfig = {};\n\nexport default nextConfig;\n",
  },
  {
    path: "src/legacy.js",
    content:
      "export function runLegacy(input) {\n  console.log('legacy debug', input);\n  return eval(input);\n}\n",
  },
  {
    path: "src/features.ts",
    content:
      "// TODO: replace this fixture helper with a typed client\nexport function featureName(value: string): string {\n  // @ts-ignore intentionally exercises the suppression rule\n  return value.toUpperCase();\n}\n",
  },
  {
    path: "tests/features.test.ts",
    content:
      "import { featureName } from '../src/features';\n\nexport function checkFeatureName(): string {\n  return featureName('repolens');\n}\n",
  },
];

async function createTarball() {
  const pack = tar.pack();
  const chunks = [];

  pack.on("data", (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve, reject) => {
    pack.on("end", resolve);
    pack.on("error", reject);
  });

  const prefix = `repolens-e2e-sample-app-${COMMIT_SHA}`;
  for (const file of fixtureFiles) {
    pack.entry({ name: `${prefix}/${file.path}`, mode: 0o644 }, file.content);
  }
  pack.finalize();

  await finished;
  return gzipSync(Buffer.concat(chunks));
}

function sendJson(response, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.byteLength,
    "Cache-Control": "no-store",
  });
  response.end(body);
}

function sendBuffer(response, status, body, contentType) {
  response.writeHead(status, {
    "Content-Type": contentType,
    "Content-Length": body.byteLength,
    "Cache-Control": "no-store",
  });
  response.end(body);
}

function repositoryId(owner, repo) {
  const digest = createHash("sha256").update(`${owner}/${repo}`).digest();
  return digest.readUIntBE(0, 6);
}

function repositoryMetadata(owner, repo) {
  return {
    id: repositoryId(owner, repo),
    owner: { login: owner },
    name: repo,
    full_name: `${owner}/${repo}`,
    html_url: `https://github.com/${owner}/${repo}`,
    description: "Deterministic local RepoLens E2E fixture repository.",
    default_branch: "main",
    language: "TypeScript",
    license: { key: "mit", name: "MIT License", spdx_id: "MIT" },
    topics: ["e2e", "fixture"],
    stargazers_count: 42,
    forks_count: 7,
    archived: false,
    fork: false,
    private: repo === "private-app",
    pushed_at: "2026-01-15T12:00:00Z",
    created_at: "2025-01-15T12:00:00Z",
    size: 256,
  };
}

const tarballPromise = createTarball();

const server = createServer(async (request, response) => {
  try {
    if (request.method !== "GET" && request.method !== "HEAD") {
      sendJson(response, 405, { message: "Method Not Allowed" });
      return;
    }

    const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);

    if (url.pathname === "/health") {
      sendJson(response, 200, { ok: true });
      return;
    }

    const segments = url.pathname
      .split("/")
      .filter(Boolean)
      .map((segment) => decodeURIComponent(segment));

    if (segments[0] !== "repos" || segments.length < 3) {
      sendJson(response, 404, { message: "Not Found" });
      return;
    }

    const owner = segments[1];
    const repo = segments[2];
    if (!owner || !repo) {
      sendJson(response, 404, { message: "Not Found" });
      return;
    }

    if (segments.length === 3) {
      sendJson(response, 200, repositoryMetadata(owner, repo));
      return;
    }

    if (segments.length === 5 && segments[3] === "commits") {
      sendJson(response, 200, {
        sha: COMMIT_SHA,
        commit: { message: "Fixture snapshot commit" },
      });
      return;
    }

    if (segments.length === 5 && segments[3] === "tarball") {
      const tarball = await tarballPromise;
      sendBuffer(response, 200, tarball, "application/gzip");
      return;
    }

    sendJson(response, 404, { message: "Not Found" });
  } catch {
    sendJson(response, 500, { message: "Internal fixture error" });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Fake GitHub server listening on http://127.0.0.1:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    server.close(() => process.exit(0));
  });
}
