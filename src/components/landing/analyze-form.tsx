"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  LoaderCircle,
  RotateCcw,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  EMPTY_REPOSITORY_URL_MESSAGE,
  INVALID_REPOSITORY_URL_MESSAGE,
  LONG_REPOSITORY_URL_MESSAGE,
  parseGitHubRepositoryUrl,
} from "@/lib/repository-url";
import { cn } from "@/lib/utils";
import type {
  AnalysisReportDto,
  AnalysisStage,
  ApiErrorResponse,
  CreateAnalysisResponse,
  GetAnalysisResponse,
} from "@/types/analysis";

const POLL_INTERVAL_MS = 1_500;
const MAX_CONSECUTIVE_POLL_FAILURES = 3;
const POLL_TIMEOUT_MS = 4 * 60 * 1_000;

const STAGE_LABELS: Record<AnalysisStage, string> = {
  queued: "Queued for analysis…",
  fetching_repository: "Fetching repository details from GitHub…",
  downloading_archive: "Downloading the repository archive…",
  extracting_sources: "Inspecting files safely in memory…",
  saving_snapshot: "Saving the repository snapshot…",
  completed: "Analysis ready",
};

type Feedback = {
  tone: "error" | "info";
  message: string;
  retryable?: boolean;
};

type ReportPayload = CreateAnalysisResponse | GetAnalysisResponse;

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }

    const timeoutId = window.setTimeout(() => {
      signal.removeEventListener("abort", handleAbort);
      resolve();
    }, ms);

    function handleAbort() {
      window.clearTimeout(timeoutId);
      reject(new DOMException("Aborted", "AbortError"));
    }

    signal.addEventListener("abort", handleAbort, { once: true });
  });
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

function isReportPayload(value: unknown): value is ReportPayload {
  if (typeof value !== "object" || value === null || !("report" in value)) return false;
  const report = (value as { report?: unknown }).report;
  return typeof report === "object" && report !== null && "id" in report && "status" in report;
}

function getApiError(value: unknown): ApiErrorResponse["error"] | null {
  if (typeof value !== "object" || value === null || !("error" in value)) return null;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== "object" || error === null) return null;

  const candidate = error as Partial<ApiErrorResponse["error"]>;
  if (typeof candidate.message !== "string") return null;

  return {
    code: typeof candidate.code === "string" ? candidate.code : "UNKNOWN_ERROR",
    message: candidate.message,
    retryable: candidate.retryable === true,
    ...(typeof candidate.field === "string" ? { field: candidate.field } : {}),
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatCount(count: number, singular: string, plural: string): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? singular : plural}`;
}

export function AnalyzeForm() {
  const inputId = useId();
  const feedbackId = useId();
  const [url, setUrl] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [report, setReport] = useState<AnalysisReportDto | null>(null);
  const [lastSubmittedUrl, setLastSubmittedUrl] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const activeRunRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      activeRunRef.current += 1;
      abortRef.current?.abort();
    };
  }, []);

  async function startAnalysis(rawValue: string): Promise<void> {
    const value = rawValue.trim();

    if (!value) {
      setFeedback({ tone: "error", message: EMPTY_REPOSITORY_URL_MESSAGE, retryable: false });
      return;
    }

    const parsed = parseGitHubRepositoryUrl(value);
    if (!parsed) {
      setFeedback({
        tone: "error",
        message: value.length > 2048 ? LONG_REPOSITORY_URL_MESSAGE : INVALID_REPOSITORY_URL_MESSAGE,
        retryable: false,
      });
      return;
    }

    activeRunRef.current += 1;
    const runId = activeRunRef.current;
    abortRef.current?.abort();

    const controller = new AbortController();
    abortRef.current = controller;
    const isCurrent = () => activeRunRef.current === runId && !controller.signal.aborted;

    setLastSubmittedUrl(value);
    setIsBusy(true);
    setReport(null);
    setFeedback({ tone: "info", message: "Starting analysis…" });

    try {
      const createResponse = await fetch("/api/analyses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ url: value }),
        cache: "no-store",
        signal: controller.signal,
      });

      const createPayload = await readJson(createResponse);
      if (!isCurrent()) return;

      if (!createResponse.ok) {
        const apiError = getApiError(createPayload);
        setFeedback({
          tone: "error",
          message: apiError?.message ?? "We couldn't start the analysis. Please try again.",
          retryable: apiError?.retryable ?? createResponse.status >= 500,
        });
        return;
      }

      if (!isReportPayload(createPayload)) {
        setFeedback({
          tone: "error",
          message: "The server sent an unexpected response. Please try again.",
          retryable: true,
        });
        return;
      }

      let currentReport = createPayload.report;
      setReport(currentReport);
      setFeedback(null);

      let consecutivePollFailures = 0;
      const pollingDeadline = Date.now() + POLL_TIMEOUT_MS;

      while (isCurrent()) {
        await wait(POLL_INTERVAL_MS, controller.signal);
        if (!isCurrent()) return;

        if (Date.now() > pollingDeadline) {
          setFeedback({
            tone: "error",
            message: "This is taking longer than expected. Please try again.",
            retryable: true,
          });
          return;
        }

        let pollResponse: Response;
        try {
          pollResponse = await fetch(`/api/analyses/${encodeURIComponent(currentReport.id)}`, {
            headers: { Accept: "application/json" },
            cache: "no-store",
            signal: controller.signal,
          });
        } catch {
          if (!isCurrent()) return;

          consecutivePollFailures += 1;
          if (consecutivePollFailures >= MAX_CONSECUTIVE_POLL_FAILURES) {
            setFeedback({
              tone: "error",
              message:
                "We lost connection while checking progress. Check your connection and try again.",
              retryable: true,
            });
            return;
          }
          continue;
        }

        const pollPayload = await readJson(pollResponse);
        if (!isCurrent()) return;

        if (!pollResponse.ok) {
          const apiError = getApiError(pollPayload);
          const retryable = apiError?.retryable ?? pollResponse.status >= 500;

          if (!retryable) {
            setFeedback({
              tone: "error",
              message:
                apiError?.message ??
                "This analysis is no longer available. Please start a new one.",
              retryable: false,
            });
            return;
          }

          consecutivePollFailures += 1;
          if (consecutivePollFailures >= MAX_CONSECUTIVE_POLL_FAILURES) {
            setFeedback({
              tone: "error",
              message:
                "We lost connection while checking progress. Check your connection and try again.",
              retryable: true,
            });
            return;
          }
          continue;
        }

        if (!isReportPayload(pollPayload)) {
          consecutivePollFailures += 1;
          if (consecutivePollFailures >= MAX_CONSECUTIVE_POLL_FAILURES) {
            setFeedback({
              tone: "error",
              message: "The server sent an unexpected response. Please try again.",
              retryable: true,
            });
            return;
          }
          continue;
        }

        consecutivePollFailures = 0;
        currentReport = pollPayload.report;
        setReport(currentReport);

        if (currentReport.status === "completed") {
          setFeedback(null);
          return;
        }

        if (currentReport.status === "failed") {
          setFeedback({
            tone: "error",
            message: currentReport.error?.message ?? "The analysis failed. Please try again.",
            retryable: currentReport.error?.retryable ?? true,
          });
          return;
        }
      }
    } catch {
      if (!isCurrent()) return;
      setFeedback({
        tone: "error",
        message: "We couldn't reach the server. Check your connection and try again.",
        retryable: true,
      });
    } finally {
      if (isCurrent()) setIsBusy(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void startAnalysis(url);
  }

  const isInvalid = feedback?.tone === "error";
  const isCompleted = report?.status === "completed";
  const isWorking =
    isBusy && report !== null && report.status !== "completed" && report.status !== "failed";

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Analyze a GitHub repository"
      aria-busy={isBusy}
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
              disabled={isBusy}
              onChange={(event) => {
                setUrl(event.target.value);
                if (feedback) setFeedback(null);
              }}
              aria-invalid={isInvalid || undefined}
              aria-describedby={feedbackId}
              className="h-12 rounded-xl border-0 bg-transparent pr-3 pl-11 text-base shadow-none placeholder:text-muted-foreground/75 focus-visible:border-transparent focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-70 sm:text-[15px] dark:bg-transparent dark:disabled:bg-transparent"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={isBusy}
            className="h-12 shrink-0 gap-2 rounded-xl bg-linear-to-r from-cyan-400 via-sky-400 to-violet-400 px-6 text-sm font-semibold text-slate-950 shadow-[0_10px_30px_-10px_rgba(34,211,238,0.7)] transition-[filter,box-shadow,transform] duration-200 hover:shadow-[0_14px_36px_-10px_rgba(139,92,246,0.65)] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-cyan-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px disabled:cursor-wait disabled:opacity-80"
          >
            {isBusy ? (
              <>
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                Analyzing…
              </>
            ) : (
              <>
                <Sparkles aria-hidden="true" className="size-4" />
                Analyze repository
                <ArrowRight aria-hidden="true" className="size-4" />
              </>
            )}
          </Button>
        </div>
      </div>

      <div
        id={feedbackId}
        aria-live="polite"
        className="mt-3 flex min-h-5 flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 px-2 text-center text-xs leading-5"
      >
        {feedback ? (
          <>
            <p
              role={feedback.tone === "error" ? "alert" : undefined}
              className={cn(
                feedback.tone === "error"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-cyan-700 dark:text-cyan-300",
              )}
            >
              {feedback.message}
            </p>
            {feedback.tone === "error" && feedback.retryable && lastSubmittedUrl ? (
              <button
                type="button"
                onClick={() => void startAnalysis(lastSubmittedUrl)}
                disabled={isBusy}
                className="inline-flex items-center gap-1 rounded-md font-medium text-cyan-700 underline-offset-4 transition-colors hover:underline focus-visible:ring-2 focus-visible:ring-cyan-400/60 focus-visible:outline-none disabled:cursor-wait disabled:opacity-60 dark:text-cyan-300"
              >
                <RotateCcw aria-hidden="true" className="size-3.5" />
                Try again
              </button>
            ) : null}
          </>
        ) : !isBusy && !isCompleted ? (
          <p className="text-muted-foreground">
            Public repositories only, up to 30 MB. No GitHub token needed.
          </p>
        ) : null}
      </div>

      {isWorking && report ? (
        <div
          aria-live="polite"
          className="mt-2 flex items-center gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-4 py-3 text-left dark:border-cyan-300/15 dark:bg-cyan-300/5"
        >
          <LoaderCircle
            aria-hidden="true"
            className="size-4 shrink-0 animate-spin text-cyan-600 dark:text-cyan-300"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{report.repository.fullName}</p>
            <p className="text-xs text-muted-foreground">{STAGE_LABELS[report.stage]}</p>
          </div>
        </div>
      ) : null}

      {isCompleted && report ? (
        <section
          aria-live="polite"
          aria-label="Repository snapshot summary"
          className="mt-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3.5 text-left dark:border-emerald-300/20 dark:bg-emerald-300/5"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-300"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="truncate text-sm font-semibold">{report.repository.fullName}</p>
                {report.snapshot ? (
                  <span className="rounded-md bg-background/70 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                    {report.snapshot.commitSha.slice(0, 7)}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {report.snapshot
                  ? `${formatCount(report.snapshot.fileCount, "file", "files")} inspected · ${formatCount(report.snapshot.sourceFileCount, "source file", "source files")} saved · ${formatBytes(report.snapshot.retainedBytes)} retained`
                  : "Repository snapshot is already saved."}
              </p>
              {report.snapshot?.treeTruncated ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  The file tree was truncated to stay within Stage 2 limits.
                </p>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}
    </form>
  );
}
