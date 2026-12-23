import Link from "next/link";
import { ArrowUpRight, CheckCircle2, CircleDashed, Clock3, TriangleAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ANALYSIS_HISTORY_ANALYSIS_STATUS_LABELS,
  ANALYSIS_HISTORY_INGESTION_STATUS_LABELS,
} from "@/lib/analysis-history";
import { ANALYSIS_STAGE_LABELS } from "@/lib/analysis-status";
import { formatCount, formatDateTime } from "@/lib/report-format";
import { cn } from "@/lib/utils";
import type { AnalysisStatus } from "@/types/analysis";
import type { AnalysisHistoryItemDto } from "@/types/history";

function ingestionStatusClassName(status: AnalysisStatus): string {
  switch (status) {
    case "completed":
      return "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
    case "failed":
      return "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300";
    case "processing":
    case "queued":
    default:
      return "border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300";
  }
}

function ingestionStatusIcon(status: AnalysisStatus) {
  if (status === "completed") return CheckCircle2;
  if (status === "failed") return TriangleAlert;
  return Clock3;
}

function analysisStatusClassName(status: AnalysisHistoryItemDto["analysis"]["status"]): string {
  switch (status) {
    case "completed":
      return "border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300";
    case "failed":
      return "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300";
    case "unknown":
      return "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300";
    case "not_run":
    default:
      return "border-border/80 bg-muted/50 text-muted-foreground";
  }
}

function analysisSummary(report: AnalysisHistoryItemDto): {
  score: string;
  findings: string;
  note: string;
} {
  const { analysis } = report;

  if (analysis.status === "completed") {
    const score =
      analysis.scoreValue === null
        ? "Not scored"
        : `${analysis.scoreValue.toLocaleString("en-US")} / ${analysis.scoreMax?.toLocaleString("en-US") ?? "—"}`;
    const findings =
      analysis.findingCount === null
        ? "Not reported"
        : formatCount(analysis.findingCount, "finding", "findings");
    return { score, findings, note: ANALYSIS_HISTORY_ANALYSIS_STATUS_LABELS.completed };
  }

  if (analysis.status === "failed") {
    return {
      score: "Not available",
      findings: "Not available",
      note: "No score or findings were stored because the deterministic analysis failed.",
    };
  }

  if (analysis.status === "not_run") {
    return {
      score: "Not available",
      findings: "Not available",
      note: "Deterministic analysis has not been run for this report yet.",
    };
  }

  return {
    score: "Not available",
    findings: "Not available",
    note: "The stored analysis result could not be interpreted. Open the report for details.",
  };
}

function AnalysisStatusIcon({ status }: { status: AnalysisHistoryItemDto["analysis"]["status"] }) {
  if (status === "completed") return <CheckCircle2 aria-hidden="true" className="size-3" />;
  if (status === "failed") return <TriangleAlert aria-hidden="true" className="size-3" />;
  return <CircleDashed aria-hidden="true" className="size-3" />;
}

export function HistoryList({ reports }: { reports: AnalysisHistoryItemDto[] }) {
  return (
    <ul aria-label="Repository analysis reports" className="space-y-3">
      {reports.map((report) => {
        const IngestionIcon = ingestionStatusIcon(report.status);
        const summary = analysisSummary(report);

        return (
          <li key={report.id}>
            <article className="rounded-2xl border border-border/70 bg-card/70 p-4 shadow-sm transition-colors hover:border-border sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="min-w-0 text-base font-semibold tracking-[-0.02em] break-words sm:text-lg">
                      {report.fullName}
                    </h3>
                    <Badge
                      variant="outline"
                      className={cn("h-6 px-2.5", ingestionStatusClassName(report.status))}
                    >
                      <IngestionIcon aria-hidden="true" className="size-3" />
                      {ANALYSIS_HISTORY_INGESTION_STATUS_LABELS[report.status]}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn("h-6 px-2.5", analysisStatusClassName(report.analysis.status))}
                    >
                      <AnalysisStatusIcon status={report.analysis.status} />
                      {ANALYSIS_HISTORY_ANALYSIS_STATUS_LABELS[report.analysis.status]}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <p>
                      <span className="font-medium text-foreground/80">Stage:</span>{" "}
                      {ANALYSIS_STAGE_LABELS[report.stage]}
                    </p>
                    {report.status === "completed" ? (
                      <>
                        <p>
                          <span className="font-medium text-foreground/80">Score:</span>{" "}
                          {summary.score}
                        </p>
                        <p>
                          <span className="font-medium text-foreground/80">Findings:</span>{" "}
                          {summary.findings}
                        </p>
                      </>
                    ) : null}
                  </div>

                  {report.analysis.status !== "completed" ? (
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">{summary.note}</p>
                  ) : null}

                  <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <div className="inline-flex items-center gap-1.5">
                      <dt>Created</dt>
                      <dd>
                        <time dateTime={report.createdAt}>{formatDateTime(report.createdAt)}</time>
                      </dd>
                    </div>
                    <div className="inline-flex items-center gap-1.5">
                      <dt>Updated</dt>
                      <dd>
                        <time dateTime={report.updatedAt}>{formatDateTime(report.updatedAt)}</time>
                      </dd>
                    </div>
                    {report.completedAt ? (
                      <div className="inline-flex items-center gap-1.5">
                        <dt>Completed</dt>
                        <dd>
                          <time dateTime={report.completedAt}>
                            {formatDateTime(report.completedAt)}
                          </time>
                        </dd>
                      </div>
                    ) : null}
                  </dl>

                  {report.error ? (
                    <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/20 bg-rose-500/5 p-2.5 text-xs leading-5 text-rose-700 dark:border-rose-300/20 dark:text-rose-300">
                      <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                      <p>
                        <span className="font-medium">Ingestion error:</span> {report.error.message}
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="flex shrink-0 lg:pl-2">
                  <Button asChild variant="outline" size="sm" className="h-9">
                    <Link
                      href={`/report/${report.id}`}
                      aria-label={`View report for ${report.fullName}`}
                    >
                      View report
                      <ArrowUpRight aria-hidden="true" className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
