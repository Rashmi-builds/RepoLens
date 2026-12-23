import Link from "next/link";
import {
  BrainCircuit,
  CheckCircle2,
  Clock3,
  FileCode2,
  FolderTree,
  Gauge,
  LayoutDashboard,
  ListChecks,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";

import { AiInsightsSection } from "@/components/report/ai-insights-section";
import { AnalysisSection } from "@/components/report/analysis-section";
import { FindingsExplorer } from "@/components/report/findings-explorer";
import { ReportNav, type ReportNavItem } from "@/components/report/report-nav";
import { ReportOverview } from "@/components/report/report-overview";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ANALYSIS_STAGE_LABELS, isActiveAnalysisStatus } from "@/lib/analysis-status";
import { formatBytes, formatCount, formatDateTime } from "@/lib/report-format";
import { cn } from "@/lib/utils";
import type { ReportPageData, SnapshotDetail, SnapshotTreeEntry } from "@/types/analysis";

const MAX_TREE_ENTRIES = 200;
const MAX_SOURCE_FILES = 200;

function SectionHeading({
  id,
  eyebrow,
  title,
  description,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-4">
      <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
        {eyebrow}
      </p>
      <h2
        id={id}
        className="mt-1.5 font-heading text-xl font-semibold tracking-[-0.03em] sm:text-2xl"
      >
        {title}
      </h2>
      <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>
    </div>
  );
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

function SnapshotSection({ snapshot }: { snapshot: SnapshotDetail | null }) {
  const tree = snapshot?.tree ?? [];
  const sourceFiles = snapshot?.sourceFiles ?? [];
  const visibleTree = tree.slice(0, MAX_TREE_ENTRIES);
  const visibleSourceFiles = sourceFiles.slice(0, MAX_SOURCE_FILES);

  return (
    <section id="snapshot" aria-labelledby="snapshot-heading" className="mt-10 scroll-mt-32">
      <SectionHeading
        id="snapshot-heading"
        eyebrow="Ingestion record"
        title="Snapshot & stored files"
        description="This report is tied to a stored repository snapshot. Paths and sizes are shown for transparency; source file contents never leave the server."
      />

      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={3}>
              Repository snapshot
            </CardTitle>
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
                  <dd className="mt-1 text-sm font-medium">
                    {formatBytes(snapshot.retainedBytes)}
                  </dd>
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

        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle role="heading" aria-level={3}>
                File tree
              </CardTitle>
              <CardDescription>
                {formatCount(tree.length, "file tree entry", "file tree entries")} stored.
                {tree.length > MAX_TREE_ENTRIES
                  ? ` Showing the first ${MAX_TREE_ENTRIES.toLocaleString("en-US")}.`
                  : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {tree.length === 0 ? (
                <p className="rounded-lg border border-border/70 bg-muted/25 p-4 text-sm leading-6 text-muted-foreground">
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
              <CardTitle role="heading" aria-level={3}>
                Stored source files
              </CardTitle>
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
                <p className="rounded-lg border border-border/70 bg-muted/25 p-4 text-sm leading-6 text-muted-foreground">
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
      </div>
    </section>
  );
}

export function ReportDashboard({ data }: { data: ReportPageData }) {
  const { report, snapshot, analysis, aiInsights } = data;
  const isActive = isActiveAnalysisStatus(report.status);
  const isCompleted = report.status === "completed";
  const isFailed = report.status === "failed";
  const hasCompletedAnalysis = isCompleted && analysis.status === "completed";
  const showAiInsights = hasCompletedAnalysis && aiInsights.status !== "not_available";

  const navItems: ReportNavItem[] = [
    { href: "#overview", label: "Overview", icon: LayoutDashboard },
  ];
  if (isCompleted) {
    navItems.push({ href: "#analysis", label: "Analysis", icon: Gauge });
  }
  if (hasCompletedAnalysis) {
    navItems.push({ href: "#findings", label: "Findings & AI", icon: ListChecks });
  }
  navItems.push({ href: "#snapshot", label: "Snapshot", icon: FolderTree });

  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <ReportOverview report={report} snapshot={snapshot} analysis={analysis} />

      <ReportNav items={navItems} />

      {isActive ? (
        <Card className="mt-6 border-cyan-500/25 bg-cyan-500/5 dark:border-cyan-300/20 dark:bg-cyan-300/5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Clock3 aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
              <CardTitle role="heading" aria-level={2}>
                Ingestion in progress
              </CardTitle>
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
        <Card className="mt-6 border-rose-500/25 bg-rose-500/5 dark:border-rose-300/20 dark:bg-rose-300/5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <TriangleAlert
                aria-hidden="true"
                className="size-4 text-rose-600 dark:text-rose-300"
              />
              <CardTitle role="heading" aria-level={2}>
                Ingestion failed
              </CardTitle>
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
        <section id="analysis" aria-labelledby="analysis-heading" className="mt-10 scroll-mt-32">
          <SectionHeading
            id="analysis-heading"
            eyebrow="Deterministic engine"
            title="Analysis & score"
            description="Stored deterministic results computed from the saved snapshot. Scores, charts, and stack signals come only from the recorded analysis output."
          />
          <AnalysisSection
            analysis={analysis}
            reportId={report.id}
            canRunAnalysis={snapshot !== null}
          />
        </section>
      ) : null}

      {hasCompletedAnalysis ? (
        <section id="findings" aria-labelledby="findings-heading" className="mt-10 scroll-mt-32">
          <SectionHeading
            id="findings-heading"
            eyebrow="Rule-based review"
            title="Findings & AI insights"
            description="Explore stored deterministic findings by severity or file. Optional AI explanations annotate matching findings and never change findings, severities, or the deterministic score."
          />
          <div
            className={cn(
              "grid gap-4",
              showAiInsights && "xl:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] xl:items-start",
            )}
          >
            {showAiInsights ? (
              <aside aria-label="AI insights" className="xl:order-2">
                <AiInsightsSection
                  state={aiInsights}
                  reportId={report.id}
                  findings={analysis.result.findings}
                />
              </aside>
            ) : null}

            <div className="min-w-0 xl:order-1">
              <FindingsExplorer findings={analysis.result.findings} aiInsights={aiInsights} />
            </div>
          </div>
        </section>
      ) : null}

      {isCompleted && !hasCompletedAnalysis ? (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
          <BrainCircuit aria-hidden="true" className="size-3.5 shrink-0" />
          <p>
            Findings and optional AI explanations appear after a completed deterministic analysis.
          </p>
        </div>
      ) : null}

      <SnapshotSection snapshot={snapshot} />

      <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs leading-5 text-muted-foreground">
        <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0" />
        This report is available only in the browser session that submitted the repository.
      </p>
    </div>
  );
}
