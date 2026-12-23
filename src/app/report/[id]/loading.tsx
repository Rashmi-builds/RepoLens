import { ReportPageShell } from "@/components/report/report-page-shell";
import { Skeleton } from "@/components/ui/skeleton";

export default function ReportLoading() {
  return (
    <ReportPageShell>
      <div
        role="status"
        aria-busy="true"
        aria-live="polite"
        className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10"
      >
        <span className="sr-only">Loading repository report…</span>

        <div aria-hidden="true">
          <div className="rounded-2xl border border-border/70 bg-card/70 p-5 sm:p-7 lg:p-8">
            <Skeleton className="h-3 w-36" />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Skeleton className="h-9 w-72 max-w-full" />
              <Skeleton className="h-6 w-36 rounded-full" />
            </div>
            <Skeleton className="mt-4 h-4 w-full max-w-2xl" />
            <Skeleton className="mt-2 h-4 w-2/3 max-w-lg" />
            <div className="mt-5 flex flex-wrap gap-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-32" />
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-8 w-44" />
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {["score", "findings", "files", "sources"].map((item) => (
              <Skeleton key={item} className="h-28 rounded-xl" />
            ))}
          </div>

          <div className="mt-6 flex items-center gap-2 border-y border-border/70 py-3">
            {["overview", "analysis", "findings", "snapshot"].map((item) => (
              <Skeleton key={item} className="h-7 w-20 rounded-lg" />
            ))}
          </div>

          <div className="mt-10">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="mt-2.5 h-7 w-56" />
            <Skeleton className="mt-2 h-4 w-full max-w-xl" />
            <Skeleton className="mt-4 h-60 rounded-xl" />
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {["metric-1", "metric-2", "metric-3", "metric-4"].map((item) => (
                <Skeleton key={item} className="h-24 rounded-xl" />
              ))}
            </div>
            <div className="mt-4 grid gap-4 xl:grid-cols-2">
              <Skeleton className="h-56 rounded-xl" />
              <Skeleton className="h-56 rounded-xl" />
            </div>
          </div>

          <div className="mt-10">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="mt-2.5 h-7 w-64" />
            <Skeleton className="mt-2 h-4 w-full max-w-2xl" />
            <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]">
              <Skeleton className="h-[32rem] rounded-xl" />
              <Skeleton className="h-80 rounded-xl" />
            </div>
          </div>

          <div className="mt-10">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="mt-2.5 h-7 w-64" />
            <Skeleton className="mt-2 h-4 w-full max-w-xl" />
            <Skeleton className="mt-4 h-36 rounded-xl" />
            <div className="mt-4 grid gap-4 xl:grid-cols-2">
              <Skeleton className="h-72 rounded-xl" />
              <Skeleton className="h-72 rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    </ReportPageShell>
  );
}
