"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";

import "./globals.css";

function getErrorDigest(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("digest" in error)) return null;

  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && digest.length > 0 ? digest.slice(0, 64) : null;
}

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Application rendering error", error);
  }, [error]);

  return (
    <html lang="en" className="dark font-sans">
      <head>
        <title>Application error · RepoLens</title>
      </head>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <main
          role="alert"
          className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col items-center justify-center px-5 py-24 text-center sm:px-8"
        >
          <span className="flex size-14 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:border-rose-300/20 dark:text-rose-300">
            <TriangleAlert aria-hidden="true" className="size-6" />
          </span>
          <p className="mt-6 text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Application error
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
            Something went wrong
          </h1>
          <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
            RepoLens couldn&apos;t finish rendering this page. Your stored reports have not been
            changed. Try again, or return to the analyzer.
          </p>
          {digest ? (
            <p className="mt-4 text-xs text-muted-foreground">
              Reference: <code className="font-mono text-foreground/80">{digest}</code>
            </p>
          ) : null}
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => retry()}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-foreground px-4 text-sm font-medium text-background transition-colors hover:bg-foreground/85 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
            >
              <RotateCw aria-hidden="true" className="size-4" />
              Try again
            </button>
            <Link
              href="/"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
            >
              Go to analyzer
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
