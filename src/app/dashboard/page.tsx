import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Inbox, ShieldCheck } from "lucide-react";

import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { DashboardSummary } from "@/components/dashboard/dashboard-summary";
import { HistoryEmptyState } from "@/components/dashboard/history-empty-state";
import { HistoryList } from "@/components/dashboard/history-list";
import { Button } from "@/components/ui/button";
import { getExistingSessionId } from "@/server/http/session";
import { getDashboardPageData } from "@/server/services/history";

export const instant = false;

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const sessionId = await getExistingSessionId();
  const data = await getDashboardPageData(sessionId);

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
              Session workspace
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.035em] sm:text-4xl">
              Repository dashboard
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              Real persisted ingestion and analysis activity for this browser session. Every
              submission is kept as its own report, including repeated repositories and failures.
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

      <DashboardNav active="overview" />

      <section aria-labelledby="summary-heading" className="mt-6">
        <div className="mb-3">
          <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Stored data
          </p>
          <h2
            id="summary-heading"
            className="mt-1.5 text-xl font-semibold tracking-[-0.03em] sm:text-2xl"
          >
            Session summary
          </h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted-foreground">
            Counts are calculated directly from stored analysis reports owned by this session. No
            sample or placeholder metrics are included.
          </p>
        </div>
        <DashboardSummary summary={data.summary} />
      </section>

      <section aria-labelledby="recent-heading" className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
              Latest activity
            </p>
            <h2
              id="recent-heading"
              className="mt-1.5 text-xl font-semibold tracking-[-0.03em] sm:text-2xl"
            >
              Recent reports
            </h2>
            <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted-foreground">
              The five most recently created reports for this browser session.
            </p>
          </div>
          {data.recentReports.length > 0 ? (
            <Button asChild variant="outline" size="sm" className="h-9">
              <Link href="/dashboard/history">
                View analysis history
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            </Button>
          ) : null}
        </div>

        <div className="mt-4">
          {data.recentReports.length > 0 ? (
            <HistoryList reports={data.recentReports} />
          ) : (
            <HistoryEmptyState
              icon={Inbox}
              title="No analyses yet"
              description={
                data.hasSession
                  ? "No reports have been stored for this browser session yet. Submit a public GitHub repository to create your first report."
                  : "This browser does not have a RepoLens session yet. Submit a public GitHub repository to start building your private analysis history."
              }
              action={{ label: "Analyze a repository", href: "/#analyze" }}
            />
          )}
        </div>
      </section>

      <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs leading-5 text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
        Dashboard data and history are visible only in the browser session that submitted the
        reports.
      </p>
    </div>
  );
}
