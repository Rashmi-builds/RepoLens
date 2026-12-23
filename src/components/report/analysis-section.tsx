import {
  Code2,
  FileCode2,
  Folder,
  Gauge,
  Info,
  Layers,
  ListChecks,
  Play,
  RefreshCw,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import { runDeterministicAnalysisAction } from "@/app/report/[id]/actions";
import {
  CategoryDistributionChart,
  CoverageMeter,
  LanguageDistributionBar,
  ScoreRing,
  SeverityDistributionChart,
} from "@/components/report/report-charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatBytes, formatCount, formatNumber } from "@/lib/report-format";
import { clampPercent, getAffectedFileCount, getSeverityCounts } from "@/lib/report-view";
import type {
  CompletedDeterministicAnalysis,
  ReportAnalysisState,
  TechStackCategory,
} from "@/types/report-analysis";

const STACK_CATEGORY_LABELS: Record<TechStackCategory, string> = {
  framework: "Framework",
  library: "Library",
  runtime: "Runtime",
  styling: "Styling",
  database: "Database",
  orm: "ORM",
  testing: "Testing",
  tooling: "Tooling",
  infrastructure: "Infrastructure",
  "package-manager": "Package manager",
};

function AnalysisActionForm({
  reportId,
  label,
  retry = false,
}: {
  reportId: string;
  label: string;
  retry?: boolean;
}) {
  return (
    <form action={runDeterministicAnalysisAction}>
      <input type="hidden" name="reportId" value={reportId} />
      <Button type="submit" size="sm" variant={retry ? "outline" : "default"}>
        {retry ? (
          <RefreshCw aria-hidden="true" className="size-3.5" />
        ) : (
          <Play aria-hidden="true" className="size-3.5" />
        )}
        {label}
      </Button>
    </form>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-background/50 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
          {label}
        </p>
        <Icon aria-hidden="true" className="size-4 shrink-0 text-cyan-600 dark:text-cyan-300" />
      </div>
      <p className="mt-2 text-lg font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{hint}</p>
    </div>
  );
}

function ScoreCard({ analysis }: { analysis: CompletedDeterministicAnalysis }) {
  const { score, coverage } = analysis;

  return (
    <Card className="border-cyan-500/20 bg-cyan-500/5 dark:border-cyan-300/15 dark:bg-cyan-300/5">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gauge aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
            <CardTitle role="heading" aria-level={3}>
              {score.label}
            </CardTitle>
          </div>
          <Badge variant="outline" className="h-6 px-2.5">
            Analyzer v{analysis.analyzerVersion}
          </Badge>
        </div>
        <CardDescription>
          Computed only from findings matched by the deterministic rules against retained snapshot
          files. It is not a security audit or an AI assessment.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-wrap items-center gap-4">
          {score.value === null ? (
            <div
              role="img"
              aria-label="Rule-based snapshot score: not scored"
              className="flex size-28 shrink-0 items-center justify-center rounded-full border-[8px] border-muted"
            >
              <span
                aria-hidden="true"
                className="text-center text-xs leading-4 font-medium text-muted-foreground"
              >
                Not
                <br />
                scored
              </span>
            </div>
          ) : (
            <ScoreRing value={score.value} max={score.max} />
          )}

          <div className="max-w-xs min-w-0">
            <p className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Score basis
            </p>
            {score.value === null ? (
              <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                {score.notScoredReason ?? "No score was computed for this snapshot."}
              </p>
            ) : (
              <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                Starts at {score.max} and subtracts recorded deductions from deterministic findings,
                never dropping below 0.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {score.value !== null && score.deductions.length > 0 ? (
            <details className="rounded-lg border border-border/70 bg-background/50 px-3 py-2 text-xs">
              <summary className="cursor-pointer font-medium text-foreground/85">
                How this score was calculated ({score.deductions.length} deductions)
              </summary>
              <ul className="mt-2 space-y-1.5">
                {score.deductions.map((deduction) => (
                  <li key={deduction.findingId} className="flex items-start justify-between gap-3">
                    <span className="text-muted-foreground">{deduction.reason}</span>
                    <span className="shrink-0 font-mono text-rose-700 dark:text-rose-300">
                      -{deduction.points}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : score.value !== null ? (
            <p className="text-xs text-muted-foreground">
              No point deductions were applied under the current rule set.
            </p>
          ) : null}

          <div className="space-y-2.5 rounded-lg border border-border/70 bg-background/50 p-3">
            <div>
              <p className="text-xs font-medium text-foreground/85">Coverage and limits</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {formatCount(coverage.analyzedCodeFiles, "code file", "code files")} and{" "}
                {formatCount(
                  coverage.analyzedSourceFiles,
                  "retained source file",
                  "retained source files",
                )}{" "}
                scanned across {formatCount(coverage.treeEntries, "tree entry", "tree entries")}.
              </p>
            </div>
            <CoverageMeter
              analyzedSourceFiles={coverage.analyzedSourceFiles}
              retainedSourceFiles={coverage.retainedSourceFiles}
            />
            {coverage.limitations.length > 0 ? (
              <ul className="space-y-1 text-xs leading-5 text-muted-foreground">
                {coverage.limitations.map((limitation) => (
                  <li key={limitation} className="flex gap-2">
                    <span aria-hidden="true" className="text-cyan-600 dark:text-cyan-300">
                      •
                    </span>
                    <span>{limitation}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function StackEvidenceList({
  evidence,
}: {
  evidence: CompletedDeterministicAnalysis["stack"][number]["evidence"];
}) {
  return (
    <ul className="mt-1.5 space-y-1">
      {evidence.map((item) => (
        <li
          key={`${item.path}:${item.detail ?? ""}`}
          className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-muted-foreground"
        >
          <span className="break-all text-foreground/75">{item.path}</span>
          {item.detail ? <span className="break-all">— {item.detail}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function CompletedAnalysis({ analysis }: { analysis: CompletedDeterministicAnalysis }) {
  const { coverage } = analysis;
  const severityCounts = getSeverityCounts(analysis.findings);
  const affectedFiles = getAffectedFileCount(analysis.findings);

  return (
    <div className="grid gap-4">
      <ScoreCard analysis={analysis} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={ListChecks}
          label="Deterministic findings"
          value={formatCount(analysis.findings.length, "finding", "findings")}
          hint={
            analysis.findings.length === 0
              ? coverage.analyzedCodeFiles === 0
                ? "No retained source code files were available to evaluate."
                : "No rule matches in the retained files."
              : `${severityCounts.high} high · ${severityCounts.medium} medium · ${severityCounts.low} low · ${severityCounts.info} info`
          }
        />
        <MetricCard
          icon={FileCode2}
          label="Files with findings"
          value={formatCount(affectedFiles, "file", "files")}
          hint={affectedFiles === 0 ? "No affected file paths." : "Distinct stored evidence paths."}
        />
        <MetricCard
          icon={Code2}
          label="Languages detected"
          value={formatCount(analysis.languages.length, "language", "languages")}
          hint="Inferred from stored source paths and sizes."
        />
        <MetricCard
          icon={Layers}
          label="Stack signals"
          value={formatCount(analysis.stack.length, "technology", "technologies")}
          hint="Backed by stored files or manifest entries."
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SeverityDistributionChart findings={analysis.findings} />
        <CategoryDistributionChart findings={analysis.findings} />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Code2 aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
                <CardTitle role="heading" aria-level={3}>
                  Languages
                </CardTitle>
              </div>
              <Badge variant="outline" className="h-5 px-2 text-[10px]">
                {formatCount(analysis.languages.length, "language", "languages")}
              </Badge>
            </div>
            <CardDescription>
              Inferred from stored source-file paths and sizes (tree may be truncated).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {analysis.languages.length === 0 ? (
              <p className="text-sm leading-6 text-muted-foreground">
                No source-language file extensions were found in the stored tree.
              </p>
            ) : (
              <>
                <LanguageDistributionBar languages={analysis.languages} />
                <ul className="mt-4 space-y-3">
                  {analysis.languages.map((language, index) => {
                    const color = `var(--chart-${(index % 5) + 1})`;
                    return (
                      <li key={language.name}>
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="flex min-w-0 items-center gap-2 font-medium">
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            <span className="truncate">{language.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-xs text-muted-foreground">
                            {language.percent}% · {formatCount(language.fileCount, "file", "files")}{" "}
                            · {formatBytes(language.bytes)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${clampPercent(language.percent)}%`,
                              backgroundColor: color,
                            }}
                          />
                        </div>
                        {language.evidencePaths.length > 0 ? (
                          <p className="mt-1.5 font-mono text-[10px] leading-4 break-all text-muted-foreground">
                            {language.evidencePaths.join(", ")}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Layers aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
                <CardTitle role="heading" aria-level={3}>
                  Detected technology stack
                </CardTitle>
              </div>
              <Badge variant="outline" className="h-5 px-2 text-[10px]">
                {formatCount(analysis.stack.length, "signal", "signals")}
              </Badge>
            </div>
            <CardDescription>
              Only technologies backed by stored files or manifest entries are listed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {analysis.stack.length === 0 ? (
              <p className="text-sm leading-6 text-muted-foreground">
                No technology stack signals were found in the stored snapshot.
              </p>
            ) : (
              <ul className="space-y-3">
                {analysis.stack.map((item) => (
                  <li
                    key={`${item.category}:${item.name}`}
                    className="rounded-lg border border-border/60 p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{item.name}</span>
                      <Badge variant="outline" className="h-5 px-2 text-[10px]">
                        {STACK_CATEGORY_LABELS[item.category]}
                      </Badge>
                      <span className="text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
                        {item.confidence}
                      </span>
                    </div>
                    <StackEvidenceList evidence={item.evidence} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Folder aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
            <CardTitle role="heading" aria-level={3}>
              Project structure
            </CardTitle>
          </div>
          <CardDescription>
            Counts and indicators derived from the stored file tree.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-lg border border-border/70 bg-background/40 p-3">
              <dt className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                Root files
              </dt>
              <dd className="mt-1 text-lg font-semibold">
                {formatNumber(analysis.structure.rootFileCount)}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/40 p-3">
              <dt className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                Max depth
              </dt>
              <dd className="mt-1 text-lg font-semibold">
                {formatNumber(analysis.structure.maxDepth)}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/40 p-3">
              <dt className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                Test files
              </dt>
              <dd className="mt-1 text-lg font-semibold">
                {formatNumber(analysis.structure.testFileCount)}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/40 p-3">
              <dt className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                Documentation
              </dt>
              <dd className="mt-1 text-lg font-semibold">
                {formatNumber(analysis.structure.documentationFileCount)}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/40 p-3">
              <dt className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                CI / containers
              </dt>
              <dd className="mt-1 text-sm font-semibold">
                {analysis.structure.hasCiConfig ? "CI present" : "No CI"} ·{" "}
                {analysis.structure.hasContainerConfig ? "Containers present" : "No containers"}
              </dd>
            </div>
          </dl>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-foreground/85">Top-level directories</p>
              {analysis.structure.topLevelDirectories.length === 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  No subdirectories in the stored tree.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {analysis.structure.topLevelDirectories.map((directory) => (
                    <li
                      key={directory.path}
                      className="flex items-center justify-between gap-3 rounded-md bg-muted/25 px-2.5 py-1.5 text-xs"
                    >
                      <span className="min-w-0 truncate font-mono text-foreground/80">
                        {directory.path}/
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        {formatCount(directory.fileCount, "file", "files")} ·{" "}
                        {formatBytes(directory.bytes)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="text-xs font-medium text-foreground/85">Monorepo indicators</p>
              {analysis.structure.monorepoIndicators.length === 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  No explicit monorepo configuration files were found.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {analysis.structure.monorepoIndicators.map((indicator) => (
                    <li
                      key={indicator.path}
                      className="rounded-md bg-muted/25 px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-mono break-all text-foreground/80">
                        {indicator.path}
                      </span>
                      <span className="ml-2 text-muted-foreground">{indicator.detail}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {coverage.analyzedCodeFiles === 0 ? (
        <p className="text-center text-xs leading-5 text-muted-foreground">
          No retained source code files were available, so no quality findings or score were
          computed.
        </p>
      ) : null}
    </div>
  );
}

export function AnalysisSection({
  analysis,
  reportId,
  canRunAnalysis,
}: {
  analysis: ReportAnalysisState;
  reportId: string;
  canRunAnalysis: boolean;
}) {
  if (analysis.status === "completed") {
    return <CompletedAnalysis analysis={analysis.result} />;
  }

  if (analysis.status === "failed") {
    return (
      <Card className="border-rose-500/25 bg-rose-500/5 dark:border-rose-300/20 dark:bg-rose-300/5">
        <CardHeader>
          <div className="flex items-center gap-2">
            <TriangleAlert aria-hidden="true" className="size-4 text-rose-600 dark:text-rose-300" />
            <CardTitle role="heading" aria-level={3}>
              Deterministic analysis failed
            </CardTitle>
          </div>
          <CardDescription>{analysis.message}</CardDescription>
        </CardHeader>
        {canRunAnalysis ? (
          <CardContent>
            <AnalysisActionForm reportId={reportId} label="Run deterministic analysis" retry />
          </CardContent>
        ) : null}
      </Card>
    );
  }

  return (
    <Card className="border-amber-500/25 bg-amber-500/5 dark:border-amber-300/20 dark:bg-amber-300/5">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Info aria-hidden="true" className="size-4 text-amber-600 dark:text-amber-300" />
          <CardTitle role="heading" aria-level={3}>
            {canRunAnalysis
              ? "Deterministic analysis has not been run"
              : "Analysis not available yet"}
          </CardTitle>
        </div>
        <CardDescription>
          {canRunAnalysis
            ? "Repository ingestion is complete and a stored snapshot is available. Run the deterministic analysis to inspect its actual stack, structure, and rule-based findings."
            : "Repository ingestion is complete, but deterministic analysis is not available for this report. No scores, findings, or AI insights are shown."}
        </CardDescription>
      </CardHeader>
      {canRunAnalysis ? (
        <CardContent className="flex flex-wrap items-center gap-3">
          <AnalysisActionForm reportId={reportId} label="Run deterministic analysis" />
          <p className="text-xs text-muted-foreground">
            This action reads only the stored snapshot and does not call GitHub.
          </p>
        </CardContent>
      ) : null}
    </Card>
  );
}
