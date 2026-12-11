import Link from "next/link";
import type { ReactNode } from "react";
import { SkipLink } from "@/components/ui/SkipLink";
import { MockRibbon } from "./MockRibbon";
import { BrandMark } from "./BrandMark";
import { ThemeScope } from "./ThemeScope";

export interface GuestShellProps {
  children: ReactNode;
}

/**
 * Frame for guest screens (/book, /r/[token], /w/[token]): phone-first centred
 * column (max 560px), text wordmark, demo ribbon, quiet footer.
 */
export function GuestShell({ children }: GuestShellProps) {
  return (
    <ThemeScope mode="guest" className="flex min-h-dvh flex-col bg-bg text-text-primary">
      <SkipLink />
      <MockRibbon>Demo &middot; no real booking or payment</MockRibbon>
      <header className="material-bar hairline-b sticky top-0 z-30">
        <div className="mx-auto flex min-h-[var(--nav-h)] w-full max-w-[var(--guest-column)] items-center justify-center px-5 md:px-8">
          <Link
            href="/book"
            aria-label="Shijiri: start a booking"
            className="inline-flex min-h-11 items-center rounded-sm px-2"
          >
            <BrandMark />
          </Link>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-[var(--guest-column)] flex-1 flex-col px-5 pb-10 pt-6 outline-none md:px-8"
      >
        {children}
      </main>
      <footer className="mx-auto w-full max-w-[var(--guest-column)] px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-4 text-center text-footnote text-text-secondary md:px-8">
        <p>Shijiri Reservations &middot; demo build with mock data.</p>
        <p className="mt-1">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center px-2 font-medium text-accent underline-offset-2 hover:underline"
          >
            Demo home
          </Link>
        </p>
      </footer>
    </ThemeScope>
  );
}
