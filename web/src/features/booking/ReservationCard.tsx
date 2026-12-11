"use client";

import { useState } from "react";
import { Button, GroupedList, Icon, ListRow, MockBadge, Sheet } from "@/components/ui";
import { formatParty, formatTime } from "@/lib/client";
import type { PublicReservation } from "@/lib/domain/types";
import { buildIcs, downloadIcs, googleCalendarUrl, type IcsEvent } from "./ics";
import { OCCASION_LABELS } from "./details";
import { dayLong, formatTurn, paymentSummary, zoneCity } from "./text";

/** Details of a booking as grouped rows (confirmation + manage page). */
export function ReservationCard({ r, header }: { r: PublicReservation; header?: string }) {
  const tz = r.location.timeZone;
  const pay = paymentSummary(r.payment);
  return (
    <GroupedList header={header} aria-label={header ? undefined : "Reservation details"}>
      <ListRow
        leading={<Icon name="calendar" />}
        title={dayLong(r.date)}
        subtitle={
          <span className="tabular">
            {formatTime(r.startsAt, tz)} ({zoneCity(tz)} time) · about {formatTurn(r.durationMin)}
          </span>
        }
      />
      <ListRow leading={<Icon name="users" />} title={<span className="tabular">{formatParty(r.partySize)}</span>} />
      <li className="relative before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-separator before:content-['']">
        <a
          href={`https://maps.google.com/?q=${encodeURIComponent(r.location.address)}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Directions to ${r.location.name}, ${r.location.address} (opens in a new tab)`}
          className="flex min-h-[var(--row-min)] w-full items-center gap-3 px-4 hover:bg-[var(--group-hover)]"
        >
          <span className="flex shrink-0 items-center text-text-secondary">
            <Icon name="map-pin" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col py-2.5">
            <span className="flex flex-wrap items-center gap-2 text-body text-text-primary">
              {r.location.name}
              {r.location.isMock ? <MockBadge>Demo</MockBadge> : null}
            </span>
            <span className="text-subhead text-text-secondary [overflow-wrap:anywhere]">{r.location.address}</span>
          </span>
          <Icon name="external" size={16} className="text-text-tertiary" />
        </a>
      </li>
      <ListRow
        leading={<Icon name="list" />}
        title={
          <>
            Reservation <span className="tabular select-all font-semibold">{r.code}</span>
          </>
        }
        subtitle={`${r.guest.firstName} ${r.guest.lastName}`}
      />
      {r.occasion !== "none" || r.dietary ? (
        <ListRow
          leading={<Icon name="sparkle" />}
          title={r.occasion !== "none" ? OCCASION_LABELS[r.occasion] : "Dietary needs"}
          subtitle={r.dietary || undefined}
        />
      ) : null}
      {pay ? (
        <ListRow
          leading={<Icon name="card" />}
          title={<span className="tabular">{pay}</span>}
          subtitle="Demo: Square is not connected; no real card was used."
        />
      ) : null}
    </GroupedList>
  );
}

export function icsEventFor(r: PublicReservation, origin: string): IcsEvent {
  const manage = `${origin}/r/${r.manageToken}`;
  return {
    uid: `${r.code}@shijiri.demo`,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    summary: `Dinner at Shijiri · ${r.location.name}`,
    location: r.location.address,
    description: `Reservation ${r.code} for ${formatParty(r.partySize)}.\nChange or cancel: ${manage}\n(Demo booking with mock data.)`,
    url: manage,
  };
}

/** "Add to calendar" button + sheet (.ics download or Google Calendar link). */
export function AddToCalendar({ r, variant = "filled" }: { r: PublicReservation; variant?: "filled" | "tinted" | "gray" }) {
  const [open, setOpen] = useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const ev = icsEventFor(r, origin);
  return (
    <>
      <Button
        variant={variant}
        size="lg"
        fullWidth
        leading={<Icon name="calendar" size={18} />}
        onClick={() => setOpen(true)}
      >
        Add to calendar
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Add to calendar" size="sm">
        <div className="px-5 pb-6">
          <GroupedList aria-label="Calendar apps">
            <ListRow
              leading={<Icon name="calendar" />}
              title="Apple Calendar or Outlook"
              subtitle="Downloads a calendar file (.ics)"
              chevron
              onClick={() => {
                downloadIcs(`shijiri-${r.code}.ics`, buildIcs(ev));
                setOpen(false);
              }}
            />
            <li className="relative before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-separator before:content-['']">
              <a
                href={googleCalendarUrl(ev)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[var(--row-min)] w-full items-center gap-3 px-4 hover:bg-[var(--group-hover)]"
                onClick={() => setOpen(false)}
              >
                <span className="flex shrink-0 items-center text-text-secondary">
                  <Icon name="external" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col py-2.5">
                  <span className="text-body text-text-primary">Google Calendar</span>
                  <span className="text-subhead text-text-secondary">Opens in a new tab</span>
                </span>
              </a>
            </li>
          </GroupedList>
        </div>
      </Sheet>
    </>
  );
}
