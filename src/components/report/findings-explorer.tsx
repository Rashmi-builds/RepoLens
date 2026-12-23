"use client";

import { useId, useMemo, useState } from "react";
import { FileCode2, ListChecks, Search, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCount } from "@/lib/report-format";
import {
  CATEGORY_LABELS,
  SEVERITY_LABELS,
  SEVERITY_ORDER,
  buildAiExplanationMap,
  getAiExplanations,
  getSeverityCounts,
  groupFindingsByFile,
  groupFindingsBySeverity,
} from "@/lib/report-view";
import { cn } from "@/lib/utils";
import type { AiFindingExplanation, AiInsightsState } from "@/types/ai-insights";
import type { AnalysisFinding, AnalysisSeverity } from "@/types/report-analysis";

type GroupingMode = "severity" | "file";
type SeverityFilter = "all" | AnalysisSeverity;

const SEVERITY_BADGE_CLASSES: Record<AnalysisSeverity, string> = {
  high: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  medium: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  low: "border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
  info: "border-border/70 bg-muted/50 text-muted-foreground",
};

function AiExplanationBlock({
  explanation,
  stale,
}: {
  explanation: AiFindingExplanation;
  stale: boolean;
}) {
  return (
    <div
      role="note"
      aria-label="AI explanation for this finding (non-scoring)"
      className="mt-3 rounded-lg border border-violet-500/25 bg-violet-500/5 p-3.5 dark:border-violet-300/20 dark:bg-violet-300/5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles aria-hidden="true" className="size-3.5 text-violet-600 dark:text-violet-300" />
          <p className="text-[10px] font-medium tracking-[0.1em] text-violet-700 uppercase dark:text-violet-300">
            AI explanation · non-scoring
          </p>
        </div>
        {stale ? (
          <Badge
            variant="outline"
            className="h-5 border-amber-500/25 bg-amber-500/10 px-2 text-[10px] text-amber-700 dark:text-amber-300"
          >
            Stale
          </Badge>
        ) : null}
      </div>
      <dl className="mt-2.5 grid gap-2 text-xs leading-5">
        <div>
          <dt className="font-medium text-foreground/85">Explanation</dt>
          <dd className="text-muted-foreground">{explanation.explanation}</dd>
        </div>
        <div>
          <dt className="font-medium text-foreground/85">Why it matters</dt>
          <dd className="text-muted-foreground">{explanation.whyItMatters}</dd>
        </div>
        <div>
          <dt className="font-medium text-foreground/85">Suggested action</dt>
          <dd className="text-muted-foreground">{explanation.suggestedAction}</dd>
        </div>
      </dl>
    </div>
  );
}

function FindingCard({
  finding,
  explanation,
  staleExplanation,
}: {
  finding: AnalysisFinding;
  explanation?: AiFindingExplanation;
  staleExplanation: boolean;
}) {
  return (
    <article className="rounded-xl border border-border/70 bg-background/45 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="outline"
          className={cn(
            "h-5 px-2 text-[10px] tracking-[0.08em] uppercase",
            SEVERITY_BADGE_CLASSES[finding.severity],
          )}
        >
          {SEVERITY_LABELS[finding.severity]}
        </Badge>
        <span className="text-[11px] text-muted-foreground">
          {CATEGORY_LABELS[finding.category]}
        </span>
        <span className="ml-auto font-mono text-[10px] text-muted-foreground/80">
          {finding.ruleId}
        </span>
      </div>

      <h5 className="mt-2.5 text-sm font-semibold tracking-tight">{finding.title}</h5>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{finding.description}</p>

      <div className="mt-3 rounded-lg border border-border/60 bg-muted/25 px-3 py-2 text-xs">
        <p className="font-mono break-all text-foreground/80">
          {finding.evidence.path}
          {finding.evidence.line ? `:${finding.evidence.line}` : ""}
        </p>
        {finding.evidence.excerpt ? (
          <p className="mt-1 font-mono text-[11px] leading-5 break-all text-muted-foreground">
            {finding.evidence.excerpt}
          </p>
        ) : null}
      </div>

      {explanation ? (
        <AiExplanationBlock explanation={explanation} stale={staleExplanation} />
      ) : null}
    </article>
  );
}

export function FindingsExplorer({
  findings,
  aiInsights,
}: {
  findings: AnalysisFinding[];
  aiInsights: AiInsightsState;
}) {
  const [grouping, setGrouping] = useState<GroupingMode>("severity");
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [query, setQuery] = useState("");
  const searchId = useId();

  const originalCounts = useMemo(() => getSeverityCounts(findings), [findings]);
  const aiExplanations = useMemo(() => getAiExplanations(aiInsights), [aiInsights]);
  const explanationByFindingId = useMemo(
    () => buildAiExplanationMap(aiExplanations),
    [aiExplanations],
  );
  const inlineExplanationCount = useMemo(
    () => findings.filter((finding) => explanationByFindingId.has(finding.id)).length,
    [findings, explanationByFindingId],
  );
  const isStaleAi = aiInsights.status === "stale";

  const filteredFindings = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return findings.filter((finding) => {
      if (severityFilter !== "all" && finding.severity !== severityFilter) return false;
      if (!normalizedQuery) return true;

      return [
        finding.title,
        finding.description,
        finding.ruleId,
        finding.category,
        CATEGORY_LABELS[finding.category],
        finding.evidence.path,
      ].some((value) => value.toLowerCase().includes(normalizedQuery));
    });
  }, [findings, query, severityFilter]);

  const severityGroups = useMemo(
    () => groupFindingsBySeverity(filteredFindings),
    [filteredFindings],
  );
  const fileGroups = useMemo(() => groupFindingsByFile(filteredFindings), [filteredFindings]);
  const hasActiveFilters = query.trim().length > 0 || severityFilter !== "all";

  function clearFilters() {
    setQuery("");
    setSeverityFilter("all");
  }

  if (findings.length === 0) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ListChecks aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
            <h3 className="font-heading text-base leading-snug font-medium">Matched findings</h3>
          </div>
          <CardDescription>Deterministic findings matched by the current rule set.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="rounded-lg border border-border/70 bg-muted/25 p-4 text-sm leading-6 text-muted-foreground">
            No findings matched the current deterministic rule set. This does not mean the
            repository is free of issues; only the configured rules and retained files were checked.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ListChecks aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
              <h3 className="font-heading text-base leading-snug font-medium">Matched findings</h3>
            </div>
            <CardDescription className="mt-1">
              Every finding includes its stored file path and evidence. Group by severity or by file
              to review the current deterministic result.
            </CardDescription>
          </div>
          <Badge variant="outline" className="h-5 px-2 text-[10px]">
            {formatCount(findings.length, "finding", "findings")}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/20 p-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Group findings by"
              className="inline-flex w-fit rounded-lg border border-border/70 bg-background/60 p-1"
            >
              <button
                type="button"
                aria-pressed={grouping === "severity"}
                onClick={() => setGrouping("severity")}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  grouping === "severity"
                    ? "bg-background text-foreground shadow-sm ring-1 ring-border/70"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <ListChecks aria-hidden="true" className="size-3.5" />
                By severity
              </button>
              <button
                type="button"
                aria-pressed={grouping === "file"}
                onClick={() => setGrouping("file")}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  grouping === "file"
                    ? "bg-background text-foreground shadow-sm ring-1 ring-border/70"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <FileCode2 aria-hidden="true" className="size-3.5" />
                By file
              </button>
            </div>

            <div className="relative w-full lg:max-w-xs">
              <label htmlFor={searchId} className="sr-only">
                Search findings
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search title, path, or rule…"
                className="bg-background/60 pl-8"
              />
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter findings by severity"
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              aria-pressed={severityFilter === "all"}
              onClick={() => setSeverityFilter("all")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                severityFilter === "all"
                  ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:border-cyan-300/25 dark:bg-cyan-300/10 dark:text-cyan-300"
                  : "border-border/70 bg-background/50 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              All
              <span className="font-mono text-[10px] opacity-75">{findings.length}</span>
            </button>
            {SEVERITY_ORDER.map((severity) => (
              <button
                key={severity}
                type="button"
                aria-pressed={severityFilter === severity}
                onClick={() => setSeverityFilter(severity)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  severityFilter === severity
                    ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:border-cyan-300/25 dark:bg-cyan-300/10 dark:text-cyan-300"
                    : "border-border/70 bg-background/50 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {SEVERITY_LABELS[severity]}
                <span className="font-mono text-[10px] opacity-75">{originalCounts[severity]}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <p aria-live="polite">
              Showing {filteredFindings.length} of {findings.length} findings
              {inlineExplanationCount > 0
                ? ` · ${formatCount(inlineExplanationCount, "finding has", "findings have")} an inline AI explanation`
                : ""}
              .
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-md px-1.5 py-0.5 font-medium text-foreground/80 underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                Clear filters
              </button>
            ) : null}
          </div>
        </div>

        {filteredFindings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/80 bg-background/35 p-6 text-center">
            <p className="text-sm font-medium">No findings match these filters.</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Try another severity, a different path, or clear the current search.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={clearFilters}
            >
              Clear filters
            </Button>
          </div>
        ) : grouping === "severity" ? (
          <div className="space-y-5">
            {severityGroups.map((group) => (
              <section key={group.severity} aria-labelledby={`findings-severity-${group.severity}`}>
                <div className="flex items-center gap-2">
                  <h4
                    id={`findings-severity-${group.severity}`}
                    className="text-sm font-semibold tracking-tight"
                  >
                    {group.label} severity
                  </h4>
                  <Badge
                    variant="outline"
                    className={cn("h-5 px-2 text-[10px]", SEVERITY_BADGE_CLASSES[group.severity])}
                  >
                    {formatCount(group.count, "finding", "findings")}
                  </Badge>
                  <span aria-hidden="true" className="h-px flex-1 bg-border/70" />
                </div>
                <ul className="mt-3 space-y-3">
                  {group.findings.map((finding) => (
                    <li key={finding.id}>
                      <FindingCard
                        finding={finding}
                        explanation={explanationByFindingId.get(finding.id)}
                        staleExplanation={isStaleAi}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <div className="space-y-5">
            {fileGroups.map((group, index) => (
              <section key={group.path} aria-labelledby={`findings-file-${index}`}>
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2">
                  <FileCode2
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-cyan-600 dark:text-cyan-300"
                  />
                  <h4
                    id={`findings-file-${index}`}
                    className="min-w-0 flex-1 font-mono text-xs break-all text-foreground/85"
                  >
                    {group.path}
                  </h4>
                  <Badge
                    variant="outline"
                    className={cn(
                      "h-5 px-2 text-[10px]",
                      SEVERITY_BADGE_CLASSES[group.highestSeverity],
                    )}
                  >
                    Highest: {SEVERITY_LABELS[group.highestSeverity]}
                  </Badge>
                  <Badge variant="outline" className="h-5 px-2 text-[10px]">
                    {formatCount(group.count, "finding", "findings")}
                  </Badge>
                </div>
                <ul className="mt-3 space-y-3">
                  {group.findings.map((finding) => (
                    <li key={finding.id}>
                      <FindingCard
                        finding={finding}
                        explanation={explanationByFindingId.get(finding.id)}
                        staleExplanation={isStaleAi}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
