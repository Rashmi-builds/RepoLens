import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";

import { getEnv } from "@/env";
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
  metadataBase: new URL(getEnv().NEXT_PUBLIC_APP_URL),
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

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang="en"
      className={cn("dark font-sans", geistSans.variable, geistMono.variable)}
      suppressHydrationWarning
    >
      <head>
        {/* Runs before first paint so a saved light theme never flashes dark. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme-init.js" nonce={nonce} />
      </head>
      <body className="min-h-dvh bg-background text-foreground antialiased">{children}</body>
    </html>
  );
}
