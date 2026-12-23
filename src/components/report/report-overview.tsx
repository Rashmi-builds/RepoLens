import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileCode2,
  FileText,
  Gauge,
  GitBranch,
  GitFork,
  ListChecks,
  Scale,
  Star,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import { GitHubIcon } from "@/components/shared/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatBytes, formatCount, formatDateTime, formatNumber } from "@/lib/report-format";
import { getSeverityCounts } from "@/lib/report-view";
import { cn } from "@/lib/utils";
import type { AnalysisReportDto, SnapshotDetail } from "@/types/analysis";
import type { ReportAnalysisState } from "@/types/report-analysis";

function OverviewStatCard({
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
    <div className="rounded-xl border border-border/70 bg-card/70 p-4 shadow-sm">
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

export function ReportOverview({
  report,
  snapshot,
  analysis,
}: {
  report: AnalysisReportDto;
  snapshot: SnapshotDetail | null;
  analysis: ReportAnalysisState;
}) {
  const repository = report.repository;
  const commitSha = snapshot?.commitSha ?? report.snapshot?.commitSha ?? null;
  const completedAnalysis = analysis.status === "completed" ? analysis.result : null;
  const reportDate = report.completedAt ?? report.updatedAt;
  const reportDateLabel = completedAnalysis
    ? "Analyzed"
    : report.status === "completed"
      ? "Ingested"
      : "Last updated";
  const findings = completedAnalysis?.findings ?? [];
  const severityCounts = getSeverityCounts(findings);

  const status =
    report.status === "completed"
      ? {
          label: "Repository ingested",
          className:
            "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
        }
      : report.status === "failed"
        ? {
            label: "Ingestion failed",
            className: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
          }
        : {
            label: "Ingestion in progress",
            className: "border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
          };

  const scoreValue = completedAnalysis
    ? completedAnalysis.score.value === null
      ? "Not scored"
      : `${formatNumber(completedAnalysis.score.value)} / ${completedAnalysis.score.max}`
    : "Not available";
  const scoreHint = completedAnalysis
    ? completedAnalysis.score.value === null
      ? (completedAnalysis.score.notScoredReason ?? "No score was computed for this snapshot.")
      : formatCount(
          completedAnalysis.score.deductions.length,
          "recorded deduction",
          "recorded deductions",
        )
    : analysis.status === "failed"
      ? "Deterministic analysis failed."
      : "Deterministic analysis has not been run.";

  const findingsValue = completedAnalysis
    ? formatCount(findings.length, "finding", "findings")
    : "Not available";
  const findingsHint = completedAnalysis
    ? findings.length === 0
      ? completedAnalysis.coverage.analyzedCodeFiles === 0
        ? "No retained source code files were evaluated."
        : "No rule matches in the retained files."
      : `${severityCounts.high} high · ${severityCounts.medium} medium · ${severityCounts.low} low · ${severityCounts.info} info`
    : "No deterministic findings are available yet.";

  return (
    <section id="overview" aria-labelledby="report-title" className="scroll-mt-32">
      <header className="relative overflow-hidden rounded-2xl border border-border/70 bg-linear-to-br from-cyan-500/5 via-card/85 to-violet-500/10 p-5 shadow-sm sm:p-7 lg:p-8 dark:from-cyan-400/10 dark:via-card/70 dark:to-violet-500/10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-cyan-500/10 blur-3xl dark:bg-cyan-400/10"
        />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
              Repository report
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <h1
                id="report-title"
                className="min-w-0 text-3xl font-semibold tracking-[-0.035em] break-words sm:text-4xl"
              >
                {repository.fullName}
              </h1>
              <Badge variant="outline" className={cn("h-6 px-2.5", status.className)}>
                {report.status === "completed" ? (
                  <CheckCircle2 aria-hidden="true" className="size-3" />
                ) : report.status === "failed" ? (
                  <TriangleAlert aria-hidden="true" className="size-3" />
                ) : (
                  <Clock3 aria-hidden="true" className="size-3" />
                )}
                {status.label}
              </Badge>
            </div>

            {repository.description ? (
              <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
                {repository.description}
              </p>
            ) : null}

            <dl className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
              <div className="inline-flex items-center gap-1.5">
                <dt className="sr-only">Default branch</dt>
                <GitBranch aria-hidden="true" className="size-3.5" />
                <dd>{repository.defaultBranch ?? "Default branch not reported"}</dd>
              </div>
              {commitSha ? (
                <div className="inline-flex items-center gap-1.5">
                  <dt className="sr-only">Commit</dt>
                  <dd>
                    Commit{" "}
                    <span className="font-mono text-foreground/80">{commitSha.slice(0, 7)}</span>
                  </dd>
                </div>
              ) : null}
              <div className="inline-flex items-center gap-1.5">
                <dt className="sr-only">Stars</dt>
                <Star aria-hidden="true" className="size-3.5" />
                <dd>
                  {repository.stars === null
                    ? "Stars not reported"
                    : `${formatNumber(repository.stars)} stars`}
                </dd>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <dt className="sr-only">Forks</dt>
                <GitFork aria-hidden="true" className="size-3.5" />
                <dd>
                  {repository.forks === null
                    ? "Forks not reported"
                    : `${formatNumber(repository.forks)} forks`}
                </dd>
              </div>
              {repository.primaryLanguage ? (
                <div className="inline-flex items-center gap-1.5">
                  <dt className="sr-only">Primary language</dt>
                  <FileCode2 aria-hidden="true" className="size-3.5" />
                  <dd>{repository.primaryLanguage}</dd>
                </div>
              ) : null}
              {repository.license ? (
                <div className="inline-flex items-center gap-1.5">
                  <dt className="sr-only">License</dt>
                  <Scale aria-hidden="true" className="size-3.5" />
                  <dd>{repository.license}</dd>
                </div>
              ) : null}
              {repository.isArchived ? (
                <div>
                  <dt className="sr-only">Archived status</dt>
                  <dd>
                    <Badge variant="outline" className="h-5 px-2 text-[10px]">
                      Archived
                    </Badge>
                  </dd>
                </div>
              ) : null}
              <div className="inline-flex items-center gap-1.5">
                <dt className="sr-only">{reportDateLabel}</dt>
                <CalendarDays aria-hidden="true" className="size-3.5" />
                <dd>
                  <time dateTime={reportDate}>{formatDateTime(reportDate)}</time>
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <Button asChild variant="outline">
              <a href={repository.htmlUrl} target="_blank" rel="noreferrer">
                <GitHubIcon className="size-4" />
                View on GitHub
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </Button>
            <Button asChild>
              <Link href="/#analyze">Analyze another repository</Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <OverviewStatCard
          icon={Gauge}
          label="Rule-based score"
          value={scoreValue}
          hint={scoreHint}
        />
        <OverviewStatCard
          icon={ListChecks}
          label="Deterministic findings"
          value={findingsValue}
          hint={findingsHint}
        />
        <OverviewStatCard
          icon={FileText}
          label="Files inspected"
          value={snapshot ? formatCount(snapshot.fileCount, "file", "files") : "Not available"}
          hint={
            snapshot
              ? `Stored snapshot from ${formatDateTime(snapshot.fetchedAt)}`
              : "No repository snapshot is stored for this report."
          }
        />
        <OverviewStatCard
          icon={FileCode2}
          label="Source files retained"
          value={
            snapshot
              ? formatCount(snapshot.sourceFileCount, "source file", "source files")
              : "Not available"
          }
          hint={snapshot ? `${formatBytes(snapshot.retainedBytes)} of retained source.` : "—"}
        />
      </div>
    </section>
  );
}
