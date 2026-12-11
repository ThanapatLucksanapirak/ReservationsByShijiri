"use client";

import type { ReactNode } from "react";
import { Button, Icon, StatusPill, roleClasses, type StatusKind } from "@/components/ui";
import { GuestTags } from "@/features/waitlist";
import { cn } from "@/lib/ui";
import { MINUTE_MS, ms } from "@/lib/domain/time";
import { minutesLate } from "@/lib/domain/status";
import type { Reservation, Visit } from "@/lib/domain/types";
import { alertsForReservation, formatMoney, formatTime, guestById, guestName, tableLabel, visitName } from "@/lib/client";
import { seatRequestFor, useHost } from "./HostContext";
import { OverflowMenu, type MenuItem } from "./OverflowMenu";
import { compactDuration, formatCountdown, spokenCountdown } from "./format";
import { allergyText } from "./tileModel";
import { missingCard, rowAction } from "./railModel";

const OCCASION: Record<string, string> = {
  birthday: "Birthday",
  anniversary: "Anniversary",
  date: "Date night",
  business: "Business",
  celebration: "Celebration",
  other: "Occasion",
};

export function occasionLabel(o: string): string | null {
  return o && o !== "none" ? (OCCASION[o] ?? null) : null;
}

/** Payment is only flagged on a row when it matters: "No card" / "No deposit" (H10). */
export function paymentMarker(r: Reservation): string | null {
  if (!missingCard(r)) return null;
  return r.payment.kind === "deposit" ? `No deposit (${formatMoney(r.payment.amountCents)})` : "No card";
}

function Chip({ className, icon, children }: { className: string; icon?: Parameters<typeof Icon>[0]["name"]; children: React.ReactNode }) {
  return (
    <span className={cn("tabular inline-flex h-6 max-w-full items-center gap-1 rounded-full px-2 text-caption font-semibold", className)}>
      {icon && <Icon name={icon} size={13} strokeWidth={2} />}
      <span className="truncate">{children}</span>
    </span>
  );
}

interface RowFrameProps {
  rowId: string;
  highlighted: boolean;
  openLabel: string;
  onOpen: (el: HTMLElement) => void;
  /** Big tabular value in the left column (time or countdown). */
  lead: ReactNode;
  leadSub: ReactNode;
  leadClassName?: string;
  title: ReactNode;
  chips?: ReactNode;
  /** Primary action + overflow, pinned top-right beside the name line. */
  actions: ReactNode;
  /** Space reserved for `actions` on the name line (px). */
  actionsWidth: number;
  muted?: boolean;
}

/**
 * One rail row: the whole left part is ONE button (opens details); the action buttons sit on
 * top-right beside the name line; markers get the full width on the line below.
 */
function RowFrame({ rowId, highlighted, openLabel, onOpen, lead, leadSub, leadClassName, title, chips, actions, actionsWidth, muted }: RowFrameProps) {
  return (
    <li
      data-row-id={rowId}
      data-focus-row={rowId}
      aria-current={highlighted || undefined}
      className={cn(
        "relative hairline-b transition-colors duration-[var(--duration-fast)]",
        highlighted ? "bg-accent-tint" : "hover:bg-fill/60",
      )}
    >
      <button
        type="button"
        aria-label={openLabel}
        onClick={(e) => onOpen(e.currentTarget)}
        className="flex w-full gap-2.5 py-2 pl-4 pr-2 text-left outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:-outline-offset-[3px]"
      >
        <span className={cn("w-[52px] shrink-0", leadClassName)}>
          <span className={cn("tabular flex min-h-11 items-center text-headline", muted && "text-text-secondary")}>{lead}</span>
          <span className="tabular -mt-1.5 block text-footnote text-text-secondary">{leadSub}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-h-11 min-w-0 items-center gap-1.5" style={{ paddingRight: actionsWidth }}>
            {title}
          </span>
          {chips && <span className="-mt-0.5 flex flex-wrap items-center gap-1 pb-0.5">{chips}</span>}
        </span>
      </button>
      <div className="absolute right-1.5 top-2 flex items-center gap-0.5">{actions}</div>
    </li>
  );
}

/** Overflow items for a reservation (No-show, Cancel, Undo, Move, Edit, Seat when not primary). */
function useReservationMenu(r: Reservation, primary: "seat" | "no_show" | "clear" | null): MenuItem[] {
  const h = useHost();
  const g = guestById(h.snap, r.guestId);
  const name = guestName(g);
  const canSeatNow = h.isToday && (r.status === "booked" || r.status === "confirmed" || r.status === "arrived");
  const visit = r.status === "seated" ? (h.snap.visits.find((v) => v.reservationId === r.id && v.status === "seated") ?? null) : null;
  const items: MenuItem[] = [];
  if (h.isToday && (r.status === "booked" || r.status === "confirmed"))
    items.push({ label: "Mark arrived", icon: "check", onSelect: () => h.arrive(r) });
  if (canSeatNow && primary !== "seat")
    items.push({ label: "Seat…", icon: "table", onSelect: () => h.startSeat(seatRequestFor(h.snap, "seat", r, null, name)) });
  if (r.status === "booked" || r.status === "confirmed" || r.status === "seated")
    items.push({ label: r.status === "seated" ? "Move table…" : "Change table…", icon: "refresh", onSelect: () => h.startSeat(seatRequestFor(h.snap, "move", r, visit, name)) });
  if (visit) items.push({ label: "Add 15 min", icon: "clock", onSelect: () => h.extendVisit(visit) });
  if (r.status === "arrived" || r.status === "cancelled" || r.status === "no_show")
    items.push({ label: r.status === "arrived" ? "Undo arrival" : "Undo", icon: "refresh", onSelect: () => h.undo(r) });
  if (r.status === "booked" || r.status === "confirmed" || r.status === "arrived")
    items.push({ label: "Edit time or party", icon: "edit", onSelect: () => h.openEdit(r) });
  if (h.isToday && (r.status === "booked" || r.status === "confirmed") && primary !== "no_show")
    items.push({ label: "Mark no-show…", icon: "alert", destructive: true, onSelect: () => h.confirmNoShow(r) });
  if (r.status === "booked" || r.status === "confirmed" || r.status === "arrived")
    items.push({ label: "Cancel reservation…", icon: "x-circle", destructive: true, onSelect: () => h.confirmCancel(r) });
  return items;
}

/**
 * Upcoming row: time + party/table, name + markers, and an action that matches the moment (H8):
 * Seat (filled, the only filled button in the rail) for parties here or due within 30 min,
 * "No-show?" past the grace, nothing for later rows (tap the row). Overflow for the rest.
 */
export function ReservationRow({ r }: { r: Reservation }) {
  const h = useHost();
  const { snap, tz, nowMs, isToday, clockReady } = h;
  const g = guestById(snap, r.guestId);
  const name = guestName(g);
  const late = isToday && clockReady ? minutesLate(r, nowMs) : 0;
  const isLate =
    late >= snap.config.bookingRules.lateAlertMin || alertsForReservation(snap, r.id).some((a) => a.kind === "late_arrival");
  const hereMin = r.status === "arrived" && r.arrivedAt && clockReady ? Math.max(0, Math.round((nowMs - ms(r.arrivedAt)) / MINUTE_MS)) : null;
  const primary = clockReady ? rowAction(r, nowMs, snap.config.bookingRules, isToday) : null;
  const menu = useReservationMenu(r, primary);
  const allergy = allergyText(g, r);
  const hasTags = !!g && g.tags.some((t) => !allergy || !/^allergy/i.test(t.trim()));
  const occasion = occasionLabel(r.occasion);
  const pay = paymentMarker(r);
  const table = r.tableIds.length ? tableLabel(snap, r.tableIds) : "No table";
  const highlighted = h.highlightIds.has(r.id);

  // Primary actions are full 44px (size md): the most-tapped controls on the host iPad.
  const actionsWidth = primary === "seat" ? 120 : primary === "no_show" ? 150 : 48;
  return (
    <RowFrame
      rowId={r.id}
      highlighted={highlighted}
      onOpen={(el) => h.openDetail({ kind: "reservation", id: r.id }, el)}
      openLabel={
        `${formatTime(r.startsAt, tz)}, ${name}, party of ${r.partySize}, ${table}, ${r.status}` +
        (isLate ? `, ${late} minutes late` : "") +
        (allergy ? `, ${allergy}` : "") +
        (occasion ? `, ${occasion}` : "") +
        (pay ? `, ${pay}` : "") +
        ". Open details"
      }
      lead={formatTime(r.startsAt, tz).replace(/ [AP]M$/, "")}
      leadSub={`${r.partySize} · ${r.tableIds.length ? tableLabel(snap, r.tableIds) : "—"}`}
      title={
        <>
          <span className="truncate text-callout font-semibold">{name}</span>
        </>
      }
      chips={
        hereMin !== null || isLate || allergy || occasion || pay || hasTags ? (
          <>
            {hereMin !== null && (
              <Chip className={roleClasses["status-available"]} icon="check">
                Here {compactDuration(hereMin)}
              </Chip>
            )}
            {isLate && hereMin === null && (
              <Chip className={roleClasses["alert-late"]} icon="hourglass">
                {late} min late
              </Chip>
            )}
            {allergy && (
              <Chip className={roleClasses["alert-allergy"]} icon="leaf">
                {allergy}
              </Chip>
            )}
            <GuestTags guestId={r.guestId} max={2} omitAllergy={!!allergy} />
            {occasion && (
              <Chip className="bg-accent-tint text-accent" icon="sparkle">
                {occasion}
              </Chip>
            )}
            {pay && (
              <Chip className={roleClasses["alert-late"]} icon="card">
                {pay}
              </Chip>
            )}
          </>
        ) : null
      }
      actionsWidth={actionsWidth}
      actions={
        <>
          {primary === "no_show" && (
            <Button
              variant="tinted"
              onClick={() => h.confirmNoShow(r)}
              aria-label={`${name} is ${late} minutes late. Mark as a no-show?`}
              data-row-primary=""
            >
              No-show?
            </Button>
          )}
          {primary === "seat" && (
            <Button
              variant="filled"
              disabled={h.seatActive}
              onClick={(e) => h.startSeat(seatRequestFor(snap, "seat", r, null, name), e.currentTarget)}
              aria-label={`Seat ${name}`}
              data-row-primary=""
            >
              Seat
            </Button>
          )}
          <OverflowMenu label={`More actions for ${name}`} items={menu} />
        </>
      }
    />
  );
}

/** Seated row: countdown, name, Clear table, overflow (Move, +15 min, open). */
export function SeatedRow({ visit, minutesRemaining }: { visit: Visit; minutesRemaining: number | null }) {
  const h = useHost();
  const { snap } = h;
  const name = visitName(snap, visit);
  const r = visit.reservationId ? (snap.reservations.find((x) => x.id === visit.reservationId) ?? null) : null;
  const g = guestById(snap, visit.guestId);
  const over = minutesRemaining !== null && minutesRemaining < 0;
  const table = tableLabel(snap, visit.tableIds);
  const highlighted = h.highlightIds.has(visit.id) || (!!r && h.highlightIds.has(r.id));
  const allergy = allergyText(g, r);
  const items: MenuItem[] = [
    { label: "Move table…", icon: "refresh", onSelect: () => h.startSeat(seatRequestFor(snap, "move", r, visit, name)) },
    { label: "Add 15 min", icon: "clock", onSelect: () => h.extendVisit(visit) },
  ];
  const open = (el: HTMLElement) =>
    r ? h.openDetail({ kind: "reservation", id: r.id }, el) : h.openDetail({ kind: "table", id: visit.tableIds[0] }, el);
  const statusKind: StatusKind = over ? "over_time" : "seated";
  return (
    <RowFrame
      rowId={visit.id}
      highlighted={highlighted}
      onOpen={open}
      openLabel={`${table}, ${name}, party of ${visit.partySize}, ${minutesRemaining === null ? "seated" : spokenCountdown(minutesRemaining)}. Open details`}
      leadClassName="w-[64px]"
      lead={
        <span className={over ? "text-status-over-turn-text" : ""}>
          {minutesRemaining === null ? "—" : formatCountdown(minutesRemaining).replace(/ (left|over)$/, "")}
        </span>
      }
      leadSub={`${visit.partySize} · ${table}`}
      title={
        <>
          <span className="truncate text-callout font-semibold">{name}</span>
        </>
      }
      chips={
        <>
          <StatusPill kind={statusKind} size="sm" label={over ? "Over turn" : "Seated"} />
          {allergy && (
            <Chip className={roleClasses["alert-allergy"]} icon="leaf">
              {allergy}
            </Chip>
          )}
          {visit.guestId && <GuestTags guestId={visit.guestId} max={2} omitAllergy={!!allergy} />}
        </>
      }
      actionsWidth={124}
      actions={
        <>
          <Button
            variant={over ? "tinted" : "gray"}
            loading={h.runner.isPending(`clear:${visit.id}`)}
            onClick={() => h.clearVisit(visit)}
            aria-label={`Clear table ${table} (${name})`}
            data-row-primary=""
          >
            Clear
          </Button>
          <OverflowMenu label={`More actions for ${name}`} items={items} />
        </>
      }
    />
  );
}

/** Done row: time, name, outcome pill, fee marker, Undo in the overflow. */
export function DoneRow({ r }: { r: Reservation }) {
  const h = useHost();
  const g = guestById(h.snap, r.guestId);
  const name = guestName(g);
  const menu = useReservationMenu(r, null);
  return (
    <RowFrame
      rowId={r.id}
      highlighted={h.highlightIds.has(r.id)}
      onOpen={(el) => h.openDetail({ kind: "reservation", id: r.id }, el)}
      openLabel={`${formatTime(r.startsAt, h.tz)}, ${name}, party of ${r.partySize}, ${r.status.replace("_", "-")}${r.payment.feePending ? ", fee decision pending" : ""}. Open details`}
      muted
      lead={formatTime(r.startsAt, h.tz).replace(/ [AP]M$/, "")}
      leadSub={`${r.partySize}`}
      title={<span className="truncate text-callout font-semibold text-text-secondary">{name}</span>}
      chips={
        <>
          <StatusPill kind={r.status as StatusKind} size="sm" />
          {r.payment.feePending && (
            <Chip className={roleClasses["alert-late"]} icon="card">
              Fee decision
            </Chip>
          )}
        </>
      }
      actionsWidth={48}
      actions={<OverflowMenu label={`More actions for ${name}`} items={menu} />}
    />
  );
}

export function WalkInSearchRow({ visit }: { visit: Visit }) {
  const h = useHost();
  const name = visitName(h.snap, visit);
  return (
    <RowFrame
      rowId={visit.id}
      highlighted={h.highlightIds.has(visit.id)}
      onOpen={(el) => h.openDetail({ kind: "table", id: visit.tableIds[0] }, el)}
      openLabel={`${name}, walk-in, party of ${visit.partySize}, ${tableLabel(h.snap, visit.tableIds)}. Open table details`}
      lead={formatTime(visit.seatedAt, h.tz).replace(/ [AP]M$/, "")}
      leadSub={`${visit.partySize} · ${tableLabel(h.snap, visit.tableIds)}`}
      title={<span className="truncate text-callout font-semibold">{name}</span>}
      chips={<StatusPill kind="seated" size="sm" label="Walk-in · seated" />}
      actionsWidth={0}
      actions={null}
    />
  );
}
