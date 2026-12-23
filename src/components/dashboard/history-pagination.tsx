import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { buildAnalysisHistoryPageHref } from "@/lib/analysis-history";
import { cn } from "@/lib/utils";
import type {
  AnalysisHistoryPagination as AnalysisHistoryPaginationDto,
  AnalysisHistoryQuery,
} from "@/types/history";

const navigationLinkClassName =
  "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:bg-input/30 dark:hover:bg-input/50";

const disabledLinkClassName =
  "inline-flex h-9 cursor-not-allowed items-center gap-1.5 rounded-lg border border-border/60 px-3 text-sm font-medium text-muted-foreground opacity-50";

export function HistoryPagination({
  query,
  pagination,
}: {
  query: AnalysisHistoryQuery;
  pagination: AnalysisHistoryPaginationDto;
}) {
  if (pagination.total === 0) return null;

  const start = (pagination.page - 1) * pagination.pageSize + 1;
  const end = Math.min(pagination.page * pagination.pageSize, pagination.total);

  return (
    <nav
      aria-label="Analysis history pagination"
      className="mt-5 flex flex-col gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-xs leading-5 text-muted-foreground" aria-live="polite">
        Showing {start.toLocaleString("en-US")}–{end.toLocaleString("en-US")} of{" "}
        {pagination.total.toLocaleString("en-US")} {pagination.total === 1 ? "report" : "reports"}
      </p>

      <div className="flex items-center gap-2">
        {pagination.hasPrevious ? (
          <Link
            href={buildAnalysisHistoryPageHref(query, pagination.page - 1)}
            className={navigationLinkClassName}
            rel="prev"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            Previous
          </Link>
        ) : (
          <span aria-disabled="true" className={disabledLinkClassName}>
            <ChevronLeft aria-hidden="true" className="size-4" />
            Previous
          </span>
        )}

        <span
          className={cn(
            "px-2 text-xs font-medium text-muted-foreground tabular-nums",
            "min-w-24 text-center",
          )}
          aria-current="page"
        >
          Page {pagination.page.toLocaleString("en-US")} of{" "}
          {pagination.totalPages.toLocaleString("en-US")}
        </span>

        {pagination.hasNext ? (
          <Link
            href={buildAnalysisHistoryPageHref(query, pagination.page + 1)}
            className={navigationLinkClassName}
            rel="next"
          >
            Next
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        ) : (
          <span aria-disabled="true" className={disabledLinkClassName}>
            Next
            <ChevronRight aria-hidden="true" className="size-4" />
          </span>
        )}
      </div>
    </nav>
  );
}
