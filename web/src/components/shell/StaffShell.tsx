import type { ReactNode } from "react";
import { SkipLink } from "@/components/ui/SkipLink";
import { DemoClockChip, OpsTicker } from "@/features/ops";
import { LocationSwitcherConnected } from "./LocationSwitcherConnected";
import { MockRibbon } from "./MockRibbon";
import { SidebarNav, TabBarNav } from "./StaffNav";
import { ThemeScope, ThemeToggle } from "./ThemeScope";
import { Wordmark } from "./Wordmark";

export interface StaffShellProps {
  children: ReactNode;
}

/**
 * Frame for staff screens (/host, /admin, /ops).
 *  - >= 1180px: sticky sidebar (wordmark, location, nav, demo clock).
 *  - <  1180px: the same element becomes a compact top bar, plus a bottom tab bar.
 * LocationSwitcherConnected, DemoClockChip and OpsTicker are each mounted ONCE.
 * Pages render <PageHeader> + <PageBody> inside; <main id="main"> is provided.
 */
export function StaffShell({ children }: StaffShellProps) {
  return (
    <ThemeScope mode="operate" className="flex min-h-dvh flex-col bg-bg-grouped text-text-primary">
      <SkipLink />
      <OpsTicker />
      <MockRibbon />

      <div className="flex min-h-0 flex-1 flex-col side:flex-row">
        <div
          data-shell="staff-bar"
          className={
            "material-bar hairline-b sticky top-0 z-30 flex min-h-[52px] shrink-0 items-center gap-2 px-3 " +
            "side:hairline-r side:h-dvh side:w-[var(--sidebar-w)] side:flex-col side:items-stretch side:gap-5 side:overflow-y-auto side:px-3 side:pb-4 side:pt-4"
          }
        >
          <div className="shrink-0 side:px-2">
            {/* cn() does not merge conflicting utilities, so hide via wrappers */}
            <span className="side:hidden">
              <Wordmark size="sm" product="" />
            </span>
            <span className="hidden side:inline">
              <Wordmark />
            </span>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 side:flex-none side:justify-start">
            <LocationSwitcherConnected />
          </div>
          <div className="hidden side:block">
            <SidebarNav />
          </div>
          <div className="flex shrink-0 items-center gap-1 empty:hidden side:mt-auto side:px-1">
            <DemoClockChip />
            <ThemeToggle />
          </div>
        </div>

        <main
          id="main"
          tabIndex={-1}
          className="flex min-w-0 flex-1 flex-col pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+16px)] outline-none side:pb-8"
        >
          {children}
        </main>
      </div>

      <TabBarNav />
    </ThemeScope>
  );
}
