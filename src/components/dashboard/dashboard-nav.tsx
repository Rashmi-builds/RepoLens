import Link from "next/link";
import { History, LayoutDashboard } from "lucide-react";

import { cn } from "@/lib/utils";

const navigation = [
  { id: "overview", label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { id: "history", label: "Analysis history", href: "/dashboard/history", icon: History },
] as const;

export function DashboardNav({ active }: { active: "overview" | "history" }) {
  return (
    <nav
      aria-label="Dashboard"
      className="mt-6 flex flex-wrap items-center gap-2 border-y border-border/70 py-3"
    >
      {navigation.map((item) => {
        const Icon = item.icon;
        const isActive = active === item.id;

        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              isActive
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
