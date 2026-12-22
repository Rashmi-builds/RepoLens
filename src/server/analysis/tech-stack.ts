import type { SnapshotSourceFile, SnapshotTreeEntry } from "@/types/analysis";
import type { TechStackCategory, TechStackEvidence, TechStackItem } from "@/types/report-analysis";

import { basenameOf, extensionOf, sanitizeExcerpt } from "./snapshot-input";

type StackMapping = {
  name: string;
  category: TechStackCategory;
};

type MutableStackItem = {
  name: string;
  category: TechStackCategory;
  confidence: "confirmed" | "detected";
  evidence: Map<string, TechStackEvidence>;
};

type StackAccumulator = Map<string, MutableStackItem>;

const CATEGORY_ORDER: TechStackCategory[] = [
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
];

const NPM_STACK_MAP: Record<string, StackMapping> = {
  react: { name: "React", category: "library" },
  "react-dom": { name: "React", category: "library" },
  next: { name: "Next.js", category: "framework" },
  vue: { name: "Vue", category: "framework" },
  nuxt: { name: "Nuxt", category: "framework" },
  svelte: { name: "Svelte", category: "framework" },
  "@sveltejs/kit": { name: "SvelteKit", category: "framework" },
  "@angular/core": { name: "Angular", category: "framework" },
  astro: { name: "Astro", category: "framework" },
  "solid-js": { name: "Solid", category: "framework" },
  preact: { name: "Preact", category: "framework" },
  express: { name: "Express", category: "framework" },
  fastify: { name: "Fastify", category: "framework" },
  koa: { name: "Koa", category: "framework" },
  "@nestjs/core": { name: "NestJS", category: "framework" },
  "@remix-run/react": { name: "Remix", category: "framework" },
  gatsby: { name: "Gatsby", category: "framework" },
  electron: { name: "Electron", category: "framework" },
  "react-native": { name: "React Native", category: "framework" },
  tailwindcss: { name: "Tailwind CSS", category: "styling" },
  sass: { name: "Sass", category: "styling" },
  less: { name: "Less", category: "styling" },
  "styled-components": { name: "styled-components", category: "styling" },
  "@emotion/react": { name: "Emotion", category: "styling" },
  prisma: { name: "Prisma", category: "orm" },
  "@prisma/client": { name: "Prisma", category: "orm" },
  "drizzle-orm": { name: "Drizzle ORM", category: "orm" },
  mongoose: { name: "Mongoose", category: "orm" },
  sequelize: { name: "Sequelize", category: "orm" },
  typeorm: { name: "TypeORM", category: "orm" },
  pg: { name: "PostgreSQL", category: "database" },
  mysql2: { name: "MySQL", category: "database" },
  mongodb: { name: "MongoDB", category: "database" },
  redis: { name: "Redis", category: "database" },
  ioredis: { name: "Redis", category: "database" },
  "@supabase/supabase-js": { name: "Supabase", category: "database" },
  firebase: { name: "Firebase", category: "database" },
  vitest: { name: "Vitest", category: "testing" },
  jest: { name: "Jest", category: "testing" },
  mocha: { name: "Mocha", category: "testing" },
  "@playwright/test": { name: "Playwright", category: "testing" },
  cypress: { name: "Cypress", category: "testing" },
  "@testing-library/react": { name: "Testing Library", category: "testing" },
  typescript: { name: "TypeScript", category: "tooling" },
  vite: { name: "Vite", category: "tooling" },
  webpack: { name: "Webpack", category: "tooling" },
  eslint: { name: "ESLint", category: "tooling" },
  prettier: { name: "Prettier", category: "tooling" },
  turbo: { name: "Turborepo", category: "tooling" },
  nx: { name: "Nx", category: "tooling" },
  storybook: { name: "Storybook", category: "tooling" },
  "@storybook/react": { name: "Storybook", category: "tooling" },
};

const PYTHON_STACK_MAP: Record<string, StackMapping> = {
  django: { name: "Django", category: "framework" },
  flask: { name: "Flask", category: "framework" },
  fastapi: { name: "FastAPI", category: "framework" },
  starlette: { name: "Starlette", category: "framework" },
  streamlit: { name: "Streamlit", category: "framework" },
  pandas: { name: "pandas", category: "library" },
  numpy: { name: "NumPy", category: "library" },
  "scikit-learn": { name: "scikit-learn", category: "library" },
  sqlalchemy: { name: "SQLAlchemy", category: "orm" },
  pydantic: { name: "Pydantic", category: "library" },
  celery: { name: "Celery", category: "library" },
  torch: { name: "PyTorch", category: "library" },
  tensorflow: { name: "TensorFlow", category: "library" },
  pytest: { name: "pytest", category: "testing" },
  ruff: { name: "Ruff", category: "tooling" },
  poetry: { name: "Poetry", category: "package-manager" },
  uv: { name: "uv", category: "package-manager" },
};

const RUBY_STACK_MAP: Record<string, StackMapping> = {
  rails: { name: "Ruby on Rails", category: "framework" },
  sinatra: { name: "Sinatra", category: "framework" },
  rspec: { name: "RSpec", category: "testing" },
  "rails-rspec": { name: "RSpec", category: "testing" },
  sidekiq: { name: "Sidekiq", category: "library" },
  devise: { name: "Devise", category: "library" },
  pg: { name: "PostgreSQL", category: "database" },
  puma: { name: "Puma", category: "runtime" },
  jekyll: { name: "Jekyll", category: "framework" },
};

const RUST_CRATE_MAP: Record<string, StackMapping> = {
  axum: { name: "Axum", category: "framework" },
  "actix-web": { name: "Actix Web", category: "framework" },
  rocket: { name: "Rocket", category: "framework" },
  warp: { name: "Warp", category: "framework" },
  tokio: { name: "Tokio", category: "runtime" },
  serde: { name: "Serde", category: "library" },
  diesel: { name: "Diesel", category: "orm" },
  sqlx: { name: "SQLx", category: "database" },
  tauri: { name: "Tauri", category: "framework" },
  yew: { name: "Yew", category: "framework" },
  leptos: { name: "Leptos", category: "framework" },
  bevy: { name: "Bevy", category: "framework" },
  tonic: { name: "gRPC", category: "library" },
};

const GO_MODULE_MAP: Record<string, StackMapping> = {
  "github.com/gin-gonic/gin": { name: "Gin", category: "framework" },
  "github.com/gofiber/fiber": { name: "Fiber", category: "framework" },
  "github.com/labstack/echo": { name: "Echo", category: "framework" },
  "github.com/gorilla/mux": { name: "Gorilla Mux", category: "framework" },
  "gorm.io/gorm": { name: "GORM", category: "orm" },
  "google.golang.org/grpc": { name: "gRPC", category: "library" },
};

const COMPOSER_STACK_MAP: Record<string, StackMapping> = {
  "laravel/framework": { name: "Laravel", category: "framework" },
  "symfony/framework-bundle": { name: "Symfony", category: "framework" },
  "slim/slim": { name: "Slim", category: "framework" },
  "phpunit/phpunit": { name: "PHPUnit", category: "testing" },
  "pestphp/pest": { name: "Pest", category: "testing" },
};

const DART_DEPENDENCY_MAP: Record<string, StackMapping> = {
  flutter: { name: "Flutter", category: "framework" },
  provider: { name: "Provider", category: "library" },
  riverpod: { name: "Riverpod", category: "library" },
  flutter_riverpod: { name: "Riverpod", category: "library" },
  bloc: { name: "Bloc", category: "library" },
  flutter_bloc: { name: "Bloc", category: "library" },
  go_router: { name: "GoRouter", category: "library" },
  dio: { name: "Dio", category: "library" },
};

const DOTNET_PACKAGE_MAP: Record<string, StackMapping> = {
  "microsoft.aspnetcore": { name: "ASP.NET Core", category: "framework" },
  "microsoft.entityframeworkcore": { name: "Entity Framework Core", category: "orm" },
  xunit: { name: "xUnit", category: "testing" },
  nunit: { name: "NUnit", category: "testing" },
  "mstest.testframework": { name: "MSTest", category: "testing" },
};

const SWIFT_PACKAGE_MAP: Record<string, StackMapping> = {
  vapor: { name: "Vapor", category: "framework" },
  "swift-nio": { name: "SwiftNIO", category: "library" },
  xctest: { name: "XCTest", category: "testing" },
};

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function addStackItem(
  accumulator: StackAccumulator,
  name: string,
  category: TechStackCategory,
  confidence: "confirmed" | "detected",
  evidence: TechStackEvidence,
): void {
  const key = `${category}:${name}`;
  const existing = accumulator.get(key) ?? {
    name,
    category,
    confidence,
    evidence: new Map<string, TechStackEvidence>(),
  };

  if (confidence === "confirmed") existing.confidence = "confirmed";

  if (evidence.path && existing.evidence.size < 8) {
    const evidenceKey = `${evidence.path}\u0000${evidence.detail ?? ""}`;
    if (!existing.evidence.has(evidenceKey)) {
      existing.evidence.set(evidenceKey, {
        path: evidence.path,
        ...(evidence.detail ? { detail: sanitizeExcerpt(evidence.detail, 120) } : {}),
      });
    }
  }

  accumulator.set(key, existing);
}

function parseJsonRecord(content: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(content);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function normalizePackageName(value: string): string {
  return value.trim().toLowerCase().replace(/_/g, "-");
}

function getRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function scanPackageJson(path: string, content: string, accumulator: StackAccumulator): void {
  const parsed = parseJsonRecord(content);
  if (!parsed) return;

  addStackItem(accumulator, "Node.js", "runtime", "detected", {
    path,
    detail: "package manifest",
  });

  const engines = getRecord(parsed.engines);
  if (engines && typeof engines.node === "string") {
    addStackItem(accumulator, "Node.js", "runtime", "confirmed", {
      path,
      detail: `engines.node: ${engines.node}`,
    });
  }

  if (typeof parsed.packageManager === "string") {
    const managerName = parsed.packageManager.split("@")[0]?.toLowerCase();
    const managerMap: Record<string, string> = {
      pnpm: "pnpm",
      yarn: "Yarn",
      npm: "npm",
      bun: "Bun",
    };
    const mapped = managerName ? managerMap[managerName] : undefined;
    if (mapped) {
      addStackItem(accumulator, mapped, "package-manager", "confirmed", {
        path,
        detail: `packageManager: ${parsed.packageManager}`,
      });
    }
  }

  for (const section of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ]) {
    const dependencies = getRecord(parsed[section]);
    if (!dependencies) continue;

    for (const [dependency, version] of Object.entries(dependencies)) {
      if (typeof version !== "string") continue;
      const mapped = NPM_STACK_MAP[dependency];
      if (!mapped) continue;

      addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
        path,
        detail: `dependency: ${dependency}@${version}`,
      });
    }
  }
}

function scanPythonDependencyLine(path: string, line: string, accumulator: StackAccumulator): void {
  const withoutComment = line.replace(/#.*$/, "");
  const tokens = withoutComment.match(/[A-Za-z][A-Za-z0-9_.-]*/g) ?? [];

  for (const token of tokens) {
    const mapped = PYTHON_STACK_MAP[normalizePackageName(token)];
    if (!mapped) continue;
    addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
      path,
      detail: `dependency: ${token}`,
    });
  }
}

function scanRequirementsFile(path: string, content: string, accumulator: StackAccumulator): void {
  for (const rawLine of content.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("-")) continue;

    const nameMatch = /^([A-Za-z0-9_.-]+)/.exec(line);
    if (!nameMatch?.[1]) continue;

    const mapped = PYTHON_STACK_MAP[normalizePackageName(nameMatch[1])];
    if (!mapped) continue;

    addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
      path,
      detail: `dependency: ${nameMatch[1]}`,
    });
  }
}

function scanPyprojectToml(path: string, content: string, accumulator: StackAccumulator): void {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let currentSection = "";
  let inDependencyArray = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    if (line.startsWith("[") && line.endsWith("]")) {
      currentSection = line.toLowerCase();
      inDependencyArray = false;
    }

    if (currentSection.startsWith("[tool.")) {
      const tools: Array<[string, StackMapping]> = [
        ["[tool.poetry", { name: "Poetry", category: "package-manager" }],
        ["[tool.pytest", { name: "pytest", category: "testing" }],
        ["[tool.ruff", { name: "Ruff", category: "tooling" }],
        ["[tool.uv", { name: "uv", category: "package-manager" }],
      ];
      for (const [prefix, mapping] of tools) {
        if (line.startsWith(prefix)) {
          addStackItem(accumulator, mapping.name, mapping.category, "confirmed", {
            path,
            detail: `manifest entry: ${line}`,
          });
        }
      }
    }

    const dependencyAssignment = /^(?:dependencies|optional-dependencies)\s*=/i.test(line);
    if (currentSection.includes("dependencies") || dependencyAssignment || inDependencyArray) {
      scanPythonDependencyLine(path, line, accumulator);
      if (dependencyAssignment && !line.includes("]")) inDependencyArray = true;
      if (inDependencyArray && line.includes("]")) inDependencyArray = false;
    }
  }
}

function scanPipfile(path: string, content: string, accumulator: StackAccumulator): void {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let inPackages = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    if (line.startsWith("[")) {
      inPackages = line === "[packages]" || line === "[dev-packages]";
      continue;
    }

    if (!inPackages) continue;
    const nameMatch = /^["']?([A-Za-z0-9_.-]+)["']?\s*=/.exec(line);
    if (!nameMatch?.[1]) continue;

    const mapped = PYTHON_STACK_MAP[normalizePackageName(nameMatch[1])];
    if (!mapped) continue;

    addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
      path,
      detail: `dependency: ${nameMatch[1]}`,
    });
  }
}

function scanSetupFile(path: string, content: string, accumulator: StackAccumulator): void {
  for (const rawLine of content.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (!/install_requires|tests_require|dependencies|requirements/i.test(line)) continue;
    scanPythonDependencyLine(path, line, accumulator);
  }
}

function scanCargoToml(path: string, content: string, accumulator: StackAccumulator): void {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let inDependencySection = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    if (line.startsWith("[") && line.endsWith("]")) {
      inDependencySection = /dependencies/i.test(line);
      continue;
    }

    if (!inDependencySection) continue;
    const nameMatch = /^([A-Za-z0-9_-]+)\s*=/.exec(line);
    if (!nameMatch?.[1]) continue;

    const mapped = RUST_CRATE_MAP[nameMatch[1].toLowerCase()];
    if (!mapped) continue;

    addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
      path,
      detail: `crate: ${nameMatch[1]}`,
    });
  }
}

function scanGoMod(path: string, content: string, accumulator: StackAccumulator): void {
  addStackItem(accumulator, "Go modules", "package-manager", "confirmed", { path });

  for (const rawLine of content.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("//")) continue;

    for (const [moduleName, mapped] of Object.entries(GO_MODULE_MAP)) {
      if (!line.includes(moduleName)) continue;
      addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
        path,
        detail: `module: ${moduleName}`,
      });
    }
  }
}

function scanGemfile(path: string, content: string, accumulator: StackAccumulator): void {
  for (const rawLine of content.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const match = /^gem\s+["']([^"']+)["']/.exec(line);
    if (!match?.[1]) continue;

    const mapped = RUBY_STACK_MAP[match[1].toLowerCase()];
    if (!mapped) continue;

    addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
      path,
      detail: `gem: ${match[1]}`,
    });
  }
}

function scanComposerJson(path: string, content: string, accumulator: StackAccumulator): void {
  const parsed = parseJsonRecord(content);
  if (!parsed) return;

  for (const section of ["require", "require-dev"]) {
    const dependencies = getRecord(parsed[section]);
    if (!dependencies) continue;

    for (const [dependency, version] of Object.entries(dependencies)) {
      if (typeof version !== "string") continue;
      const mapped = COMPOSER_STACK_MAP[dependency.toLowerCase()];
      if (!mapped) continue;

      addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
        path,
        detail: `package: ${dependency}`,
      });
    }
  }
}

function scanTokenManifest(
  path: string,
  content: string,
  patterns: Array<{ pattern: RegExp; mapping: StackMapping; detail: string }>,
  accumulator: StackAccumulator,
): void {
  const lines = content.replace(/\r\n/g, "\n").split("\n");

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("<!--")) continue;

    for (const { pattern, mapping, detail } of patterns) {
      if (!pattern.test(line)) continue;
      addStackItem(accumulator, mapping.name, mapping.category, "confirmed", {
        path,
        detail: `${detail}: ${matchDetail(line, pattern)}`,
      });
    }
  }
}

function matchDetail(line: string, pattern: RegExp): string {
  const match = pattern.exec(line);
  return match?.[0] ?? line;
}

function scanGradle(
  path: string,
  content: string | undefined,
  accumulator: StackAccumulator,
): void {
  addStackItem(accumulator, "Gradle", "package-manager", "detected", { path });
  if (!content) return;

  const patterns: Array<{ pattern: RegExp; mapping: StackMapping; detail: string }> = [
    {
      pattern: /org\.springframework\.boot/i,
      mapping: { name: "Spring Boot", category: "framework" },
      detail: "dependency",
    },
    {
      pattern: /com\.android\.(?:application|library)/i,
      mapping: { name: "Android", category: "framework" },
      detail: "plugin",
    },
    { pattern: /junit/i, mapping: { name: "JUnit", category: "testing" }, detail: "dependency" },
    {
      pattern: /kotlin\("jvm"\)/i,
      mapping: { name: "Kotlin", category: "library" },
      detail: "plugin",
    },
  ];
  scanTokenManifest(path, content, patterns, accumulator);
}

function scanMavenPom(path: string, content: string, accumulator: StackAccumulator): void {
  const patterns: Array<{ pattern: RegExp; mapping: StackMapping; detail: string }> = [
    {
      pattern: /spring-boot/i,
      mapping: { name: "Spring Boot", category: "framework" },
      detail: "artifact",
    },
    {
      pattern: /springframework/i,
      mapping: { name: "Spring Framework", category: "framework" },
      detail: "artifact",
    },
    { pattern: /hibernate/i, mapping: { name: "Hibernate", category: "orm" }, detail: "artifact" },
    { pattern: /junit/i, mapping: { name: "JUnit", category: "testing" }, detail: "artifact" },
    {
      pattern: /quarkus/i,
      mapping: { name: "Quarkus", category: "framework" },
      detail: "artifact",
    },
    {
      pattern: /micronaut/i,
      mapping: { name: "Micronaut", category: "framework" },
      detail: "artifact",
    },
  ];
  scanTokenManifest(path, content, patterns, accumulator);
}

function scanPubspec(path: string, content: string, accumulator: StackAccumulator): void {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let inDependencies = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    if (!rawLine.startsWith(" ") && /^[A-Za-z_]+:\s*$/.test(line)) {
      inDependencies = line === "dependencies:" || line === "dev_dependencies:";
      continue;
    }

    if (!inDependencies) continue;
    const nameMatch = /^([A-Za-z0-9_]+)\s*:/.exec(line);
    if (!nameMatch?.[1]) continue;

    const mapped = DART_DEPENDENCY_MAP[nameMatch[1].toLowerCase()];
    if (!mapped) continue;

    addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
      path,
      detail: `dependency: ${nameMatch[1]}`,
    });
  }

  if (/\bsdk:\s*flutter\b/i.test(content)) {
    addStackItem(accumulator, "Flutter", "framework", "confirmed", {
      path,
      detail: "sdk: flutter",
    });
  }
}

function scanCsproj(
  path: string,
  content: string | undefined,
  accumulator: StackAccumulator,
): void {
  addStackItem(accumulator, ".NET", "runtime", "detected", { path });
  if (!content) return;

  const lines = content.replace(/\r\n/g, "\n").split("\n");
  for (const rawLine of lines) {
    const match = /PackageReference\s+Include=["']([^"']+)["']/i.exec(rawLine);
    if (!match?.[1]) continue;

    const name = match[1];
    const lower = name.toLowerCase();
    const mapped =
      DOTNET_PACKAGE_MAP[lower] ??
      Object.entries(DOTNET_PACKAGE_MAP).find(([prefix]) => lower.startsWith(prefix))?.[1];
    if (!mapped) continue;

    addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
      path,
      detail: `package: ${name}`,
    });
  }
}

function scanSwiftPackage(
  path: string,
  content: string | undefined,
  accumulator: StackAccumulator,
): void {
  addStackItem(accumulator, "Swift Package Manager", "package-manager", "detected", {
    path,
  });
  if (!content) return;

  const lower = content.toLowerCase();
  for (const [packageName, mapped] of Object.entries(SWIFT_PACKAGE_MAP)) {
    if (!lower.includes(packageName)) continue;
    addStackItem(accumulator, mapped.name, mapped.category, "confirmed", {
      path,
      detail: `package: ${packageName}`,
    });
  }
}

function addPathIndicator(
  accumulator: StackAccumulator,
  path: string,
  mapping: StackMapping,
  detail: string,
): void {
  addStackItem(accumulator, mapping.name, mapping.category, "detected", { path, detail });
}

function scanPathIndicators(tree: SnapshotTreeEntry[], accumulator: StackAccumulator): void {
  const paths = tree.map((entry) => entry.path).sort(compareStrings);

  for (const path of paths) {
    const lower = path.toLowerCase();
    const basename = basenameOf(lower);
    const extension = extensionOf(lower);

    if (basename === "package.json") {
      addStackItem(accumulator, "Node.js", "runtime", "detected", {
        path,
        detail: "package manifest",
      });
    }

    if (/^next\.config\.(?:js|mjs|cjs|ts|mts)$/.test(basename)) {
      addPathIndicator(
        accumulator,
        path,
        { name: "Next.js", category: "framework" },
        "config file",
      );
    } else if (/^vite\.config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Vite", category: "tooling" }, "config file");
    } else if (/^webpack\.config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Webpack", category: "tooling" }, "config file");
    } else if (basename === "angular.json") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Angular", category: "framework" },
        "config file",
      );
    } else if (/^svelte\.config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Svelte", category: "framework" }, "config file");
    } else if (/^astro\.config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Astro", category: "framework" }, "config file");
    } else if (/^nuxt\.config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Nuxt", category: "framework" }, "config file");
    } else if (/^remix\.config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Remix", category: "framework" }, "config file");
    } else if (/^gatsby-config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Gatsby", category: "framework" }, "config file");
    } else if (/^tailwind\.config\./.test(basename)) {
      addPathIndicator(
        accumulator,
        path,
        { name: "Tailwind CSS", category: "styling" },
        "config file",
      );
    } else if (/^eslint\.config\./.test(basename) || basename.startsWith(".eslintrc")) {
      addPathIndicator(accumulator, path, { name: "ESLint", category: "tooling" }, "config file");
    } else if (/^prettier\.config\./.test(basename) || basename.startsWith(".prettierrc")) {
      addPathIndicator(accumulator, path, { name: "Prettier", category: "tooling" }, "config file");
    } else if (/^jest\.config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Jest", category: "testing" }, "config file");
    } else if (/^vitest\.config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Vitest", category: "testing" }, "config file");
    } else if (/^playwright\.config\./.test(basename)) {
      addPathIndicator(
        accumulator,
        path,
        { name: "Playwright", category: "testing" },
        "config file",
      );
    } else if (/^cypress\.config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Cypress", category: "testing" }, "config file");
    } else if (basename === "drizzle.config.ts" || /^drizzle\.config\./.test(basename)) {
      addPathIndicator(accumulator, path, { name: "Drizzle ORM", category: "orm" }, "config file");
    } else if (basename.endsWith(".prisma") || lower === "prisma/schema.prisma") {
      addPathIndicator(accumulator, path, { name: "Prisma", category: "orm" }, "schema file");
    } else if (basename === "pnpm-workspace.yaml") {
      addPathIndicator(
        accumulator,
        path,
        { name: "pnpm", category: "package-manager" },
        "workspace file",
      );
    } else if (basename === "go.mod") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Go modules", category: "package-manager" },
        "module file",
      );
    } else if (basename === "go.work") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Go workspaces", category: "package-manager" },
        "workspace file",
      );
    } else if (
      /^build\.gradle(?:\.kts)?$/.test(basename) ||
      /^settings\.gradle(?:\.kts)?$/.test(basename)
    ) {
      addPathIndicator(
        accumulator,
        path,
        { name: "Gradle", category: "package-manager" },
        "build file",
      );
    } else if (extension === ".csproj") {
      addPathIndicator(accumulator, path, { name: ".NET", category: "runtime" }, "project file");
    } else if (basename === "package.swift") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Swift Package Manager", category: "package-manager" },
        "package manifest",
      );
    }

    if (basename === "dockerfile" || basename.startsWith("dockerfile.")) {
      addPathIndicator(
        accumulator,
        path,
        { name: "Docker", category: "infrastructure" },
        "container file",
      );
    } else if (/^(?:docker-)?compose(?:\.ya?ml)?$/.test(basename)) {
      addPathIndicator(
        accumulator,
        path,
        { name: "Docker Compose", category: "infrastructure" },
        "container file",
      );
    } else if (lower.startsWith(".github/workflows/")) {
      addPathIndicator(
        accumulator,
        path,
        { name: "GitHub Actions", category: "infrastructure" },
        "workflow file",
      );
    } else if (extension === ".tf") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Terraform", category: "infrastructure" },
        "configuration file",
      );
    } else if (basename === "vercel.json") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Vercel", category: "infrastructure" },
        "config file",
      );
    } else if (basename === "netlify.toml") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Netlify", category: "infrastructure" },
        "config file",
      );
    } else if (basename === "fly.toml") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Fly.io", category: "infrastructure" },
        "config file",
      );
    } else if (basename === "render.yaml") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Render", category: "infrastructure" },
        "config file",
      );
    } else if (basename === "railway.json") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Railway", category: "infrastructure" },
        "config file",
      );
    } else if (basename === "serverless.yml" || basename === "serverless.yaml") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Serverless Framework", category: "infrastructure" },
        "config file",
      );
    } else if (basename === "turbo.json") {
      addPathIndicator(
        accumulator,
        path,
        { name: "Turborepo", category: "tooling" },
        "config file",
      );
    } else if (basename === "nx.json") {
      addPathIndicator(accumulator, path, { name: "Nx", category: "tooling" }, "config file");
    } else if (basename === "lerna.json") {
      addPathIndicator(accumulator, path, { name: "Lerna", category: "tooling" }, "config file");
    } else if (basename === "makefile") {
      addPathIndicator(accumulator, path, { name: "Make", category: "tooling" }, "build file");
    }
  }
}

export function detectTechStack(
  tree: SnapshotTreeEntry[],
  sourceFiles: SnapshotSourceFile[],
): TechStackItem[] {
  const accumulator: StackAccumulator = new Map();
  const sortedSourceFiles = [...sourceFiles].sort((left, right) =>
    compareStrings(left.path, right.path),
  );

  scanPathIndicators(tree, accumulator);

  for (const file of sortedSourceFiles) {
    const lowerPath = file.path.toLowerCase();
    const basename = basenameOf(lowerPath);
    const extension = extensionOf(lowerPath);

    if (basename === "package.json") {
      scanPackageJson(file.path, file.content, accumulator);
    } else if (/^requirements(?:[-_.].*)?\.txt$/.test(basename)) {
      scanRequirementsFile(file.path, file.content, accumulator);
    } else if (basename === "pyproject.toml") {
      scanPyprojectToml(file.path, file.content, accumulator);
    } else if (basename === "pipfile") {
      scanPipfile(file.path, file.content, accumulator);
    } else if (basename === "setup.py" || basename === "setup.cfg") {
      scanSetupFile(file.path, file.content, accumulator);
    } else if (basename === "cargo.toml") {
      scanCargoToml(file.path, file.content, accumulator);
    } else if (basename === "go.mod") {
      scanGoMod(file.path, file.content, accumulator);
    } else if (basename === "gemfile") {
      scanGemfile(file.path, file.content, accumulator);
    } else if (basename === "composer.json") {
      scanComposerJson(file.path, file.content, accumulator);
    } else if (basename === "pom.xml") {
      scanMavenPom(file.path, file.content, accumulator);
    } else if (/^(?:build|settings)\.gradle(?:\.kts)?$/.test(basename)) {
      scanGradle(file.path, file.content, accumulator);
    } else if (basename === "pubspec.yaml") {
      scanPubspec(file.path, file.content, accumulator);
    } else if (extension === ".csproj") {
      scanCsproj(file.path, file.content, accumulator);
    } else if (basename === "package.swift") {
      scanSwiftPackage(file.path, file.content, accumulator);
    }
  }

  return Array.from(accumulator.values())
    .map((item) => ({
      name: item.name,
      category: item.category,
      confidence: item.confidence,
      evidence: Array.from(item.evidence.values()).sort((left, right) => {
        const pathOrder = compareStrings(left.path, right.path);
        if (pathOrder !== 0) return pathOrder;
        return compareStrings(left.detail ?? "", right.detail ?? "");
      }),
    }))
    .sort((left, right) => {
      const categoryOrder =
        CATEGORY_ORDER.indexOf(left.category) - CATEGORY_ORDER.indexOf(right.category);
      if (categoryOrder !== 0) return categoryOrder;
      return compareStrings(left.name, right.name);
    });
}
