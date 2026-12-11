"use client";

import Link from "next/link";
import { Icon } from "@/components/ui";
import { formatTime, useClockReady, useCurrentLocation, useNowMinute, useServerClock } from "@/lib/client";
import { cn } from "@/lib/ui/cn";

/**
 * Top-bar chip: clock icon + the time in the current location's zone.
 * DASHED outline + "Demo time" when the clock is simulated (dashed = not real,
 * the Mock vocabulary); solid outline + "Live" on real time. The tag hides on
 * narrow screens (the outline and the accessible name stay). Links to /ops.
 */
export function DemoClockChip() {
  const ready = useClockReady();
  const now = useNowMinute();
  const clock = useServerClock();
  const { location } = useCurrentLocation();
  const tz = location?.timeZone ?? "America/New_York";

  if (!ready || !clock) {
    return <span aria-hidden className="my-1 inline-block h-9 w-[92px] shrink-0 rounded-full bg-fill" data-demo-clock="pending" />;
  }
  const simulated = !clock.isReal;
  const time = formatTime(now.getTime(), tz);
  const tag = simulated ? "Demo time" : "Live";

  // The link is the full 44px target; the visible chip inside stays 36px. The accessible name starts with
  // the visible text ("5:40 PM Demo time") so voice control ("click 5:40") works (WCAG 2.5.3).
  return (
    <Link
      href="/ops"
      data-demo-clock={simulated ? "demo" : "live"}
      aria-label={`${time} ${tag}. Open demo tools`}
      className={cn(
        "group relative inline-flex h-11 shrink-0 items-center rounded-full text-text-primary",
        "outline-none focus-visible:outline-[3px] focus-visible:outline-offset-0 focus-visible:outline-solid focus-visible:outline-focus-ring",
      )}
    >
      <span
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] px-2.5",
          "transition-colors duration-[var(--duration-fast)] group-hover:bg-fill",
          simulated ? "border-dashed border-text-tertiary" : "border-solid border-separator-strong",
        )}
      >
        <Icon name="clock" size={16} className="text-text-secondary" />
        <span className="tabular whitespace-nowrap text-[17px] font-semibold leading-none sm:text-[20px]">{time}</span>
        <span className="hidden whitespace-nowrap text-caption text-text-secondary sm:inline">{tag}</span>
      </span>
    </Link>
  );
}
