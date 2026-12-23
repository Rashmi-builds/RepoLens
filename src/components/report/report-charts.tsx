import { ListChecks, TriangleAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { formatCount, formatNumber } from "@/lib/report-format";
import {
  clampPercent,
  formatPercent,
  getCategoryBreakdown,
  getRatioPercent,
  getScorePercent,
  getSeverityBreakdown,
} from "@/lib/report-view";
import { cn } from "@/lib/utils";
import type { AnalysisFinding, AnalysisSeverity, LanguageStat } from "@/types/report-analysis";

const SEVERITY_BAR_CLASSES: Record<AnalysisSeverity, string> = {
  high: "bg-rose-500 dark:bg-rose-400",
  medium: "bg-amber-500 dark:bg-amber-400",
  low: "bg-cyan-500 dark:bg-cyan-400",
  info: "bg-slate-400 dark:bg-slate-500",
};

export function ScoreRing({ value, max }: { value: number; max: number }) {
  const percent = getScorePercent(value, max) ?? 0;

  return (
    <div
      role="img"
      aria-label={`Rule-based snapshot score: ${value} out of ${max}`}
      className="relative flex size-28 shrink-0 items-center justify-center"
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" className="size-full -rotate-90">
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          className="text-muted"
        />
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          stroke="var(--chart-1)"
          strokeWidth="8"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${percent} 100`}
        />
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center"
      >
        <span className="text-2xl leading-none font-semibold tracking-[-0.04em]">
          {formatNumber(value)}
        </span>
        <span className="mt-1 text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
          of {max}
        </span>
      </span>
    </div>
  );
}

export function CoverageMeter({
  analyzedSourceFiles,
  retainedSourceFiles,
}: {
  analyzedSourceFiles: number;
  retainedSourceFiles: number;
}) {
  const percent = getRatioPercent(analyzedSourceFiles, retainedSourceFiles);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-[11px]">
        <span className="text-muted-foreground">Retained source coverage</span>
        <span className="font-mono text-foreground/80">{formatPercent(percent)}</span>
      </div>
      {percent === null ? (
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          No retained source files to compare.
        </p>
      ) : (
        <div
          role="img"
          aria-label={`${analyzedSourceFiles} of ${retainedSourceFiles} retained source files analyzed`}
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${percent}%`, backgroundColor: "var(--chart-1)" }}
          />
        </div>
      )}
    </div>
  );
}

export function SeverityDistributionChart({ findings }: { findings: AnalysisFinding[] }) {
  const breakdown = getSeverityBreakdown(findings);
  const nonZero = breakdown.filter((item) => item.count > 0);
  const accessibleSummary = breakdown.map((item) => `${item.label}: ${item.count}`).join(", ");
  const total = findings.length;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TriangleAlert aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
            <h3 className="font-heading text-base leading-snug font-medium">
              Findings by severity
            </h3>
          </div>
          <Badge variant="outline" className="h-5 px-2 text-[10px]">
            {formatCount(total, "finding", "findings")}
          </Badge>
        </div>
        <CardDescription>Counts derived from stored deterministic findings.</CardDescription>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="rounded-lg border border-border/70 bg-muted/25 p-4 text-sm leading-6 text-muted-foreground">
            No deterministic findings were matched, so there is no severity distribution to chart.
          </p>
        ) : (
          <>
            <div
              role="img"
              aria-label={`Finding severity distribution. ${accessibleSummary}.`}
              className="flex h-2.5 overflow-hidden rounded-full bg-muted ring-1 ring-border/50"
            >
              {nonZero.map((item) => (
                <span
                  key={item.severity}
                  className={cn("h-full", SEVERITY_BAR_CLASSES[item.severity])}
                  style={{ width: `${clampPercent(item.percent)}%` }}
                />
              ))}
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {breakdown.map((item) => (
                <li
                  key={item.severity}
                  className="rounded-lg border border-border/60 bg-background/40 px-2.5 py-2"
                >
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span
                      aria-hidden="true"
                      className={cn("size-1.5 rounded-full", SEVERITY_BAR_CLASSES[item.severity])}
                    />
                    <span>{item.label}</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-foreground/85">
                    {item.count}
                    <span className="text-muted-foreground"> · {formatPercent(item.percent)}</span>
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function CategoryDistributionChart({ findings }: { findings: AnalysisFinding[] }) {
  const breakdown = getCategoryBreakdown(findings);
  const total = findings.length;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />
            <h3 className="font-heading text-base leading-snug font-medium">
              Findings by category
            </h3>
          </div>
          <Badge variant="outline" className="h-5 px-2 text-[10px]">
            {formatCount(total, "finding", "findings")}
          </Badge>
        </div>
        <CardDescription>
          Rule categories represented in the current deterministic result.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="rounded-lg border border-border/70 bg-muted/25 p-4 text-sm leading-6 text-muted-foreground">
            No deterministic findings were matched, so there is no category breakdown to chart.
          </p>
        ) : (
          <ul className="space-y-3">
            {breakdown.map((item) => (
              <li key={item.category}>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium">{item.label}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {formatCount(item.count, "finding", "findings")} ·{" "}
                    {formatPercent(item.sharePercent)}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${clampPercent(item.barPercent)}%`,
                      backgroundColor: "var(--chart-2)",
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function LanguageDistributionBar({ languages }: { languages: LanguageStat[] }) {
  if (languages.length === 0) return null;

  const summary = languages.map((language) => `${language.name} ${language.percent}%`).join(", ");

  return (
    <div
      role="img"
      aria-label={`Language distribution by file size: ${summary}`}
      className="flex h-2.5 overflow-hidden rounded-full bg-muted ring-1 ring-border/50"
    >
      {languages.map((language, index) => (
        <span
          key={language.name}
          style={{
            width: `${clampPercent(language.percent)}%`,
            backgroundColor: `var(--chart-${(index % 5) + 1})`,
          }}
        />
      ))}
    </div>
  );
}
