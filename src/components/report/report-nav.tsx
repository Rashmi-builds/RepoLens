import type { LucideIcon } from "lucide-react";

export type ReportNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export function ReportNav({ items }: { items: ReportNavItem[] }) {
  return (
    <nav
      aria-label="Report sections"
      className="sticky top-16 z-30 -mx-5 mt-6 border-y border-border/70 bg-background/85 px-5 py-2 backdrop-blur-xl sm:-mx-8 sm:px-8 lg:top-[68px] lg:-mx-10 lg:px-10"
    >
      <ul className="-mx-1 flex [scrollbar-width:none] items-center gap-1 overflow-x-auto px-1 py-0.5 [&::-webkit-scrollbar]:hidden">
        {items.map((item) => {
          const Icon = item.icon;

          return (
            <li key={item.href} className="shrink-0">
              <a
                href={item.href}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <Icon aria-hidden="true" className="size-3.5" />
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
