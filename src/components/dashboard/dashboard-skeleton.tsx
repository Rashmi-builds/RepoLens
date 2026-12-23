import { Skeleton } from "@/components/ui/skeleton";

export function DashboardSkeleton({ variant }: { variant: "overview" | "history" }) {
  const label =
    variant === "overview" ? "Loading repository dashboard…" : "Loading analysis history…";

  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10"
    >
      <span className="sr-only">{label}</span>

      <div aria-hidden="true">
        <div className="rounded-2xl border border-border/70 bg-card/70 p-5 sm:p-7 lg:p-8">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="mt-4 h-9 w-72 max-w-full" />
          <Skeleton className="mt-4 h-4 w-full max-w-2xl" />
          <Skeleton className="mt-2 h-4 w-2/3 max-w-lg" />
        </div>

        <div className="mt-6 flex gap-2 border-y border-border/70 py-3">
          <Skeleton className="h-9 w-28 rounded-lg" />
          <Skeleton className="h-9 w-36 rounded-lg" />
        </div>

        {variant === "overview" ? (
          <>
            <div className="mt-6">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-2 h-7 w-48" />
              <Skeleton className="mt-2 h-4 w-full max-w-xl" />
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {["total", "ingested", "analyses", "progress", "failed"].map((item) => (
                  <Skeleton key={item} className="h-32 rounded-xl" />
                ))}
              </div>
            </div>

            <div className="mt-10">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-2 h-7 w-48" />
              <Skeleton className="mt-2 h-4 w-full max-w-xl" />
              <div className="mt-4 space-y-3">
                {["recent-1", "recent-2", "recent-3"].map((item) => (
                  <Skeleton key={item} className="h-40 rounded-2xl" />
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <Skeleton className="mt-6 h-48 rounded-2xl" />
            <div className="mt-6">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-2 h-7 w-48" />
              <Skeleton className="mt-2 h-4 w-full max-w-xl" />
              <div className="mt-4 space-y-3">
                {["report-1", "report-2", "report-3"].map((item) => (
                  <Skeleton key={item} className="h-40 rounded-2xl" />
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
