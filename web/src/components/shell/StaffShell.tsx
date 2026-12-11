import type { ReactNode } from "react";
import { SkipLink } from "@/components/ui/SkipLink";
import { DemoClockChip, OpsTicker } from "@/features/ops";
import { LocationSwitcherConnected } from "./LocationSwitcherConnected";
import { MockRibbon } from "./MockRibbon";
import { SidebarNav, TabBarNav, TopBarNav } from "./StaffNav";
import { ThemeScope, ThemeToggle } from "./ThemeScope";
import { Wordmark } from "./Wordmark";

/**
 * "sidebar" (default; /admin, /ops): sticky sidebar at >= 1180px, top bar + bottom tab bar below.
 * "bar" (/host): the top bar at EVERY width so the floor gets the full width
 *   (docs/design/host-admin.md 1.1); navigation moves into the bar at >= 1180px,
 *   bottom tab bar below that.
 */
export type StaffShellLayout = "sidebar" | "bar";

export interface StaffShellProps {
  children: ReactNode;
  layout?: StaffShellLayout;
}

/**
 * Frame for staff screens (/host, /admin, /ops).
 * LocationSwitcherConnected, DemoClockChip and OpsTicker are each mounted ONCE.
 * Pages render inside <main id="main">, which is provided here.
 */
export function StaffShell({ children, layout = "sidebar" }: StaffShellProps) {
  const sidebar = layout === "sidebar";
  return (
    // Sidebar layout at >= 1180px: ribbon + shell share ONE 100dvh column (ribbon
    // shrink-0, shell flex-1 min-h-0) and <main> is the (positioned) scroll
    // container, so sr-only / absolute descendants stay inside it, the
    // document never scrolls and the sidebar foot (clock chip) is always visible.
    // Below 1180px, and for layout="bar" (/host), the document scrolls as before.
    <ThemeScope
      mode="operate"
      className={
        "flex min-h-dvh flex-col bg-bg-grouped text-text-primary" +
        (sidebar ? " side:h-dvh side:overflow-hidden" : "")
      }
    >
      <SkipLink />
      <OpsTicker />
      <MockRibbon />

      <div className={"flex min-h-0 flex-1 flex-col" + (sidebar ? " side:flex-row" : "")} data-shell-layout={layout}>
        <header
          data-shell="staff-bar"
          className={
            "material-bar hairline-b sticky top-0 z-30 flex min-h-[52px] shrink-0 items-center gap-2 px-3 " +
            (sidebar
              ? "side:hairline-r side:static side:w-[var(--sidebar-w)] side:flex-col side:items-stretch side:gap-5 side:overflow-y-auto side:px-3 side:pb-4 side:pt-4"
              : "side:min-h-[var(--nav-h)] side:gap-3 side:px-4")
          }
        >
          <div className={"shrink-0" + (sidebar ? " side:px-2" : "")}>
            {/* cn() does not merge conflicting utilities, so hide via wrappers */}
            <span className="side:hidden">
              <Wordmark size="sm" product="" />
            </span>
            <span className="hidden side:inline">{sidebar ? <Wordmark /> : <Wordmark size="sm" product="" />}</span>
          </div>
          {sidebar ? (
            <>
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
            </>
          ) : (
            <>
              <div className="flex min-w-0 flex-1 items-center justify-end gap-2 side:flex-none side:justify-start">
                <LocationSwitcherConnected />
              </div>
              <div className="hidden min-w-0 flex-1 justify-center side:flex">
                <TopBarNav />
              </div>
              <div className="flex shrink-0 items-center gap-1 empty:hidden">
                <DemoClockChip />
                <ThemeToggle />
              </div>
            </>
          )}
        </header>

        <main
          id="main"
          tabIndex={-1}
          className={
            "flex min-w-0 flex-1 flex-col pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+16px)] outline-none side:pb-8" +
            (sidebar ? " side:relative side:min-h-0 side:overflow-y-auto side:overscroll-contain" : "")
          }
        >
          {children}
        </main>
      </div>

      <TabBarNav />
    </ThemeScope>
  );
}
