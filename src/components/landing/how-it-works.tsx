import { FileSearch, Link2, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";

import { SectionHeading } from "@/components/shared/section-heading";
import { cn } from "@/lib/utils";

type Step = {
  title: string;
  description: string;
  icon: LucideIcon;
  iconClassName: string;
};

const steps: Step[] = [
  {
    title: "Paste a GitHub URL",
    description: "Drop in any public repository link. No installs, tokens, or setup required.",
    icon: Link2,
    iconClassName: "border-cyan-500/20 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300",
  },
  {
    title: "RepoLens reads the code",
    description:
      "Structure, stack, dependencies, and quality signals are analyzed deterministically first.",
    icon: FileSearch,
    iconClassName: "border-sky-500/20 bg-sky-500/10 text-sky-600 dark:text-sky-300",
  },
  {
    title: "Explore a clear report",
    description:
      "See scores, structure, and AI explanations written in plain language and tied to real code.",
    icon: Sparkles,
    iconClassName: "border-violet-500/20 bg-violet-500/10 text-violet-600 dark:text-violet-300",
  },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-title"
      className="relative scroll-mt-24 py-20 sm:py-24 lg:py-28"
    >
      <div className="mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          id="how-it-works-title"
          eyebrow="How it works"
          title="From repository URL to clear report"
          description="Three straightforward steps. No cloning, no configuration, no guesswork."
        />

        <div className="relative mt-12 overflow-hidden rounded-3xl border border-border/70 bg-card/55 backdrop-blur-sm lg:mt-14">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-cyan-400/50 to-transparent"
          />

          <ol className="grid divide-y divide-border/70 md:grid-cols-3 md:divide-x md:divide-y-0">
            {steps.map((step, index) => {
              const Icon = step.icon;

              return (
                <li
                  key={step.title}
                  className="group relative p-6 transition-colors duration-300 hover:bg-muted/25 sm:p-8"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={cn(
                        "inline-flex size-12 items-center justify-center rounded-2xl border transition-transform duration-300 group-hover:scale-105",
                        step.iconClassName,
                      )}
                    >
                      <Icon aria-hidden="true" className="size-5" />
                    </span>
                    <span className="font-mono text-[11px] tracking-[0.2em] text-muted-foreground/70">
                      STEP 0{index + 1}
                    </span>
                  </div>

                  <h3 className="mt-6 text-lg font-semibold tracking-[-0.02em]">{step.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.description}</p>
                </li>
              );
            })}
          </ol>
        </div>

        <p className="mx-auto mt-6 flex max-w-2xl items-start justify-center gap-2 text-center text-xs leading-5 text-muted-foreground sm:items-center">
          <ShieldCheck
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-cyan-600 sm:mt-0 dark:text-cyan-300"
          />
          <span>
            Deterministic checks come first. AI explanations stay grounded in the files they
            describe.
          </span>
        </p>
      </div>
    </section>
  );
}
