import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileCode2,
  FileText,
  GitBranch,
  GitFork,
  RefreshCw,
  Scale,
  Star,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import { AnalysisSection } from "@/components/report/analysis-section";
import { AiInsightsSection } from "@/components/report/ai-insights-section";
import { GitHubIcon } from "@/components/shared/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ANALYSIS_STAGE_LABELS, isActiveAnalysisStatus } from "@/lib/analysis-status";
import { formatBytes, formatCount, formatDateTime, formatNumber } from "@/lib/report-format";
import { cn } from "@/lib/utils";
import type { AnalysisStatus, ReportPageData, SnapshotTreeEntry } from "@/types/analysis";

const MAX_TREE_ENTRIES = 200;
const MAX_SOURCE_FILES = 200;

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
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
    </div>
  );
}

function statusPresentation(status: AnalysisStatus): {
  label: string;
  className: string;
} {
  if (status === "completed") {
    return {
      label: "Repository ingested",
      className: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }

  if (status === "failed") {
    return {
      label: "Ingestion failed",
      className: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    };
  }

  return {
    label: "Ingestion in progress",
    className: "border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
  };
}

function FileTreeRow({ entry }: { entry: SnapshotTreeEntry }) {
  return (
    <li className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs odd:bg-muted/30">
      <span
        className={cn(
          "shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.08em] uppercase",
          entry.kind === "source"
            ? "border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"
            : "border-border/70 bg-muted/50 text-muted-foreground",
        )}
      >
        {entry.kind}
      </span>
      <span className="min-w-0 flex-1 truncate font-mono text-foreground/80">{entry.path}</span>
      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
        {formatBytes(entry.size)}
      </span>
    </li>
  );
}

export function ReportDashboard({ data }: { data: ReportPageData }) {
  const { report, snapshot, analysis, aiInsights } = data;
  const repository = report.repository;
  const status = statusPresentation(report.status);
  const isActive = isActiveAnalysisStatus(report.status);
  const isCompleted = report.status === "completed";
  const isFailed = report.status === "failed";
  const commitSha = snapshot?.commitSha ?? report.snapshot?.commitSha ?? null;
  const tree = snapshot?.tree ?? [];
  const sourceFiles = snapshot?.sourceFiles ?? [];
  const visibleTree = tree.slice(0, MAX_TREE_ENTRIES);
  const visibleSourceFiles = sourceFiles.slice(0, MAX_SOURCE_FILES);
  const analyzedAt = report.completedAt ?? report.updatedAt;

  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-8 lg:px-10 lg:py-14">
      <header className="flex flex-col gap-6 border-b border-border/70 pb-8 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Repository report
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="min-w-0 truncate text-3xl font-semibold tracking-[-0.035em] sm:text-4xl">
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

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <GitBranch aria-hidden="true" className="size-3.5" />
              {repository.defaultBranch ?? "Default branch not reported"}
            </span>
            {commitSha ? (
              <span className="inline-flex items-center gap-1.5">
                Commit <span className="font-mono text-foreground/80">{commitSha.slice(0, 7)}</span>
              </span>
            ) : null}
            {repository.primaryLanguage ? (
              <span className="inline-flex items-center gap-1.5">
                <FileCode2 aria-hidden="true" className="size-3.5" />
                {repository.primaryLanguage}
              </span>
            ) : null}
            {repository.license ? (
              <span className="inline-flex items-center gap-1.5">
                <Scale aria-hidden="true" className="size-3.5" />
                {repository.license}
              </span>
            ) : null}
            {repository.isArchived ? (
              <Badge variant="outline" className="h-5 px-2 text-[10px]">
                Archived
              </Badge>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays aria-hidden="true" className="size-3.5" />
              <time dateTime={analyzedAt}>{formatDateTime(analyzedAt)}</time>
            </span>
          </div>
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
      </header>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Star} label="Stars" value={formatNumber(repository.stars)} />
        <StatCard icon={GitFork} label="Forks" value={formatNumber(repository.forks)} />
        <StatCard
          icon={FileText}
          label="Files inspected"
          value={snapshot ? formatCount(snapshot.fileCount, "file", "files") : "Not available"}
        />
        <StatCard
          icon={FileCode2}
          label="Source files retained"
          value={
            snapshot
              ? formatCount(snapshot.sourceFileCount, "source file", "source files")
              : "Not available"
          }
        />
      </div>

      <div className="mt-4 grid gap-4">
        {isActive ? (
          <Card className="border-cyan-500/25 bg-cyan-500/5 dark:border-cyan-300/20 dark:bg-cyan-300/5">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Clock3 aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
                <CardTitle>Ingestion in progress</CardTitle>
              </div>
              <CardDescription>{ANALYSIS_STAGE_LABELS[report.stage]}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Button asChild variant="outline" size="sm">
                <Link href={`/report/${report.id}`}>
                  <RefreshCw aria-hidden="true" className="size-3.5" />
                  Refresh status
                </Link>
              </Button>
              <p className="text-xs text-muted-foreground">
                This page shows the latest stored state. Refresh to check again.
              </p>
            </CardContent>
          </Card>
        ) : null}

        {isFailed ? (
          <Card className="border-rose-500/25 bg-rose-500/5 dark:border-rose-300/20 dark:bg-rose-300/5">
            <CardHeader>
              <div className="flex items-center gap-2">
                <TriangleAlert
                  aria-hidden="true"
                  className="size-4 text-rose-600 dark:text-rose-300"
                />
                <CardTitle>Ingestion failed</CardTitle>
              </div>
              <CardDescription>
                {report.error?.message ?? "The repository could not be ingested."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild size="sm">
                <Link href="/#analyze">Try another repository</Link>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {isCompleted ? (
          <>
            <AnalysisSection
              analysis={analysis}
              reportId={report.id}
              canRunAnalysis={snapshot !== null}
            />
            {analysis.status === "completed" ? (
              <AiInsightsSection
                state={aiInsights}
                reportId={report.id}
                findings={analysis.result.findings}
              />
            ) : null}
          </>
        ) : null}
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Repository snapshot</CardTitle>
          <CardDescription>
            {snapshot
              ? `${formatCount(snapshot.fileCount, "file", "files")} inspected and ${formatCount(snapshot.sourceFileCount, "source file", "source files")} retained from commit ${snapshot.commitSha.slice(0, 7)}.`
              : "No repository snapshot is stored for this report."}
          </CardDescription>
        </CardHeader>
        {snapshot ? (
          <CardContent>
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <dt className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                  Commit
                </dt>
                <dd className="mt-1 font-mono text-xs break-all text-foreground/85">
                  {snapshot.commitSha}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                  Retained size
                </dt>
                <dd className="mt-1 text-sm font-medium">{formatBytes(snapshot.retainedBytes)}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                  Archive size
                </dt>
                <dd className="mt-1 text-sm font-medium">{formatBytes(snapshot.archiveBytes)}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                  Fetched
                </dt>
                <dd className="mt-1 text-sm font-medium">
                  <time dateTime={snapshot.fetchedAt}>{formatDateTime(snapshot.fetchedAt)}</time>
                </dd>
              </div>
            </dl>

            {snapshot.treeTruncated ? (
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                The stored file tree was truncated during ingestion to stay within the Stage 2
                limits.
              </p>
            ) : null}
          </CardContent>
        ) : null}
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>File tree</CardTitle>
            <CardDescription>
              {formatCount(tree.length, "file tree entry", "file tree entries")} stored.
              {tree.length > MAX_TREE_ENTRIES
                ? ` Showing the first ${MAX_TREE_ENTRIES.toLocaleString("en-US")}.`
                : ""}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {tree.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No file tree entries were stored for this report.
              </p>
            ) : (
              <ul
                aria-label="Stored file tree"
                className="max-h-[28rem] space-y-1 overflow-auto pr-1"
              >
                {visibleTree.map((entry) => (
                  <FileTreeRow key={`${entry.kind}:${entry.path}`} entry={entry} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Stored source files</CardTitle>
            <CardDescription>
              {formatCount(sourceFiles.length, "source file", "source files")} retained. Paths and
              sizes only; contents are not rendered.
              {sourceFiles.length > MAX_SOURCE_FILES
                ? ` Showing the first ${MAX_SOURCE_FILES.toLocaleString("en-US")}.`
                : ""}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sourceFiles.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No source files were retained for this repository under the current filters.
              </p>
            ) : (
              <ul
                aria-label="Stored source files"
                className="max-h-[28rem] space-y-1 overflow-auto pr-1"
              >
                {visibleSourceFiles.map((file) => (
                  <li
                    key={file.path}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs odd:bg-muted/30"
                  >
                    <FileCode2
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-muted-foreground"
                    />
                    <span className="min-w-0 flex-1 truncate font-mono text-foreground/80">
                      {file.path}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      {formatBytes(file.size)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="mt-6 text-center text-xs leading-5 text-muted-foreground">
        This report is available only in the browser session that submitted the repository.
      </p>
    </div>
  );
}
