import Link from "next/link";
import type { ReactNode } from "react";
import { SkipLink } from "@/components/ui/SkipLink";
import { MockRibbon } from "./MockRibbon";
import { Wordmark } from "./Wordmark";

export interface GuestShellProps {
  children: ReactNode;
}

/**
 * Frame for guest screens (/book, /r/[token], /w/[token]): phone-first centred
 * column (max 560px), text wordmark, demo ribbon, quiet footer.
 */
export function GuestShell({ children }: GuestShellProps) {
  return (
    <div data-mode="guest" className="flex min-h-dvh flex-col bg-bg">
      <SkipLink />
      <MockRibbon>Demo &middot; no real booking or payment</MockRibbon>
      <header className="material-bar hairline-b sticky top-0 z-30">
        <div className="mx-auto flex min-h-[52px] w-full max-w-[560px] items-center justify-between px-4">
          <Wordmark size="sm" href="/book" />
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-[560px] flex-1 flex-col px-4 pb-10 pt-6 outline-none"
      >
        {children}
      </main>
      <footer className="mx-auto w-full max-w-[560px] px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-4 text-center text-footnote text-label-2">
        <p>Shijiri Reservations &middot; demo build with mock data.</p>
        <p className="mt-1">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center px-2 font-medium text-accent-text underline-offset-2 hover:underline"
          >
            Demo home
          </Link>
        </p>
      </footer>
    </div>
  );
}
