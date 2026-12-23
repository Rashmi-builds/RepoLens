import {
  CheckCircle2,
  Clock3,
  Database,
  Gauge,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import type { DashboardSummaryDto } from "@/types/history";

type SummaryCard = {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  iconClassName: string;
};

export function DashboardSummary({ summary }: { summary: DashboardSummaryDto }) {
  const cards: SummaryCard[] = [
    {
      label: "Total reports",
      value: summary.totalReports,
      hint: "Stored analyses for this browser session",
      icon: Database,
      iconClassName: "text-cyan-600 dark:text-cyan-300",
    },
    {
      label: "Ingestion completed",
      value: summary.ingestionCompleted,
      hint: "Repository snapshots saved successfully",
      icon: CheckCircle2,
      iconClassName: "text-emerald-600 dark:text-emerald-300",
    },
    {
      label: "Analyses completed",
      value: summary.analysesCompleted,
      hint: "Reports with a completed deterministic result",
      icon: Gauge,
      iconClassName: "text-violet-600 dark:text-violet-300",
    },
    {
      label: "In progress",
      value: summary.inProgress,
      hint: "Queued or currently processing",
      icon: Clock3,
      iconClassName: "text-amber-600 dark:text-amber-300",
    },
    {
      label: "Ingestion failed",
      value: summary.ingestionFailed,
      hint: "Ingestion runs that ended with an error",
      icon: TriangleAlert,
      iconClassName: "text-rose-600 dark:text-rose-300",
    },
  ];

  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((card) => {
        const Icon = card.icon;

        return (
          <div
            key={card.label}
            className="rounded-xl border border-border/70 bg-card/70 p-4 shadow-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                {card.label}
              </dt>
              <Icon aria-hidden="true" className={`size-4 shrink-0 ${card.iconClassName}`} />
            </div>
            <dd className="mt-2 text-2xl font-semibold tracking-tight">
              {card.value.toLocaleString("en-US")}
            </dd>
            <dd className="mt-1 text-xs leading-5 text-muted-foreground">{card.hint}</dd>
          </div>
        );
      })}
    </dl>
  );
}
