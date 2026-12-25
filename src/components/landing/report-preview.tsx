import {
  Activity,
  BrainCircuit,
  CircleDot,
  FolderGit2,
  GitBranch,
  History,
  Info,
  LayoutDashboard,
  LockKeyhole,
  Network,
  Sparkles,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import { GitHubIcon } from "@/components/shared/logo";
import { SectionHeading } from "@/components/shared/section-heading";
import { cn } from "@/lib/utils";

const reportNav: { label: string; icon: LucideIcon; active?: boolean }[] = [
  { label: "Overview", icon: LayoutDashboard, active: true },
  { label: "Structure", icon: FolderGit2 },
  { label: "Quality", icon: Activity },
  { label: "AI insights", icon: BrainCircuit },
  { label: "History", icon: History },
];

const languages = [
  { name: "TypeScript", share: 78, fillClassName: "fill-cyan-400", dotClassName: "bg-cyan-400" },
  { name: "CSS", share: 14, fillClassName: "fill-sky-400", dotClassName: "bg-sky-400" },
  { name: "JavaScript", share: 8, fillClassName: "fill-violet-400", dotClassName: "bg-violet-400" },
];

const languageSegments = languages.reduce<Array<(typeof languages)[number] & { offset: number }>>(
  (segments, language) => {
    const offset = segments.reduce((total, segment) => total + segment.share, 0);
    segments.push({ ...language, offset });
    return segments;
  },
  [],
);

const stack = ["Next.js 16", "React 19", "Tailwind CSS v4", "Zod 4", "pnpm"];

const metrics: {
  label: string;
  value: string;
  suffix: string;
  note: string;
  noteClassName: string;
  icon: LucideIcon;
  iconClassName: string;
}[] = [
  {
    label: "Maintainability",
    value: "88",
    suffix: "/100",
    note: "Clean module boundaries",
    noteClassName: "text-emerald-600 dark:text-emerald-400",
    icon: Activity,
    iconClassName: "text-cyan-500 dark:text-cyan-300",
  },
  {
    label: "Complexity",
    value: "79",
    suffix: "/100",
    note: "3 hotspots to review",
    noteClassName: "text-amber-600 dark:text-amber-400",
    icon: Network,
    iconClassName: "text-sky-500 dark:text-sky-300",
  },
  {
    label: "Potential issues",
    value: "4",
    suffix: "found",
    note: "2 medium · 2 low",
    noteClassName: "text-muted-foreground",
    icon: TriangleAlert,
    iconClassName: "text-violet-500 dark:text-violet-300",
  },
];

type Severity = "medium" | "low";

const findings: { severity: Severity; title: string; file: string; detail: string }[] = [
  {
    severity: "medium",
    title: "Oversized client component",
    file: "src/components/checkout/checkout-form.tsx",
    detail: "640 lines · 14 state hooks",
  },
  {
    severity: "medium",
    title: "Duplicated data fetching",
    file: "src/app/(shop)/products/page.tsx",
    detail: "3 similar request patterns",
  },
  {
    severity: "low",
    title: "Unused dependency",
    file: "package.json",
    detail: "date-fns is not imported",
  },
  {
    severity: "low",
    title: "Missing image descriptions",
    file: "src/components/product/product-card.tsx",
    detail: "2 images need alt text",
  },
];

const severityStyles: Record<Severity, string> = {
  medium: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  low: "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
};

function ScoreRing() {
  return (
    <div className="relative flex size-[4.5rem] shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label="Health score: 86 out of 100"
        className="size-full -rotate-90"
      >
        <defs>
          <linearGradient id="health-score-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="55%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          className="text-muted"
        />
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke="url(#health-score-gradient)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray="86 100"
          pathLength={100}
        />
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center"
      >
        <span className="text-xl leading-none font-semibold tracking-tight">86</span>
        <span className="mt-0.5 text-[9px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
          Score
        </span>
      </span>
    </div>
  );
}

export function ReportPreview() {
  return (
    <section
      id="preview"
      aria-labelledby="preview-title"
      className="relative scroll-mt-24 py-20 sm:py-24 lg:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/3 -z-10 mx-auto h-[32rem] max-w-5xl rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,211,238,0.1),transparent_65%)] blur-2xl dark:bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.14),transparent_65%)]"
      />

      <div className="mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          id="preview-title"
          eyebrow="Report preview"
          title={
            <>
              A report you&apos;ll{" "}
              <span className="bg-linear-to-r from-cyan-600 to-violet-600 bg-clip-text text-transparent dark:from-cyan-300 dark:to-violet-300">
                actually want to read.
              </span>
            </>
          }
          description="Scores, stack, structure, findings, and AI explanations in one focused view. The preview below uses realistic sample data."
        />

        <div className="relative mx-auto mt-12 max-w-6xl sm:mt-14">
          <div
            aria-hidden="true"
            className="absolute -inset-4 -z-10 rounded-[2rem] bg-linear-to-b from-cyan-500/10 via-transparent to-violet-500/10 blur-2xl"
          />

          <div className="overflow-hidden rounded-2xl border border-border/80 bg-card/85 shadow-[0_40px_120px_-50px_rgba(8,47,73,0.45)] ring-1 ring-foreground/5 backdrop-blur-xl dark:bg-card/75 dark:shadow-[0_40px_120px_-45px_rgba(34,211,238,0.28)]">
            {/* Window chrome */}
            <div className="flex h-11 items-center gap-3 border-b border-border/70 bg-background/60 px-4">
              <div aria-hidden="true" className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-rose-400/70" />
                <span className="size-2.5 rounded-full bg-amber-400/70" />
                <span className="size-2.5 rounded-full bg-emerald-400/70" />
              </div>
              <div className="hidden min-w-0 flex-1 items-center justify-center sm:flex">
                <div className="flex max-w-full items-center gap-1.5 rounded-md border border-border/60 bg-background/60 px-2.5 py-1 font-mono text-[10px] text-muted-foreground">
                  <LockKeyhole aria-hidden="true" className="size-3 shrink-0" />
                  <span className="truncate">repolens.app/report/acme/storefront</span>
                </div>
              </div>
              <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 sm:ml-0 dark:text-amber-300">
                <CircleDot aria-hidden="true" className="size-2.5" />
                Demo preview
              </span>
            </div>

            <div className="grid lg:grid-cols-[220px_minmax(0,1fr)]">
              {/* Sidebar */}
              <aside
                aria-label="Sample report sidebar"
                className="hidden flex-col border-r border-border/70 bg-background/35 p-4 lg:flex"
              >
                <div className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-background/50 p-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground">
                    <FolderGit2 aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">
                      acme/storefront
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                      <GitBranch aria-hidden="true" className="size-2.5" />
                      main · 8f3c2a1
                    </p>
                  </div>
                </div>

                <p className="mt-5 px-2 text-[10px] font-medium tracking-[0.16em] text-muted-foreground/70 uppercase">
                  Report
                </p>
                <ul className="mt-2 space-y-0.5">
                  {reportNav.map((item) => {
                    const Icon = item.icon;

                    return (
                      <li
                        key={item.label}
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium",
                          item.active
                            ? "bg-muted text-foreground shadow-sm ring-1 ring-border/60"
                            : "text-muted-foreground",
                        )}
                      >
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "size-3.5",
                            item.active && "text-cyan-600 dark:text-cyan-300",
                          )}
                        />
                        {item.label}
                        {item.active ? (
                          <span
                            aria-hidden="true"
                            className="ml-auto size-1.5 rounded-full bg-cyan-400"
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-auto rounded-xl border border-dashed border-border/80 bg-background/40 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground/80">
                    <Info aria-hidden="true" className="size-3.5 text-muted-foreground" />
                    Sample workspace
                  </div>
                  <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">
                    Fictional repo and metrics for this preview.
                  </p>
                </div>
              </aside>

              {/* Main report */}
              <div className="min-w-0 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-xl font-semibold tracking-[-0.025em] sm:text-2xl">
                        acme/storefront
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                        <CircleDot aria-hidden="true" className="size-2.5" />
                        Sample data
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Fictional public repository · <span className="font-mono">main</span> @{" "}
                      <span className="font-mono">8f3c2a1</span> · analyzed 2 min ago
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/50 px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground">
                    <GitHubIcon className="size-3.5" />
                    acme/storefront
                  </span>
                </div>

                {/* Metrics */}
                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/50 p-3">
                    <ScoreRing />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-muted-foreground">Health score</p>
                      <p className="mt-0.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                        Good
                      </p>
                      <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                        Maintainable overall
                      </p>
                    </div>
                  </div>

                  {metrics.map((metric) => {
                    const Icon = metric.icon;

                    return (
                      <div
                        key={metric.label}
                        className="rounded-xl border border-border/70 bg-background/50 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-medium text-muted-foreground">
                            {metric.label}
                          </p>
                          <Icon
                            aria-hidden="true"
                            className={cn("size-3.5 shrink-0", metric.iconClassName)}
                          />
                        </div>
                        <p className="mt-2 flex items-baseline gap-1">
                          <span className="text-2xl leading-none font-semibold tracking-tight">
                            {metric.value}
                          </span>
                          <span className="text-[11px] text-muted-foreground">{metric.suffix}</span>
                        </p>
                        <p className={cn("mt-1.5 text-[11px] leading-4", metric.noteClassName)}>
                          {metric.note}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Report details */}
                <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
                  <div className="flex min-w-0 flex-col gap-3">
                    <div className="rounded-xl border border-border/70 bg-background/50 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-[13px] font-semibold">Languages &amp; stack</h4>
                        <span className="text-[10px] text-muted-foreground">214 files scanned</span>
                      </div>

                      <div
                        aria-hidden="true"
                        className="mt-3 h-2 overflow-hidden rounded-full bg-muted ring-1 ring-border/50"
                      >
                        <svg
                          viewBox="0 0 100 10"
                          preserveAspectRatio="none"
                          className="block h-full w-full"
                        >
                          {languageSegments.map((language) => (
                            <rect
                              key={language.name}
                              x={language.offset}
                              y="0"
                              width={language.share}
                              height="10"
                              className={language.fillClassName}
                            />
                          ))}
                        </svg>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
                        {languages.map((language) => (
                          <span
                            key={language.name}
                            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"
                          >
                            <span
                              aria-hidden="true"
                              className={cn("size-1.5 rounded-full", language.dotClassName)}
                            />
                            <span className="text-foreground/85">{language.name}</span>
                            <span className="font-mono text-[10px]">{language.share}%</span>
                          </span>
                        ))}
                      </div>

                      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border/60 pt-3.5">
                        {stack.map((technology) => (
                          <span
                            key={technology}
                            className="rounded-md border border-border/60 bg-card/70 px-2 py-1 text-[10px] font-medium text-foreground/80"
                          >
                            {technology}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="relative overflow-hidden rounded-xl border border-violet-500/20 bg-linear-to-br from-cyan-500/5 via-background/40 to-violet-500/10 p-4 dark:from-cyan-400/10 dark:via-card/40 dark:to-violet-500/15">
                      <div
                        aria-hidden="true"
                        className="absolute -top-14 -right-10 size-36 rounded-full bg-violet-500/10 blur-3xl"
                      />
                      <div className="relative flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex size-7 items-center justify-center rounded-lg bg-linear-to-br from-cyan-400 to-violet-500 text-white shadow-sm">
                            <Sparkles aria-hidden="true" className="size-3.5" />
                          </span>
                          <h4 className="text-[13px] font-semibold">AI insight</h4>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/20 bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
                          <BrainCircuit aria-hidden="true" className="size-2.5" />
                          Grounded in 6 files
                        </span>
                      </div>

                      <p className="relative mt-3 text-[13px] leading-[1.45] text-foreground/85">
                        Most catalog pages are server-rendered, keeping the client bundle lean. The
                        clearest next win is the 640-line checkout form — splitting it into focused
                        sections would reduce complexity and make testing easier.
                      </p>

                      <div className="relative mt-3 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                        <span className="rounded-md border border-border/60 bg-background/50 px-1.5 py-0.5">
                          Architecture
                        </span>
                        <span className="rounded-md border border-border/60 bg-background/50 px-1.5 py-0.5">
                          Refactor suggestion
                        </span>
                        <span className="ml-auto font-mono">Confidence · High</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-col rounded-xl border border-border/70 bg-background/50 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-[13px] font-semibold">Priority findings</h4>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          Ordered by potential impact
                        </p>
                      </div>
                      <span className="inline-flex min-w-6 items-center justify-center rounded-full border border-border/70 bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        4
                      </span>
                    </div>

                    <ul className="mt-3 flex flex-1 flex-col divide-y divide-border/60">
                      {findings.map((finding) => (
                        <li key={finding.title} className="flex gap-3 py-3 first:pt-1 last:pb-0">
                          <span
                            className={cn(
                              "mt-0.5 h-fit shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.08em] uppercase",
                              severityStyles[finding.severity],
                            )}
                          >
                            {finding.severity}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs leading-5 font-medium text-foreground">
                              {finding.title}
                            </p>
                            <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                              {finding.file}
                            </p>
                            <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
                              {finding.detail}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-auto flex items-start gap-1.5 border-t border-border/60 pt-3 text-[10px] leading-4 text-muted-foreground">
                      <Info aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
                      Illustrative findings for this preview — not a real repository.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-4 text-center text-xs leading-5 text-muted-foreground">
            Demo preview with sample data from a fictional repository. Charts and insights are
            illustrative.
          </p>
        </div>
      </div>
    </section>
  );
}
