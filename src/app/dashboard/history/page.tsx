import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Inbox, SearchX, ShieldCheck, TriangleAlert } from "lucide-react";

import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { HistoryEmptyState } from "@/components/dashboard/history-empty-state";
import { HistoryList } from "@/components/dashboard/history-list";
import { HistoryPagination } from "@/components/dashboard/history-pagination";
import { HistoryToolbar } from "@/components/dashboard/history-toolbar";
import { Button } from "@/components/ui/button";
import { parseAnalysisHistoryParams } from "@/lib/analysis-history";
import { getExistingSessionId } from "@/server/http/session";
import { getAnalysisHistoryPage } from "@/server/services/history";

export const instant = false;

export const metadata: Metadata = {
  title: "Analysis history",
};

type AnalysisHistoryPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AnalysisHistoryPage({ searchParams }: AnalysisHistoryPageProps) {
  const rawSearchParams = await searchParams;
  const parsed = parseAnalysisHistoryParams(rawSearchParams);

  if (!parsed.ok) {
    return (
      <div className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        <header>
          <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Dashboard
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.035em] sm:text-4xl">
            Analysis history
          </h1>
        </header>

        <DashboardNav active="history" />

        <div
          role="alert"
          className="mt-6 rounded-2xl border border-rose-500/25 bg-rose-500/5 p-5 sm:p-6 dark:border-rose-300/20 dark:bg-rose-300/5"
        >
          <span className="flex size-10 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:border-rose-300/20 dark:text-rose-300">
            <TriangleAlert aria-hidden="true" className="size-5" />
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em]">
            These history filters are invalid
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            {parsed.message} No reports were queried. Reset the filters to view your stored history.
          </p>
          <Button asChild className="mt-4">
            <Link href="/dashboard/history">Reset filters</Link>
          </Button>
        </div>
      </div>
    );
  }

  const sessionId = await getExistingSessionId();
  const data = await getAnalysisHistoryPage(sessionId, parsed.query);

  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="relative overflow-hidden rounded-2xl border border-border/70 bg-linear-to-br from-cyan-500/5 via-card/85 to-violet-500/10 p-5 shadow-sm sm:p-7 lg:p-8 dark:from-cyan-400/10 dark:via-card/70 dark:to-violet-500/10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-cyan-500/10 blur-3xl dark:bg-cyan-400/10"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
              Dashboard
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.035em] sm:text-4xl">
              Analysis history
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              Search, filter, sort, and revisit every repository report stored for this browser
              session. Each submission remains a separate history entry.
            </p>
          </div>
          <Button asChild className="w-fit shrink-0">
            <Link href="/#analyze">
              Analyze a repository
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Button>
        </div>
      </header>

      <DashboardNav active="history" />

      <HistoryToolbar query={parsed.query} />

      <section aria-labelledby="history-results-heading" className="mt-6">
        <div className="mb-4">
          <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Stored reports
          </p>
          <h2
            id="history-results-heading"
            className="mt-1.5 text-xl font-semibold tracking-[-0.03em] sm:text-2xl"
          >
            Reports
          </h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted-foreground">
            Reports show stored ingestion status, analysis state, timestamps, and safe error
            messages. Open any report to view its full saved details.
          </p>
        </div>

        {data.reports.length > 0 ? (
          <>
            <HistoryList reports={data.reports} />
            <HistoryPagination query={parsed.query} pagination={data.pagination} />
          </>
        ) : data.hasAnyReports ? (
          <HistoryEmptyState
            icon={SearchX}
            title="No reports match these filters"
            description="Your session has stored reports, but none match the current search, status, or sort selection. Clear the filters to see the full history."
            action={{ label: "Clear filters", href: "/dashboard/history" }}
            secondaryAction={{ label: "Analyze a repository", href: "/#analyze" }}
          />
        ) : (
          <HistoryEmptyState
            icon={Inbox}
            title="No analyses yet"
            description={
              sessionId
                ? "No reports have been stored for this browser session yet. Submit a public GitHub repository to create your first history entry."
                : "This browser does not have a RepoLens session yet. Submit a public GitHub repository to start building your private analysis history."
            }
            action={{ label: "Analyze a repository", href: "/#analyze" }}
          />
        )}
      </section>

      <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs leading-5 text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
        Reports are visible only in the browser session that submitted the repository.
      </p>
    </div>
  );
}
