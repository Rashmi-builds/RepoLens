import Link from "next/link";
import { FileQuestion } from "lucide-react";

import { ReportPageShell } from "@/components/report/report-page-shell";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <ReportPageShell>
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center px-5 py-24 text-center sm:px-8">
        <span className="flex size-14 items-center justify-center rounded-2xl border border-border/70 bg-muted/50 text-muted-foreground">
          <FileQuestion aria-hidden="true" className="size-6" />
        </span>
        <p className="mt-6 text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          404 · Page not found
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
          We couldn&apos;t find that page
        </h1>
        <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
          The page may have moved, or the address may be incorrect. Return to the analyzer to
          inspect a public GitHub repository or open your dashboard.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button asChild>
            <Link href="/#analyze">Analyze a repository</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">Open dashboard</Link>
          </Button>
        </div>
      </div>
    </ReportPageShell>
  );
}
