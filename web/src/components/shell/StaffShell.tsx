import type { ReactNode } from "react";
import { SkipLink } from "@/components/ui/SkipLink";
import { DemoClockChip, OpsTicker } from "@/features/ops";
import { LocationSwitcherConnected } from "./LocationSwitcherConnected";
import { MockRibbon } from "./MockRibbon";
import { SidebarNav, TabBarNav } from "./StaffNav";
import { Wordmark } from "./Wordmark";

export interface StaffShellProps {
  children: ReactNode;
}

/**
 * Frame for staff screens (/host, /admin, /ops).
 *  - >= 1180px: fixed sidebar (wordmark, location, nav, demo clock).
 *  - <  1180px: compact top bar + bottom tab bar.
 * Pages render <PageHeader> + content inside; <main id="main"> is provided.
 */
export function StaffShell({ children }: StaffShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <SkipLink />
      <OpsTicker />
      <MockRibbon />

      {/* Sidebar (laptop / iPad landscape) */}
      <aside className="material-bar hairline-r fixed bottom-0 left-0 top-7 z-30 hidden w-[var(--sidebar-w)] flex-col gap-5 overflow-y-auto px-3 pb-4 pt-4 side:flex">
        <div className="px-2">
          <Wordmark />
        </div>
        <LocationSwitcherSlot placement="sidebar" />
        <SidebarNav />
        <div className="mt-auto flex flex-col gap-2 px-1">
          <DemoClockSlot placement="sidebar" />
        </div>
      </aside>

      {/* Top bar (tablet / phone) */}
      <header className="material-bar hairline-b sticky top-0 z-30 flex min-h-[52px] items-center gap-2 px-3 side:hidden">
        <Wordmark size="sm" product="" className="shrink-0 pl-1 pr-1" />
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          <LocationSwitcherSlot placement="topbar" />
          <DemoClockSlot placement="topbar" />
        </div>
      </header>

      <main
        id="main"
        tabIndex={-1}
        className="flex min-w-0 flex-1 flex-col pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+16px)] outline-none side:pb-8 side:pl-[var(--sidebar-w)]"
      >
        {children}
      </main>

      <TabBarNav />
    </div>
  );
}

/* Both bars exist in the DOM but only one is displayed (display:none removes
   the other from the accessibility tree and tab order), so each connected
   widget is mounted twice. They must tolerate that (shared cache / no ids). */
function LocationSwitcherSlot({ placement }: { placement: "sidebar" | "topbar" }) {
  return (
    <div data-slot="location-switcher" data-placement={placement} className="min-w-0">
      <LocationSwitcherConnected />
    </div>
  );
}

function DemoClockSlot({ placement }: { placement: "sidebar" | "topbar" }) {
  return (
    <div data-slot="demo-clock" data-placement={placement} className="flex shrink-0 items-center empty:hidden">
      <DemoClockChip />
    </div>
  );
}
