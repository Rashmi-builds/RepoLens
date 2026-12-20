import Image from "next/image";
import { Check, CircleDot, GitBranch, Layers, ShieldCheck, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

const foundationItems = [
  { label: "Next.js 16 · App Router", detail: "React 19 + Server Components" },
  { label: "TypeScript strict", detail: "noUncheckedIndexedAccess enabled" },
  { label: "Tailwind CSS v4", detail: "CSS-first tokens + PostCSS" },
  { label: "shadcn/ui · Radix", detail: "Nova preset · neutral palette" },
  { label: "Zod env validation", detail: "Optional server vars until needed" },
  { label: "CI · GitHub Actions", detail: "format, lint, typecheck, build" },
];

export default function Home() {
  return (
    <main className="relative isolate overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(139,92,246,0.12),transparent_50%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.045)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)] [background-size:48px_48px]"
      />

      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-5 py-6 sm:px-8">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Image src="/brand/mark.svg" alt="RepoLens" width={36} height={36} priority />
            <div>
              <p className="text-base leading-none font-semibold tracking-tight">RepoLens</p>
              <p className="mt-1 text-xs text-muted-foreground">Repository intelligence</p>
            </div>
          </div>
          <Badge variant="outline" className="h-6 gap-1.5 px-2.5">
            <CircleDot className="size-3 text-cyan-400" />
            Stage 0 · Foundation
          </Badge>
        </header>

        <section className="flex flex-1 flex-col items-center justify-center py-16 text-center sm:py-20">
          <Badge variant="secondary" className="mb-5 gap-1.5">
            <Sparkles className="size-3 text-cyan-300" />
            Foundation online
          </Badge>
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Repository intelligence,{" "}
            <span className="bg-linear-to-r from-cyan-300 via-sky-400 to-violet-400 bg-clip-text text-transparent">
              coming into focus.
            </span>
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-pretty text-muted-foreground sm:text-lg">
            RepoLens turns any public GitHub repository into a clear report on its stack, code
            quality, structure, and potential issues. The foundation is ready — analysis and AI
            insights arrive in the next stages.
          </p>

          <div className="mt-8 flex w-full max-w-xl flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <GitBranch className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                disabled
                aria-label="GitHub repository URL — enabled in Stage 2"
                placeholder="https://github.com/owner/repository"
                className="h-11 pl-10 text-sm"
              />
            </div>
            <Button size="lg" disabled className="h-11 px-5">
              Analyze repository
              <Sparkles data-icon="inline-end" />
            </Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Analysis input is intentionally disabled during Stage 0.
          </p>
        </section>

        <section className="grid gap-4 pb-10 lg:grid-cols-[1.35fr_1fr]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Layers className="size-4 text-cyan-400" />
                Stage 0 foundation checklist
              </CardTitle>
              <CardDescription>
                Scaffold, tooling, and quality gates verified before feature work begins.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2.5 sm:grid-cols-2">
              {foundationItems.map((item) => (
                <div
                  key={item.label}
                  className="flex items-start gap-3 rounded-lg border border-border/70 bg-background/40 p-3"
                >
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-cyan-400/15 text-cyan-300">
                    <Check className="size-3" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{item.detail}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-violet-400" />
                Architecture boundary
              </CardTitle>
              <CardDescription>
                Frontend and backend stay cleanly separated from day one.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <pre className="overflow-x-auto rounded-lg border border-border/70 bg-background/50 p-3 font-mono text-xs leading-6 text-muted-foreground">
                <code>{`src/app         → UI + routes
src/components  → design system
src/server      → backend domain
src/lib         → shared utilities`}</code>
              </pre>
              <div className="space-y-2" aria-hidden>
                <Skeleton className="h-3 w-4/5" />
                <Skeleton className="h-3 w-3/5" />
                <Skeleton className="h-3 w-2/5" />
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                Skeleton placeholders preview loading states that will be wired into reports later.
              </p>
            </CardContent>
          </Card>
        </section>

        <footer className="flex flex-col items-center justify-between gap-2 border-t border-border/60 py-6 text-xs text-muted-foreground sm:flex-row">
          <span>RepoLens · Stage 0 Foundation</span>
          <span className="font-mono">Next.js 16.5 · React 19 · Tailwind v4</span>
        </footer>
      </div>
    </main>
  );
}
