"use client";

import { useRef, type ReactNode } from "react";
import { Button, Icon, IconButton } from "@/components/ui";
import { AlertsCenter } from "@/features/ops";
import { WalkInButton } from "@/features/waitlist";
import { cn } from "@/lib/ui";
import { addDays } from "@/lib/domain/time";
import type { LocalDate, StaffSnapshot } from "@/lib/domain/types";
import { periodLabel } from "./serviceLabel";
import { coversForDate, formatLocalDate, totalSeats } from "@/lib/client";

export { periodLabel } from "./serviceLabel";

export interface HostHeaderProps {
  snap: StaffSnapshot;
  locationId: string;
  date: LocalDate;
  isToday: boolean;
  nowMs: number | null;
  onDate: (d: LocalDate | null) => void;
  query: string;
  onQuery: (q: string) => void;
  onNewReservation: () => void;
  live: "live" | "reconnecting";
  walkInOpen?: boolean;
  onWalkIn?: () => void;
  /** Laptop: the walk-in panel, anchored under the button. */
  walkInPopover?: ReactNode;
}

export function HostHeader({
  snap,
  locationId,
  date,
  isToday,
  nowMs,
  onDate,
  query,
  onQuery,
  onNewReservation,
  live,
  walkInOpen,
  onWalkIn,
  walkInPopover,
}: HostHeaderProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  const seats = totalSeats(snap);
  const inUse = isToday
    ? snap.visits.filter((v) => v.status === "seated" && v.locationId === snap.config.location.id).reduce((n, v) => n + v.partySize, 0)
    : 0;
  const open = isToday ? snap.tableStates.filter((s) => s.status === "open").length : 0;
  const covers = coversForDate(snap, date);
  const title = `${periodLabel(snap, date, nowMs)} · ${formatLocalDate(date)}`;

  return (
    <div className="hairline-b flex min-h-[56px] shrink-0 flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 min-[1000px]:flex-nowrap xl:px-4">
      <div className="flex shrink-0 items-center">
        <IconButton icon="chevron-left" aria-label={`Previous day, ${formatLocalDate(addDays(date, -1))}`} onClick={() => onDate(addDays(date, -1))} />
        <h1 className="tabular whitespace-nowrap px-1 text-headline" aria-live="polite">
          <span className="sr-only">Host stand, </span>
          {title}
        </h1>
        <IconButton icon="chevron-right" aria-label={`Next day, ${formatLocalDate(addDays(date, 1))}`} onClick={() => onDate(addDays(date, 1))} />
      </div>

      {!isToday && (
        <button
          type="button"
          onClick={() => onDate(null)}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent-tint px-3 text-footnote font-semibold text-accent outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
        >
          <Icon name="calendar" size={15} />
          <span className="whitespace-nowrap">
            Viewing {formatLocalDate(date)} · <span className="underline underline-offset-2">Back to today</span>
          </span>
        </button>
      )}

      {/* Summary: shortened by the space it has (container query), never cut with an ellipsis. */}
      <div className="hidden min-w-0 flex-1 @container lg:block">
        <p className="tabular whitespace-nowrap text-footnote text-text-secondary">
          <span className="sr-only">
            {isToday ? `${inUse} of ${seats} seats in use, ${open} tables open now, ${covers} covers booked today` : `${covers} covers booked, ${seats} seats`}
          </span>
          {isToday ? (
            <>
              <span aria-hidden className="hidden @[140px]:inline @[400px]:hidden">
                <span className="font-semibold text-text-primary">{inUse}</span>/{seats} seats ·{" "}
                <span className="font-semibold text-text-primary">{open}</span> open
                <span className="hidden @[250px]:inline"> · {covers} covers</span>
              </span>
              <span aria-hidden className="hidden @[400px]:inline">
                <span className="font-semibold text-text-primary">{inUse}</span> of {seats} seats in use ·{" "}
                <span className="font-semibold text-text-primary">{open}</span> open · {covers} covers tonight
              </span>
            </>
          ) : (
            <span aria-hidden className="hidden @[200px]:inline">
              <span className="font-semibold text-text-primary">{covers}</span> covers booked · {seats} seats
            </span>
          )}
        </p>
      </div>

      <span
        className={cn(
          "hidden shrink-0 items-center gap-1.5 text-footnote font-semibold min-[1100px]:inline-flex",
          live === "live" ? "text-text-secondary" : "text-warning-text",
        )}
        role="status"
      >
        <span aria-hidden className={cn("size-2 rounded-full", live === "live" ? "bg-success" : "bg-warning")} />
        {live === "live" ? "Live" : "Reconnecting…"}
      </span>

      <div className="min-w-0 flex-1 lg:hidden" />

      <div className="relative w-40 shrink xl:w-52">
        <label htmlFor="host-search" className="sr-only">
          Search tonight by name, phone or code
        </label>
        <Icon name="search" size={16} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" />
        <input
          ref={searchRef}
          id="host-search"
          type="search"
          autoComplete="off"
          placeholder="Search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) {
              e.preventDefault();
              e.stopPropagation();
              onQuery("");
            }
          }}
          className="h-11 w-full rounded-[10px] bg-fill pl-8 pr-2 text-subhead text-text-primary placeholder:text-text-secondary outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
        />
      </div>

      <AlertsCenter locationId={locationId} />

      <Button variant="tinted" leading={<Icon name="plus" size={18} />} onClick={onNewReservation} aria-haspopup="dialog">
        Reservation
      </Button>
      <WalkInButton locationId={locationId} open={walkInOpen} onToggle={onWalkIn} popover={walkInPopover} />
    </div>
  );
}
