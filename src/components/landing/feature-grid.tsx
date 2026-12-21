import { Layers, ScanSearch, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";

import { SectionHeading } from "@/components/shared/section-heading";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Accent = "cyan" | "emerald" | "sky" | "violet";

type Feature = {
  title: string;
  description: string;
  icon: LucideIcon;
  tags: string[];
  accent: Accent;
};

const features: Feature[] = [
  {
    title: "Repository Analysis",
    description:
      "Understand how a project is organized, what it does, and where the important pieces live — without cloning a thing.",
    icon: ScanSearch,
    tags: ["Architecture", "Dependencies"],
    accent: "cyan",
  },
  {
    title: "Code Quality",
    description:
      "Spot complexity hotspots, risky patterns, and maintainability issues before they turn into bugs or slowdowns.",
    icon: ShieldCheck,
    tags: ["Complexity", "Maintainability"],
    accent: "emerald",
  },
  {
    title: "Tech Stack Detection",
    description:
      "Identify languages, frameworks, and tooling from the actual repository files, not guesses from a file extension.",
    icon: Layers,
    tags: ["Languages", "Frameworks"],
    accent: "sky",
  },
  {
    title: "AI Insights",
    description:
      "Get plain-language explanations of architecture and priorities, with every insight tied back to real code.",
    icon: Sparkles,
    tags: ["Explanations", "Next steps"],
    accent: "violet",
  },
];

const accentStyles: Record<Accent, { icon: string; line: string; glow: string }> = {
  cyan: {
    icon: "border-cyan-500/20 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300",
    line: "via-cyan-400/70",
    glow: "bg-cyan-500/10",
  },
  emerald: {
    icon: "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
    line: "via-emerald-400/70",
    glow: "bg-emerald-500/10",
  },
  sky: {
    icon: "border-sky-500/20 bg-sky-500/10 text-sky-600 dark:text-sky-300",
    line: "via-sky-400/70",
    glow: "bg-sky-500/10",
  },
  violet: {
    icon: "border-violet-500/20 bg-violet-500/10 text-violet-600 dark:text-violet-300",
    line: "via-violet-400/70",
    glow: "bg-violet-500/10",
  },
};

export function FeatureGrid() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="relative scroll-mt-24 py-20 sm:py-24 lg:py-28"
    >
      <div className="mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          id="features-title"
          eyebrow="What you get"
          title="A complete read on your codebase"
          description="Four focused lenses that turn a public GitHub repository into something you can understand, evaluate, and act on."
        />

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4">
          {features.map((feature, index) => {
            const Icon = feature.icon;
            const accent = accentStyles[feature.accent];

            return (
              <Card
                key={feature.title}
                className="group relative h-full gap-0 overflow-hidden rounded-2xl bg-card/65 py-0 ring-1 ring-foreground/10 transition-all duration-300 [--card-spacing:1.5rem] hover:-translate-y-1 hover:bg-card hover:shadow-[0_28px_70px_-38px_rgba(8,47,73,0.55)] hover:ring-foreground/20 dark:bg-card/55 dark:hover:bg-card/80"
              >
                <div
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent to-transparent",
                    accent.line,
                  )}
                />
                <div
                  aria-hidden="true"
                  className={cn(
                    "absolute -top-16 -right-16 size-36 rounded-full opacity-70 blur-3xl transition-opacity duration-500 group-hover:opacity-100",
                    accent.glow,
                  )}
                />

                <CardHeader className="gap-4 pt-6">
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={cn(
                        "inline-flex size-11 items-center justify-center rounded-xl border",
                        accent.icon,
                      )}
                    >
                      <Icon aria-hidden="true" className="size-5" />
                    </span>
                    <span
                      aria-hidden="true"
                      className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground/60"
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-[17px] font-semibold tracking-[-0.02em]">
                      {feature.title}
                    </h3>
                    <CardDescription className="text-sm leading-6">
                      {feature.description}
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent className="mt-auto pt-5 pb-6">
                  <div className="flex flex-wrap gap-1.5 border-t border-border/60 pt-4">
                    {feature.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-border/60 bg-background/50 px-2 py-0.5 font-mono text-[10px] tracking-wide text-muted-foreground"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
