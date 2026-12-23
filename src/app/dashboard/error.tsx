"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

function getErrorDigest(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("digest" in error)) return null;

  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && digest.length > 0 ? digest.slice(0, 64) : null;
}

export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Dashboard page rendering error", error);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto flex w-full max-w-3xl flex-col items-center px-5 py-20 text-center sm:px-8 sm:py-24"
    >
      <span className="flex size-14 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:border-rose-300/20 dark:text-rose-300">
        <TriangleAlert aria-hidden="true" className="size-6" />
      </span>
      <p className="mt-6 text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
        Dashboard unavailable
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
        We couldn&apos;t load this dashboard view
      </h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
        Something went wrong while reading your stored reports. No reports were changed. Retry this
        view, or return to the dashboard to try again.
      </p>
      {digest ? (
        <p className="mt-4 text-xs text-muted-foreground">
          Reference: <code className="font-mono text-foreground/80">{digest}</code>
        </p>
      ) : null}
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button type="button" onClick={() => retry()}>
          <RotateCw aria-hidden="true" className="size-4" />
          Retry
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/">Go to analyzer</Link>
        </Button>
      </div>
    </div>
  );
}
