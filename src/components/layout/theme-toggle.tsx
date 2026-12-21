"use client";

import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import { THEME_COLORS, THEME_STORAGE_KEY, type Theme } from "@/lib/theme";

export function ThemeToggle() {
  function handleToggle() {
    const root = document.documentElement;
    const nextTheme: Theme = root.classList.contains("dark") ? "light" : "dark";
    const isDark = nextTheme === "dark";

    root.classList.toggle("dark", isDark);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", THEME_COLORS[nextTheme]);

    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Storage may be unavailable in private or restricted browser contexts.
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={handleToggle}
      title="Toggle color theme"
      className="size-9 rounded-xl border border-transparent text-muted-foreground hover:border-border hover:bg-muted/70 hover:text-foreground"
    >
      <Sun aria-hidden="true" className="hidden size-4 dark:block" />
      <Moon aria-hidden="true" className="size-4 dark:hidden" />
      <span className="sr-only dark:hidden">Switch to dark theme</span>
      <span className="sr-only hidden dark:inline">Switch to light theme</span>
    </Button>
  );
}
