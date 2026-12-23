import { BrainCircuit, Info, RefreshCw, TriangleAlert, type LucideIcon } from "lucide-react";

import { AiInsightsActionForm } from "@/components/report/ai-insights-action-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/report-format";
import { cn } from "@/lib/utils";
import {
  AI_PROVIDER_LABELS,
  type AiInsightsState,
  type CompletedAiInsights,
  type FailedAiInsights,
} from "@/types/ai-insights";
import type { AnalysisFinding } from "@/types/report-analysis";

const SEVERITY_CLASSES: Record<AnalysisFinding["severity"], string> = {
  high: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  medium: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  low: "border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
  info: "border-border/70 bg-muted/50 text-muted-foreground",
};

function InsightsMeta({ insights }: { insights: CompletedAiInsights | FailedAiInsights }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      <Badge variant="outline" className="h-5 px-2 text-[10px]">
        {AI_PROVIDER_LABELS[insights.provider]} · {insights.model}
      </Badge>
      <span>Prompt v{insights.promptVersion}</span>
      <span>Analyzer v{insights.analyzerVersion}</span>
      {insights.status === "completed" ? (
        <span>
          Generated{" "}
          <time dateTime={insights.generatedAt}>{formatDateTime(insights.generatedAt)}</time>
        </span>
      ) : (
        <span>
          Failed <time dateTime={insights.failedAt}>{formatDateTime(insights.failedAt)}</time>
        </span>
      )}
    </div>
  );
}

function InsightsContent({
  insights,
  findings,
}: {
  insights: CompletedAiInsights;
  findings: AnalysisFinding[];
}) {
  const findingById = new Map(findings.map((finding) => [finding.id, finding]));

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border/70 bg-background/50 p-4">
        <p className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
          AI summary
        </p>
        <p className="mt-1.5 text-sm leading-6">{insights.summary}</p>
      </div>

      <div>
        <p className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
          Explanations of deterministic findings
        </p>
        <ul className="mt-2 space-y-3">
          {insights.explanations.map((explanation) => {
            const finding = findingById.get(explanation.findingId);
            return (
              <li
                key={explanation.findingId}
                className="rounded-xl border border-border/70 bg-background/40 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
                      Deterministic finding
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tracking-tight">
                      {finding?.title ?? "Finding from the deterministic analysis"}
                    </p>
                  </div>
                  {finding ? (
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-5 shrink-0 px-2 text-[10px]",
                        SEVERITY_CLASSES[finding.severity],
                      )}
                    >
                      {finding.severity}
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-1 font-mono text-[11px] break-all text-muted-foreground">
                  {finding
                    ? `${finding.evidence.path}${finding.evidence.line ? `:${finding.evidence.line}` : ""}`
                    : explanation.findingId}
                </p>

                <dl className="mt-3 space-y-2.5 text-sm leading-6">
                  <div>
                    <dt className="text-xs font-medium text-foreground/85">Explanation</dt>
                    <dd className="text-muted-foreground">{explanation.explanation}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-foreground/85">Why it matters</dt>
                    <dd className="text-muted-foreground">{explanation.whyItMatters}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-foreground/85">Suggested action</dt>
                    <dd className="text-muted-foreground">{explanation.suggestedAction}</dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>
      </div>

      {insights.limitations.length > 0 ? (
        <div className="rounded-lg border border-border/70 bg-muted/25 p-3">
          <p className="text-xs font-medium text-foreground/85">AI-reported limitations</p>
          <ul className="mt-1.5 space-y-1 text-xs leading-5 text-muted-foreground">
            {insights.limitations.map((limitation) => (
              <li key={limitation} className="flex gap-2">
                <span aria-hidden="true">•</span>
                <span>{limitation}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-xs leading-5 text-muted-foreground">
        AI-generated explanation text is separate from deterministic analysis. It cannot add
        findings, change severities, or alter the deterministic score.
      </p>
    </div>
  );
}

function CardHeading({
  icon: Icon,
  title,
  badge,
}: {
  icon: LucideIcon;
  title: string;
  badge?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <Icon aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
        <CardTitle>{title}</CardTitle>
      </div>
      {badge ? (
        <Badge variant="outline" className="h-5 px-2 text-[10px] text-muted-foreground">
          {badge}
        </Badge>
      ) : null}
    </div>
  );
}

export function AiInsightsSection({
  state,
  reportId,
  findings,
}: {
  state: AiInsightsState;
  reportId: string;
  findings: AnalysisFinding[];
}) {
  if (state.status === "not_available") {
    return null;
  }

  if (state.status === "completed") {
    return (
      <Card>
        <CardHeader>
          <CardHeading
            icon={BrainCircuit}
            title="AI explanations"
            badge="AI-generated · non-scoring"
          />
          <CardDescription>
            Explanations of actual deterministic findings, generated by the configured AI model only
            when requested.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <InsightsMeta insights={state.insights} />
          <InsightsContent insights={state.insights} findings={findings} />
        </CardContent>
      </Card>
    );
  }

  if (state.status === "stale") {
    return (
      <Card className="border-amber-500/25 dark:border-amber-300/20">
        <CardHeader>
          <CardHeading icon={RefreshCw} title="AI explanations" badge="Stale · non-scoring" />
          <CardDescription>
            Cached AI explanations exist, but they do not match the current deterministic result.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-5 text-amber-800 dark:text-amber-200">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <p>{state.message}</p>
          </div>
          <InsightsMeta insights={state.insights} />
          <InsightsContent insights={state.insights} findings={findings} />
          <div className="flex flex-wrap items-center gap-3">
            {state.canRegenerate ? (
              <>
                <AiInsightsActionForm
                  reportId={reportId}
                  label="Regenerate AI explanations"
                  regenerate
                />
                <p className="text-xs text-muted-foreground">
                  Regenerating contacts only the configured provider.
                </p>
              </>
            ) : (
              <p className="text-xs leading-5 text-muted-foreground">
                Restore AI configuration in .env.local and restart the app to regenerate these
                explanations.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (state.status === "available") {
    return (
      <Card className="border-cyan-500/20 bg-cyan-500/5 dark:border-cyan-300/15 dark:bg-cyan-300/5">
        <CardHeader>
          <CardHeading icon={BrainCircuit} title="AI explanations" badge="Optional · non-scoring" />
          <CardDescription>
            Generate plain-language explanations for the deterministic findings above. The
            deterministic findings and score remain the source of truth.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline" className="h-5 px-2 text-[10px]">
              {state.providerLabel}
            </Badge>
            <span className="font-mono">{state.model}</span>
          </div>
          <p className="text-sm leading-6 text-muted-foreground">{state.message}</p>
          <p className="text-xs leading-5 text-muted-foreground">
            Up to 10 findings are explained in one request. No repository source code or evidence
            excerpts are sent. RepoLens only supports local Ollama and free-tier cloud providers;
            paid billing, paid models, and paid API services are never enabled.
            {state.provider !== "ollama"
              ? " Free-tier cloud availability (including Google and Groq) is controlled by the provider and cannot be guaranteed by RepoLens; prompts are processed under that provider's terms."
              : " With Ollama, data stays on this computer."}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <AiInsightsActionForm reportId={reportId} label="Generate AI explanations" />
            <p className="text-xs text-muted-foreground">
              Manual only. Nothing is sent until you click.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (state.status === "failed") {
    return (
      <Card className="border-rose-500/25 dark:border-rose-300/20">
        <CardHeader>
          <CardHeading
            icon={TriangleAlert}
            title="AI explanation generation failed"
            badge="Non-scoring"
          />
          <CardDescription>
            The deterministic analysis, findings, and score above are unchanged.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2 rounded-lg border border-rose-500/25 bg-rose-500/5 p-3 text-sm leading-6 text-rose-800 dark:text-rose-200">
            <TriangleAlert aria-hidden="true" className="mt-1 size-4 shrink-0" />
            <p>{state.message}</p>
          </div>
          <InsightsMeta insights={state.insights} />
          {state.canRetry ? (
            <div className="flex flex-wrap items-center gap-3">
              <AiInsightsActionForm
                reportId={reportId}
                label="Try AI explanation again"
                regenerate
              />
              <p className="text-xs text-muted-foreground">
                No automatic retry was attempted, which protects free-tier limits.
              </p>
            </div>
          ) : (
            <p className="text-xs leading-5 text-muted-foreground">
              Check .env.local and provider setup, then refresh this report. Paid providers and
              payment details are never required.
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  const icon =
    state.status === "unavailable" || state.status === "misconfigured" ? TriangleAlert : Info;
  const title =
    state.status === "unavailable" || state.status === "misconfigured"
      ? "AI explanations are unavailable"
      : state.status === "not_configured"
        ? "AI explanations are optional"
        : "AI explanations";

  return (
    <Card
      className={cn(
        state.status === "unavailable" || state.status === "misconfigured"
          ? "border-amber-500/25 bg-amber-500/5 dark:border-amber-300/20 dark:bg-amber-300/5"
          : "",
      )}
    >
      <CardHeader>
        <CardHeading icon={icon} title={title} badge="Non-scoring" />
        <CardDescription>{state.message}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-xs leading-5 text-muted-foreground">
        {state.status === "not_configured" ? (
          <>
            <p>
              No AI provider is configured, so nothing is sent anywhere. Deterministic analysis and
              scoring are unaffected.
            </p>
            <p>
              Free local setup: install Ollama, run{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono">
                ollama pull llama3.2:3b
              </code>
              , then set{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono">AI_PROVIDER=ollama</code> and{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono">AI_MODEL=llama3.2:3b</code>{" "}
              in .env.local and restart the app. No paid API, account, or credit card is required.
            </p>
          </>
        ) : null}

        {state.status === "misconfigured" ? (
          <p>
            Fix the AI settings in .env.local and restart the app. Deterministic analysis and
            scoring are unaffected; no AI request was made.
          </p>
        ) : null}

        {state.status === "unavailable" ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="h-5 px-2 text-[10px]">
                {state.providerLabel}
              </Badge>
              <span className="font-mono">{state.model}</span>
            </div>
            <p>
              AI generation is hidden until the local model is ready. Start Ollama, install the
              configured model, or choose a smaller model that fits this laptop, then refresh this
              report. The deterministic report and score above are unchanged.
            </p>
          </>
        ) : null}

        {state.status === "no_findings" ? (
          <p>
            No provider call was made. Deterministic analysis covers only the configured rules and
            retained files, so no findings does not guarantee a repository is issue-free.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
