import Link from "next/link";
import { FileQuestion } from "lucide-react";

import { ReportPageShell } from "@/components/report/report-page-shell";
import { Button } from "@/components/ui/button";

export default function ReportNotFound() {
  return (
    <ReportPageShell>
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center px-5 py-24 text-center sm:px-8">
        <span className="flex size-14 items-center justify-center rounded-2xl border border-border/70 bg-muted/50 text-muted-foreground">
          <FileQuestion aria-hidden="true" className="size-6" />
        </span>
        <h1 className="mt-6 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
          Report not found
        </h1>
        <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
          This report is unavailable or belongs to a different browser session. Start a new analysis
          to create a report for a public GitHub repository.
        </p>
        <Button asChild className="mt-6">
          <Link href="/#analyze">Analyze a repository</Link>
        </Button>
      </div>
    </ReportPageShell>
  );
}
