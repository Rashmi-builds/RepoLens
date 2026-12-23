"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";

import { ReportPageShell } from "@/components/report/report-page-shell";
import { Button } from "@/components/ui/button";

function getErrorDigest(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("digest" in error)) return null;

  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && digest.length > 0 ? digest.slice(0, 64) : null;
}

export default function ReportError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Report page rendering error", error);
  }, [error]);

  return (
    <ReportPageShell>
      <div
        role="alert"
        className="mx-auto flex w-full max-w-3xl flex-col items-center px-5 py-24 text-center sm:px-8"
      >
        <span className="flex size-14 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:border-rose-300/20 dark:text-rose-300">
          <TriangleAlert aria-hidden="true" className="size-6" />
        </span>
        <p className="mt-6 text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Report unavailable
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
          We couldn&apos;t display this report
        </h1>
        <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
          Something went wrong while loading the report. Your stored analysis has not been changed.
          Retry loading this page, or return to the analyzer and open the report again.
        </p>
        {digest ? (
          <p className="mt-4 text-xs text-muted-foreground">
            Reference: <code className="font-mono text-foreground/80">{digest}</code>
          </p>
        ) : null}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button type="button" onClick={() => retry()}>
            <RotateCw aria-hidden="true" className="size-4" />
            Retry report
          </Button>
          <Button asChild variant="outline">
            <Link href="/#analyze">Back to analyzer</Link>
          </Button>
        </div>
      </div>
    </ReportPageShell>
  );
}
