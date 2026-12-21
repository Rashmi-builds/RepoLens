import { Check } from "lucide-react";

import { AnalyzeForm } from "@/components/landing/analyze-form";

const highlights = ["Stack detection", "Quality signals", "Structure map", "AI explanations"];

export function Hero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative isolate overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-24 lg:pt-28 lg:pb-28"
    >
      <div
        aria-hidden="true"
        className="hero-grid pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_75%_60%_at_50%_28%,black,transparent)]"
      />
      <div
        aria-hidden="true"
        className="animate-glow pointer-events-none absolute top-[-22rem] left-1/2 -z-10 h-[44rem] w-[min(80rem,120vw)] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,211,238,0.14),transparent_65%)] blur-2xl dark:bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.22),transparent_65%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-24 right-[-10rem] -z-10 size-[28rem] rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.12),transparent_65%)] blur-2xl dark:bg-[radial-gradient(circle,rgba(139,92,246,0.16),transparent_65%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-44 left-[-12rem] -z-10 size-[26rem] rounded-full bg-[radial-gradient(circle,rgba(34,211,238,0.1),transparent_65%)] blur-2xl dark:bg-[radial-gradient(circle,rgba(34,211,238,0.12),transparent_65%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[7rem] left-1/2 -z-10 hidden size-[50rem] -translate-x-1/2 rounded-full border border-foreground/5 lg:block"
      >
        <div className="absolute inset-16 rounded-full border border-foreground/5" />
        <div className="absolute inset-32 rounded-full border border-foreground/5" />
      </div>

      <div className="mx-auto flex w-full max-w-7xl flex-col items-center px-5 text-center sm:px-8 lg:px-10">
        <div className="animate-rise inline-flex items-center gap-2 rounded-full border border-cyan-600/20 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-medium text-cyan-800 dark:border-cyan-300/20 dark:bg-cyan-300/10 dark:text-cyan-200">
          <span className="relative flex size-1.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-cyan-500 opacity-60 dark:bg-cyan-300" />
            <span className="relative inline-flex size-1.5 rounded-full bg-cyan-500 dark:bg-cyan-300" />
          </span>
          AI-powered repository intelligence
        </div>

        <h1
          id="hero-heading"
          className="animate-rise reveal-delay-1 mt-6 max-w-5xl text-[2.5rem] leading-[1.06] font-semibold tracking-[-0.045em] text-balance sm:text-5xl md:text-6xl lg:text-7xl xl:text-[5.1rem]"
        >
          Understand any repository
          <span className="mt-1.5 block bg-linear-to-r from-cyan-600 via-sky-600 to-violet-600 bg-clip-text pb-1 text-transparent sm:mt-2 dark:from-cyan-300 dark:via-sky-300 dark:to-violet-300">
            in a new light.
          </span>
        </h1>

        <p className="animate-rise reveal-delay-2 mt-6 max-w-2xl text-base leading-7 text-pretty text-muted-foreground sm:text-lg sm:leading-8">
          RepoLens turns any public GitHub repository into a clear, AI-assisted report on its tech
          stack, structure, code quality, and potential issues — in plain language.
        </p>

        <div id="analyze" className="animate-rise reveal-delay-3 mt-9 w-full scroll-mt-28 sm:mt-10">
          <AnalyzeForm />
        </div>

        <div className="animate-rise reveal-delay-4 mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-xs text-muted-foreground sm:text-[13px]">
          {highlights.map((item) => (
            <span key={item} className="inline-flex items-center gap-1.5">
              <Check aria-hidden="true" className="size-3.5 text-cyan-600 dark:text-cyan-300" />
              {item}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
