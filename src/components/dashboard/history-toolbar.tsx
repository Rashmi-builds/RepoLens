import { Search, X } from "lucide-react";
import Link from "next/link";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  ANALYSIS_HISTORY_DEFAULT_PAGE_SIZE,
  ANALYSIS_HISTORY_MAX_QUERY_LENGTH,
  ANALYSIS_HISTORY_SORT_LABELS,
  ANALYSIS_HISTORY_SORTS,
  ANALYSIS_HISTORY_STATUS_LABELS,
  ANALYSIS_HISTORY_STATUS_FILTERS,
  hasActiveHistoryControls,
} from "@/lib/analysis-history";
import type { AnalysisHistoryQuery } from "@/types/history";

const selectClassName =
  "mt-1.5 h-10 w-full rounded-lg border border-input bg-background/70 px-3 text-sm text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function HistoryToolbar({ query }: { query: AnalysisHistoryQuery }) {
  const hasActiveControls = hasActiveHistoryControls(query);

  return (
    <form
      action="/dashboard/history"
      method="get"
      role="search"
      aria-label="Search and filter analysis history"
      className="mt-6 rounded-2xl border border-border/70 bg-card/70 p-4 shadow-sm sm:p-5"
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <label htmlFor="history-search" className="text-sm font-medium text-foreground">
            Search repositories
          </label>
          <Input
            id="history-search"
            name="q"
            type="search"
            defaultValue={query.query}
            maxLength={ANALYSIS_HISTORY_MAX_QUERY_LENGTH}
            placeholder="owner or repository"
            autoComplete="off"
            aria-describedby="history-search-help"
            className="mt-1.5 h-10 bg-background/70 text-sm"
          />
          <p id="history-search-help" className="mt-1.5 text-xs leading-5 text-muted-foreground">
            Case-insensitive match on owner or repository name.
          </p>
        </div>

        <div className="min-w-0">
          <label htmlFor="history-status" className="text-sm font-medium text-foreground">
            Ingestion status
          </label>
          <select
            id="history-status"
            name="status"
            defaultValue={query.status}
            className={selectClassName}
          >
            {ANALYSIS_HISTORY_STATUS_FILTERS.map((status) => (
              <option key={status} value={status}>
                {ANALYSIS_HISTORY_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label htmlFor="history-sort" className="text-sm font-medium text-foreground">
            Sort order
          </label>
          <select
            id="history-sort"
            name="sort"
            defaultValue={query.sort}
            className={selectClassName}
          >
            {ANALYSIS_HISTORY_SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {ANALYSIS_HISTORY_SORT_LABELS[sort]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {query.pageSize !== ANALYSIS_HISTORY_DEFAULT_PAGE_SIZE ? (
        <input type="hidden" name="limit" value={query.pageSize} />
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
        <p className="text-xs leading-5 text-muted-foreground">
          Filters are stored in the page URL so results can be bookmarked or shared.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {hasActiveControls ? (
            <Button asChild variant="ghost" size="sm" className="h-9">
              <Link href="/dashboard/history">
                <X aria-hidden="true" className="size-3.5" />
                Clear filters
              </Link>
            </Button>
          ) : null}
          <Button type="submit" size="sm" className="h-9">
            <Search aria-hidden="true" className="size-3.5" />
            Apply filters
          </Button>
        </div>
      </div>
    </form>
  );
}
