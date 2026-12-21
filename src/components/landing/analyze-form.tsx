"use client";

import { useId, useState, type FormEvent } from "react";
import { ArrowRight, GitBranch, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Feedback = {
  tone: "error" | "info";
  message: string;
};

function isGitHubRepositoryUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();

    if (host !== "github.com" && host !== "www.github.com") return false;

    const segments = url.pathname.split("/").filter(Boolean);
    return segments.length >= 2;
  } catch {
    return false;
  }
}

export function AnalyzeForm() {
  const inputId = useId();
  const feedbackId = useId();
  const [url, setUrl] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const isInvalid = feedback?.tone === "error";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const value = url.trim();

    if (!value) {
      setFeedback({
        tone: "error",
        message: "Paste a public GitHub repository URL to continue.",
      });
      return;
    }

    if (!isGitHubRepositoryUrl(value)) {
      setFeedback({
        tone: "error",
        message: "Use a GitHub repository link, like https://github.com/owner/repo.",
      });
      return;
    }

    setFeedback({
      tone: "info",
      message: "UI preview only — live analysis arrives in Stage 2. Nothing was sent or stored.",
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Analyze a GitHub repository"
      className="mx-auto w-full max-w-2xl text-left"
    >
      <div
        className={cn(
          "rounded-2xl border bg-card/85 p-2 shadow-[0_24px_80px_-36px_rgba(14,165,233,0.5)] backdrop-blur-xl transition-[border-color,box-shadow] duration-300 focus-within:ring-4 dark:bg-card/75 dark:shadow-[0_24px_90px_-38px_rgba(34,211,238,0.45)]",
          isInvalid
            ? "border-rose-500/60 focus-within:border-rose-500/60 focus-within:ring-rose-500/10 dark:border-rose-400/40 dark:focus-within:border-rose-400/50"
            : "border-border/80 focus-within:border-cyan-500/50 focus-within:ring-cyan-500/10 dark:border-white/10 dark:focus-within:border-cyan-300/40",
        )}
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <label htmlFor={inputId} className="sr-only">
              Public GitHub repository URL
            </label>
            <GitBranch
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id={inputId}
              name="repository-url"
              type="url"
              inputMode="url"
              autoComplete="url"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="https://github.com/owner/repository"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                if (feedback) setFeedback(null);
              }}
              aria-invalid={isInvalid || undefined}
              aria-describedby={feedbackId}
              className="h-12 rounded-xl border-0 bg-transparent pr-3 pl-11 text-base shadow-none placeholder:text-muted-foreground/75 focus-visible:border-transparent focus-visible:ring-0 sm:text-[15px] dark:bg-transparent dark:disabled:bg-transparent"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            className="h-12 shrink-0 gap-2 rounded-xl bg-linear-to-r from-cyan-400 via-sky-400 to-violet-400 px-6 text-sm font-semibold text-slate-950 shadow-[0_10px_30px_-10px_rgba(34,211,238,0.7)] transition-[filter,box-shadow,transform] duration-200 hover:shadow-[0_14px_36px_-10px_rgba(139,92,246,0.65)] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-cyan-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px"
          >
            <Sparkles aria-hidden="true" className="size-4" />
            Analyze repository
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>

      <div
        id={feedbackId}
        aria-live="polite"
        className="mt-3 flex min-h-5 items-start justify-center gap-1.5 px-2 text-center text-xs leading-5"
      >
        {feedback ? (
          <p
            className={cn(
              feedback.tone === "error"
                ? "text-rose-600 dark:text-rose-400"
                : "text-cyan-700 dark:text-cyan-300",
            )}
          >
            {feedback.message}
          </p>
        ) : (
          <p className="text-muted-foreground">
            UI preview only — live GitHub analysis is coming in Stage 2.
          </p>
        )}
      </div>
    </form>
  );
}
