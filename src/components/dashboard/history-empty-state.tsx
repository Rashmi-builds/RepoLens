import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

type EmptyStateAction = {
  label: string;
  href: string;
};

export function HistoryEmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border/80 bg-muted/20 px-5 py-12 text-center sm:px-8">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border/70 bg-background/70 text-muted-foreground">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <h2 className="mt-4 text-xl font-semibold tracking-[-0.03em]">{title}</h2>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">{description}</p>
      {action || secondaryAction ? (
        <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
          {action ? (
            <Button asChild>
              <Link href={action.href}>{action.label}</Link>
            </Button>
          ) : null}
          {secondaryAction ? (
            <Button asChild variant="outline">
              <Link href={secondaryAction.href}>{secondaryAction.label}</Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
