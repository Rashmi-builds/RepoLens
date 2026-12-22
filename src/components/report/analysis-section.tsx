import {
  Code2,
  Folder,
  Gauge,
  Info,
  Layers,
  ListChecks,
  Play,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";

import { runDeterministicAnalysisAction } from "@/app/report/[id]/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatBytes, formatCount, formatNumber } from "@/lib/report-format";
import { cn } from "@/lib/utils";
import type {
  AnalysisFinding,
  AnalysisSeverity,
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

const SEVERITY_CLASSES: Record<AnalysisSeverity, string> = {
  high: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  medium: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  low: "border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
  info: "border-border/70 bg-muted/50 text-muted-foreground",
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

function ScoreCard({ analysis }: { analysis: CompletedDeterministicAnalysis }) {
  const { score } = analysis;

  return (
    <Card className="border-cyan-500/20 bg-cyan-500/5 dark:border-cyan-300/15 dark:bg-cyan-300/5">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gauge aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
            <CardTitle>{score.label}</CardTitle>
          </div>
          <Badge variant="outline" className="h-6 px-2.5">
            Analyzer v{analysis.analyzerVersion}
          </Badge>
        </div>
        <CardDescription>
          Computed only from findings matched below against retained snapshot files. It is not a
          security audit or an AI assessment.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-baseline gap-2">
          {score.value === null ? (
            <p className="text-2xl font-semibold tracking-tight">Not scored</p>
          ) : (
            <>
              <p className="text-4xl font-semibold tracking-[-0.04em]">
                {formatNumber(score.value)}
              </p>
              <p className="text-sm text-muted-foreground">/ {score.max}</p>
            </>
          )}
        </div>

        {score.value === null && score.notScoredReason ? (
          <p className="text-sm leading-6 text-muted-foreground">{score.notScoredReason}</p>
        ) : null}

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

        <div className="rounded-lg border border-border/70 bg-background/50 p-3">
          <p className="text-xs font-medium text-foreground/85">Coverage and limits</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {formatCount(analysis.coverage.analyzedCodeFiles, "code file", "code files")} and{" "}
            {formatCount(
              analysis.coverage.analyzedSourceFiles,
              "retained source file",
              "retained source files",
            )}{" "}
            scanned across{" "}
            {formatCount(analysis.coverage.treeEntries, "tree entry", "tree entries")}.
          </p>
          {analysis.coverage.limitations.length > 0 ? (
            <ul className="mt-2 space-y-1 text-xs leading-5 text-muted-foreground">
              {analysis.coverage.limitations.map((limitation) => (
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

function FindingRow({ finding }: { finding: AnalysisFinding }) {
  return (
    <li className="rounded-xl border border-border/70 bg-background/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-tight">{finding.title}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{finding.description}</p>
        </div>
        <Badge
          variant="outline"
          className={cn("h-5 shrink-0 px-2 text-[10px]", SEVERITY_CLASSES[finding.severity])}
        >
          {finding.severity}
        </Badge>
      </div>
      <div className="mt-3 rounded-lg border border-border/60 bg-muted/25 px-3 py-2 text-xs">
        <p className="font-mono break-all text-foreground/80">
          {finding.evidence.path}
          {finding.evidence.line ? `:${finding.evidence.line}` : ""}
        </p>
        {finding.evidence.excerpt ? (
          <p className="mt-1 font-mono text-[11px] leading-5 break-all text-muted-foreground">
            {finding.evidence.excerpt}
          </p>
        ) : null}
        <p className="mt-1.5 text-[10px] tracking-[0.08em] text-muted-foreground/80 uppercase">
          {finding.ruleId} · {finding.category}
        </p>
      </div>
    </li>
  );
}

function CompletedAnalysis({ analysis }: { analysis: CompletedDeterministicAnalysis }) {
  const { coverage } = analysis;

  return (
    <div className="grid gap-4">
      <ScoreCard analysis={analysis} />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Code2 aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
              <CardTitle>Languages</CardTitle>
            </div>
            <CardDescription>
              Inferred from stored source-file paths and sizes (tree may be truncated).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {analysis.languages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No source-language file extensions were found in the stored tree.
              </p>
            ) : (
              <ul className="space-y-3">
                {analysis.languages.map((language) => (
                  <li key={language.name}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium">{language.name}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {language.percent}% · {formatCount(language.fileCount, "file", "files")} ·{" "}
                        {formatBytes(language.bytes)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-cyan-500/80 dark:bg-cyan-300/80"
                        style={{ width: `${Math.max(0, Math.min(100, language.percent))}%` }}
                      />
                    </div>
                    {language.evidencePaths.length > 0 ? (
                      <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
                        {language.evidencePaths.join(", ")}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Layers aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
              <CardTitle>Detected technology stack</CardTitle>
            </div>
            <CardDescription>
              Only technologies backed by stored files or manifest entries are listed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {analysis.stack.length === 0 ? (
              <p className="text-sm text-muted-foreground">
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
            <CardTitle>Project structure</CardTitle>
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
                      <span className="truncate font-mono text-foreground/80">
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
                      <span className="font-mono text-foreground/80">{indicator.path}</span>
                      <span className="ml-2 text-muted-foreground">{indicator.detail}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ListChecks aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
            <CardTitle>Deterministic findings</CardTitle>
          </div>
          <CardDescription>
            {formatCount(analysis.findings.length, "finding", "findings")} matched by the current
            rule set. Every finding includes its stored file path and evidence.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {analysis.findings.length === 0 ? (
            <p className="rounded-lg border border-border/70 bg-muted/25 p-4 text-sm leading-6 text-muted-foreground">
              No findings matched the current deterministic rule set. This does not mean the
              repository is free of issues; only the configured rules and retained files were
              checked.
            </p>
          ) : (
            <ul className="space-y-3">
              {analysis.findings.map((finding) => (
                <FindingRow key={finding.id} finding={finding} />
              ))}
            </ul>
          )}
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
            <CardTitle>Deterministic analysis failed</CardTitle>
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
          <CardTitle>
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
