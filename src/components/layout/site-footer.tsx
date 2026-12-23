import Link from "next/link";

import { BrandMark, REPOSITORY_URL } from "@/components/shared/logo";
import { Badge } from "@/components/ui/badge";

type FooterLink = {
  label: string;
  href: string;
  external?: boolean;
};

const linkGroups: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Analysis history", href: "/dashboard/history" },
      { label: "Features", href: "/#features" },
      { label: "How it works", href: "/#how-it-works" },
      { label: "Report preview", href: "/#preview" },
    ],
  },
  {
    title: "Project",
    links: [
      { label: "GitHub repository", href: REPOSITORY_URL, external: true },
      { label: "Report an issue", href: `${REPOSITORY_URL}/issues`, external: true },
      { label: "README", href: `${REPOSITORY_URL}#readme`, external: true },
    ],
  },
];

const linkClassName =
  "rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function SiteFooter() {
  return (
    <footer className="relative mt-6 border-t border-border/70 bg-background/60">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-px max-w-3xl bg-linear-to-r from-transparent via-cyan-400/50 to-transparent"
      />
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[1.5fr_1fr_1fr] lg:gap-16 lg:px-10 lg:py-16">
        <div className="max-w-sm">
          <Link
            href="/#top"
            className="inline-flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <BrandMark />
            <span className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
              RepoLens
            </span>
          </Link>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            AI-assisted repository intelligence for developers who want clarity before they dive
            into the code.
          </p>
          <Badge
            variant="outline"
            className="mt-5 h-6 gap-1.5 border-border/80 px-2.5 text-muted-foreground"
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
            Stage 6 · Dashboard &amp; history
          </Badge>
        </div>

        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 lg:col-span-2 lg:grid-cols-2">
          {linkGroups.map((group) => (
            <div key={group.title}>
              <h2 className="text-xs font-semibold tracking-[0.14em] text-foreground uppercase">
                {group.title}
              </h2>
              <ul className="mt-4 space-y-3">
                {group.links.map((link) => (
                  <li key={link.label}>
                    {link.external ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noreferrer"
                        className={linkClassName}
                      >
                        {link.label}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    ) : (
                      <Link href={link.href} className={linkClassName}>
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-border/60">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-5 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
          <p>© 2026 RepoLens. Built for developers.</p>
          <p className="font-mono text-[11px]">Next.js 16 · React 19 · Tailwind CSS v4</p>
        </div>
      </div>
    </footer>
  );
}
