import { ReportPageShell } from "@/components/report/report-page-shell";
import { Skeleton } from "@/components/ui/skeleton";

export default function ReportLoading() {
  return (
    <ReportPageShell>
      <div className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-8 lg:px-10 lg:py-14">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="mt-3 h-10 w-72 max-w-full" />
        <Skeleton className="mt-3 h-4 w-full max-w-2xl" />
        <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {["stars", "forks", "files", "sources"].map((item) => (
            <Skeleton key={item} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="mt-6 h-36 rounded-xl" />
        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    </ReportPageShell>
  );
}
