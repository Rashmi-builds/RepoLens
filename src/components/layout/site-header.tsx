"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";

import { ThemeToggle } from "@/components/layout/theme-toggle";
import { GitHubIcon, Logo, REPOSITORY_URL } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";

const navigation = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Features", href: "/#features" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "Preview", href: "/#preview" },
];

export function SiteHeader() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMenuOpen]);

  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-5 sm:px-8 lg:h-[68px] lg:px-10">
        <Logo priority />

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-1.5">
          <a
            href={REPOSITORY_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="View RepoLens on GitHub (opens in a new tab)"
            className="hidden size-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:inline-flex"
          >
            <GitHubIcon className="size-4" />
          </a>

          <ThemeToggle />

          <Button
            asChild
            size="sm"
            className="ml-1 hidden h-9 rounded-xl bg-foreground px-3.5 text-background hover:bg-foreground/85 sm:inline-flex"
          >
            <Link href="/#preview">View demo</Link>
          </Button>

          <Button
            ref={menuButtonRef}
            type="button"
            variant="ghost"
            size="icon"
            aria-expanded={isMenuOpen}
            aria-controls="mobile-navigation"
            aria-label={isMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setIsMenuOpen((open) => !open)}
            className="size-9 rounded-xl text-muted-foreground hover:bg-muted/70 hover:text-foreground md:hidden"
          >
            {isMenuOpen ? (
              <X aria-hidden="true" className="size-4.5" />
            ) : (
              <Menu aria-hidden="true" className="size-4.5" />
            )}
          </Button>
        </div>
      </div>

      {isMenuOpen ? (
        <div
          id="mobile-navigation"
          className="animate-menu-in absolute inset-x-0 top-full border-b border-border/70 bg-background shadow-2xl shadow-black/20 md:hidden"
        >
          <nav
            aria-label="Mobile"
            className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-5 py-4 sm:px-8"
          >
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsMenuOpen(false)}
                className="flex h-11 items-center rounded-xl px-3 text-[15px] font-medium text-foreground/85 transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {item.label}
              </Link>
            ))}
            <div className="my-2 h-px bg-border/70" />
            <a
              href={REPOSITORY_URL}
              target="_blank"
              rel="noreferrer"
              onClick={() => setIsMenuOpen(false)}
              className="flex h-11 items-center gap-2.5 rounded-xl px-3 text-[15px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <GitHubIcon className="size-4" />
              GitHub repository
            </a>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
