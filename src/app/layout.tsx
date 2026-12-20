import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { env } from "@/env";
import { cn } from "@/lib/utils";

import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_APP_URL),
  title: {
    default: "RepoLens — AI GitHub Repository Analyzer",
    template: "%s · RepoLens",
  },
  description:
    "RepoLens turns any public GitHub repository into a clear report on its stack, quality, structure, and potential issues.",
  applicationName: "RepoLens",
  keywords: [
    "GitHub repository analyzer",
    "code analysis",
    "AI code review",
    "repository health",
    "tech stack detection",
  ],
};

export const viewport: Viewport = {
  themeColor: "#070b12",
  colorScheme: "dark light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn("dark font-sans", geistSans.variable, geistMono.variable)}>
      <body className="min-h-dvh bg-background text-foreground antialiased">{children}</body>
    </html>
  );
}
