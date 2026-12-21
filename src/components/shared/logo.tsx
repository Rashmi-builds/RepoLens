import type { SVGProps } from "react";
import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

export const REPOSITORY_URL = "https://github.com/Rashmi-builds/RepoLens";

type BrandProps = {
  className?: string;
  priority?: boolean;
};

export function BrandMark({ className, priority = false }: BrandProps) {
  return (
    <Image
      src="/brand/mark.svg"
      alt=""
      width={40}
      height={40}
      priority={priority}
      className={cn(
        "size-9 shrink-0 rounded-xl ring-1 ring-black/10 dark:ring-white/10",
        className,
      )}
    />
  );
}

export function Logo({ className, priority = false }: BrandProps) {
  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      <BrandMark
        priority={priority}
        className="transition-transform duration-300 group-hover:scale-105"
      />
      <span className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">RepoLens</span>
    </Link>
  );
}

export function GitHubIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.36-3.88-1.36-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}
