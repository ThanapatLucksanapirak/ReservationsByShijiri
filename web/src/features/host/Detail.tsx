"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Icon, IconButton, StatusPill, TextArea, roleClasses, type StatusKind } from "@/components/ui";
import { GuestTags } from "@/features/waitlist";
import { cn } from "@/lib/ui";
import { MINUTE_MS, localDateOf, ms } from "@/lib/domain/time";
import { minutesLate } from "@/lib/domain/status";
import { freeCancelUntil } from "@/lib/domain/payment";
import type { ID, Reservation, Visit } from "@/lib/domain/types";
import {
  actions,
  formatDateTime,
  formatLocalDate,
  formatMoney,
  formatPhone,
  formatTime,
  guestById,
  guestName,
  tableById,
  tableLabel,
  tableStateFor,
  useStaffRole,
  visitName,
} from "@/lib/client";
import { useToast } from "@/components/ui";
import { seatRequestFor, useHost } from "./HostContext";
import { compactDuration, formatCountdown, spokenCountdown } from "./format";
import { occasionLabel } from "./RailRows";
import { allergyText, seatsText } from "./tileModel";

// ------------------------------------------------------------------ shell

export function DetailShell({
  title,
  label,
  docked,
  onClose,
  children,
}: {
  title: string;
  /** Accessible name for the region when the bar title is generic ("Reservation"). */
  label?: string;
  docked: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  // Move focus into the detail when it opens (its origin row may have been replaced by it).
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const active = document.activeElement as HTMLElement | null;
    const inSeatBar = !!active?.closest("[data-seat-bar]");
    if (!inSeatBar) closeRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section aria-label={`${label ?? title} details`} className="flex h-full min-h-0 flex-col" data-detail="">
      <div className="hairline-b flex min-h-[52px] shrink-0 items-center gap-1 px-1.5">
        <IconButton
          ref={closeRef}
          icon={docked ? "x" : "chevron-left"}
          aria-label={docked ? "Close details" : "Back to the list"}
          onClick={onClose}
          data-detail-close=""
        />
        <h2 className="min-w-0 flex-1 truncate text-headline">{title}</h2>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 pt-3">{children}</div>
    </section>
  );
}

function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("mt-5", className)}>
      <h3 className="mb-1.5 text-footnote font-semibold text-text-secondary">{title}</h3>
      <div className="rounded-[12px] bg-bg-elevated-2 px-3.5 py-2.5 text-subhead">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="shrink-0 text-text-secondary">{label}</span>
      <span className="tabular min-w-0 text-right">{children}</span>
    </div>
  );
}

function HeadsUp({ className, icon, children }: { className: string; icon: Parameters<typeof Icon>[0]["name"]; children: ReactNode }) {
  return (
    <div className={cn("flex items-start gap-2 rounded-[10px] px-3 py-2 text-subhead font-semibold", className)}>
      <Icon name={icon} size={16} strokeWidth={2} className="mt-0.5" />
      <span>{children}</span>
    </div>
  );
}

/**
 * S7/H13: what the stand needs to know about a party, once. The allergy line
 * carries a one-tap "Kitchen told" that is recorded in the reservation history.
 */
function GuestHeadsUp({ r, guestId, showNotes, showHistory }: { r: Reservation | null; guestId: ID | null; showNotes?: boolean; showHistory?: boolean }) {
  const h = useHost();
  const { snap, tz, runner } = h;
  const toast = useToast();
  const g = guestById(snap, guestId);
  const allergy = allergyText(g, r);
  const vip = g?.tags.some((t) => t.toUpperCase() === "VIP");
  const occasion = r ? occasionLabel(r.occasion) : null;
  const told = r
    ? snap.audit
        .filter((a) => a.entityId === r.id && a.action === "reservation.kitchen_told")
        .sort((a, b) => ms(b.at) - ms(a.at))[0] ?? null
    : null;
  const notes = showNotes && r?.notes ? r.notes : null;
  const returning = showHistory && g && g.visitCount > 1;
  const noShows = showHistory && g && g.noShowCount > 0;
  if (!allergy && !vip && !occasion && !notes && !returning && !noShows) return null;
  async function tellKitchen() {
    if (!r) return;
    const ok = await runner.run(`kitchen:${r.id}`, () => actions.reservation.kitchenTold(r.id));
    if (ok) toast.success("Kitchen told.", `Noted in ${guestName(g)}'s history.`);
  }
  return (
    <div className="mt-3 flex flex-col gap-1.5" aria-label="Heads-up" data-heads-up="">
      {allergy && (
        <div className={cn("flex items-center gap-2 rounded-[10px] py-1.5 pl-3 pr-1.5 text-subhead font-semibold", roleClasses["alert-allergy"])}>
          <Icon name="leaf" size={16} strokeWidth={2} />
          <span className="min-w-0 flex-1">
            {allergy}
            {told ? null : <span className="font-normal"> · tell the kitchen</span>}
          </span>
          {r && told ? (
            <span className="tabular inline-flex min-h-11 items-center gap-1 px-2 text-footnote font-medium">
              <Icon name="check" size={14} strokeWidth={2.4} /> Kitchen told {formatTime(told.at, tz)}
            </span>
          ) : r ? (
            <Button variant="gray" size="sm" loading={runner.isPending(`kitchen:${r.id}`)} onClick={() => void tellKitchen()}>
              Kitchen told
            </Button>
          ) : null}
        </div>
      )}
      {vip && <HeadsUp className={roleClasses["alert-vip"]} icon="star">VIP{g?.notes ? ` · ${g.notes}` : ""}</HeadsUp>}
      {occasion && <HeadsUp className="bg-accent-tint text-accent" icon="sparkle">{occasion}</HeadsUp>}
      {notes && (
        <HeadsUp className="bg-fill text-text-primary" icon="message">
          <span className="whitespace-pre-wrap font-normal">{notes}</span>
        </HeadsUp>
      )}
      {returning && (
        <HeadsUp className="bg-fill text-text-primary" icon="user">
          Returning guest · {g.visitCount} visits
        </HeadsUp>
      )}
      {noShows && (
        <HeadsUp className={roleClasses["alert-late"]} icon="alert">
          {g.noShowCount} {g.noShowCount === 1 ? "no-show" : "no-shows"} before
        </HeadsUp>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ staff notes

function StaffNotes({ r }: { r: Reservation }) {
  const { runner } = useHost();
  // Local draft: polls never overwrite what the host is typing (the component is keyed by reservation id).
  const [draft, setDraft] = useState(r.staffNotes);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const dirty = draft !== r.staffNotes && savedAt !== draft;
  const key = `notes:${r.id}`;
  async function save() {
    if (draft === r.staffNotes) return;
    const ok = await runner.run(key, () => actions.reservation.update(r.id, { staffNotes: draft }));
    if (ok) setSavedAt(draft);
  }
  return (
    <div className="mt-5">
      <TextArea
        label="Staff notes"
        hint="Only staff see these. Saved when you leave the field."
        value={draft}
        rows={3}
        onChange={(e) => {
          setDraft(e.target.value);
          setSavedAt(null);
        }}
        onBlur={() => void save()}
      />
      <div className="mt-1.5 flex min-h-11 items-center justify-end gap-2">
        {runner.isPending(key) ? (
          <span className="text-footnote text-text-secondary">Saving…</span>
        ) : savedAt !== null && !dirty ? (
          <span className="inline-flex items-center gap-1 text-footnote text-success-text">
            <Icon name="check" size={14} strokeWidth={2.4} /> Saved
          </span>
        ) : null}
        <Button variant="gray" size="sm" disabled={!dirty} onClick={() => void save()}>
          Save notes
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ reservation

const SOURCE: Record<string, string> = { online: "Online", phone: "Phone", walk_in: "Walk-in", staff: "Staff" };

export function ReservationDetail({ id, docked, onClose }: { id: ID; docked: boolean; onClose: () => void }) {
  const h = useHost();
  const { snap, tz, isToday, nowMs, clockReady, runner } = h;
  const toast = useToast();
  const { role } = useStaffRole();
  const r = snap.reservations.find((x) => x.id === id) ?? null;
  if (!r) {
    return (
      <DetailShell title="Reservation" docked={docked} onClose={onClose}>
        <p className="text-subhead text-text-secondary">This reservation is no longer on this location.</p>
      </DetailShell>
    );
  }
  const g = guestById(snap, r.guestId);
  const name = guestName(g);
  const visit: Visit | null = snap.visits.find((v) => v.reservationId === r.id && v.status === "seated") ?? null;
  const vState = visit ? tableStateFor(snap, visit.tableIds[0]) : null;
  const allergy = allergyText(g, r);
  const late = isToday && clockReady ? minutesLate(r, nowMs) : 0;
  const table = r.tableIds.length ? tableLabel(snap, r.tableIds) : "No table yet";
  const upcoming = r.status === "booked" || r.status === "confirmed" || r.status === "arrived";
  const history = snap.audit.filter((a) => a.entityId === r.id).sort((a, b) => ms(a.at) - ms(b.at));
  const pay = r.payment;
  const freeUntil = freeCancelUntil(pay, r.startsAt);

  async function fee(kind: "charge" | "waive") {
    const res = await runner.run(`fee:${r!.id}`, () =>
      kind === "charge" ? actions.reservation.chargeFee(r!.id) : actions.reservation.waiveFee(r!.id),
    );
    if (res) toast.success(kind === "charge" ? `Fee charged for ${name}.` : `Fee waived for ${name}.`);
  }
  const canChargeRole = role !== "host";

  const statusKind: StatusKind = late >= snap.config.bookingRules.lateAlertMin ? "late" : (r.status as StatusKind);

  return (
    <DetailShell title="Reservation" label={`${name}, reservation`} docked={docked} onClose={onClose}>
      {/* 1. header (the name appears once, here) */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {g ? (
            <button
              type="button"
              onClick={() => h.openGuest(g.id)}
              className="group inline-flex min-h-11 max-w-full items-center gap-1 rounded-[8px] text-left text-title-2 outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
              aria-label={`${name}, open guest profile`}
            >
              <span className="truncate">{name}</span>
              <Icon name="chevron-right" size={18} className="text-text-secondary group-hover:text-text-primary" />
            </button>
          ) : (
            <p className="text-title-2">{name}</p>
          )}
          <p className="tabular text-subhead text-text-secondary">
            {formatLocalDate(r.date)} · {formatTime(r.startsAt, tz)} · party of {r.partySize} · {table}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <StatusPill kind={statusKind} label={statusKind === "late" ? `${late} min late` : undefined} />
            <GuestTags guestId={r.guestId} max={4} omitAllergy />
          </div>
        </div>
      </div>

      {/* 2. heads-up: allergy (with Kitchen told), VIP, occasion, history. */}
      <GuestHeadsUp r={r} guestId={r.guestId} showHistory />

      {/* 3. actions: the primary follows the state (not arrived -> Arrived; arrived -> Seat). */}
      <div className="mt-4 flex flex-wrap gap-2" data-detail-actions="">
        {isToday && (r.status === "booked" || r.status === "confirmed") && (
          <>
            <Button variant="filled" loading={runner.isPending(`arrive:${r.id}`)} onClick={() => h.arrive(r)} aria-label={`Arrived: ${name}`}>
              Arrived
            </Button>
            <Button
              variant="tinted"
              disabled={h.seatActive}
              onClick={(e) => h.startSeat(seatRequestFor(snap, "seat", r, null, name), e.currentTarget)}
            >
              Seat
            </Button>
          </>
        )}
        {isToday && r.status === "arrived" && (
          <Button
            variant="filled"
            disabled={h.seatActive}
            onClick={(e) => h.startSeat(seatRequestFor(snap, "seat", r, null, name), e.currentTarget)}
          >
            Seat
          </Button>
        )}
        {r.status === "arrived" && (
          <Button variant="gray" loading={runner.isPending(`undo:${r.id}`)} onClick={() => h.undo(r)}>
            Undo arrival
          </Button>
        )}
        {visit && (
          <>
            <Button variant="filled" loading={runner.isPending(`clear:${visit.id}`)} onClick={() => h.clearVisit(visit)}>
              Clear table
            </Button>
            <Button variant="tinted" disabled={h.seatActive} onClick={(e) => h.startSeat(seatRequestFor(snap, "move", r, visit, name), e.currentTarget)}>
              Move
            </Button>
            <Button variant="gray" loading={runner.isPending(`extend:${visit.id}`)} onClick={() => h.extendVisit(visit)}>
              +15 min
            </Button>
          </>
        )}
        {(r.status === "booked" || r.status === "confirmed") && (
          <Button variant="gray" disabled={h.seatActive} onClick={(e) => h.startSeat(seatRequestFor(snap, "move", r, null, name), e.currentTarget)}>
            Change table
          </Button>
        )}
        {(r.status === "cancelled" || r.status === "no_show") && (
          <Button variant="tinted" loading={runner.isPending(`undo:${r.id}`)} onClick={() => h.undo(r)}>
            Undo {r.status === "no_show" ? "no-show" : "cancel"}
          </Button>
        )}
      </div>
      {upcoming && (
        <div role="group" aria-label="Change or cancel" className="hairline-t mt-3 flex flex-wrap gap-2 pt-3">
          <Button variant="gray" onClick={() => h.openEdit(r)}>
            Edit time or party
          </Button>
          {/* Destructive actions last, kept together and apart from Edit. */}
          <div className="ml-auto flex flex-wrap gap-2">
            {isToday && r.status !== "arrived" && (
              <Button variant="plainDestructive" onClick={() => h.confirmNoShow(r)}>
                Mark no-show
              </Button>
            )}
            <Button variant="plainDestructive" onClick={() => h.confirmCancel(r)}>
              Cancel reservation
            </Button>
          </div>
        </div>
      )}
      {visit && vState?.minutesRemaining !== null && vState?.minutesRemaining !== undefined && (
        <p className="tabular mt-3 text-subhead text-text-secondary" aria-label={`Seated at ${tableLabel(snap, visit.tableIds)}, ${spokenCountdown(vState.minutesRemaining)}`}>
          Seated at {tableLabel(snap, visit.tableIds)} since {formatTime(visit.seatedAt, tz)} · {formatCountdown(vState.minutesRemaining)}
        </p>
      )}

      {/* 4. notes */}
      {/* The allergy is already in the heads-up; it is not repeated here. */}
      {(r.notes || (r.dietary && r.dietary !== allergy)) && (
        <Section title="Guest's notes for this visit">
          {r.dietary && r.dietary !== allergy && <p className="font-semibold">{r.dietary}</p>}
          {r.notes && <p className="whitespace-pre-wrap">{r.notes}</p>}
        </Section>
      )}
      <StaffNotes key={r.id} r={r} />
      {g && (
        <Section title="Guest notes · all visits">
          <p className={cn("whitespace-pre-wrap", !g.notes && "text-text-secondary")}>{g.notes || "No guest notes yet."}</p>
          <Button variant="plain" size="sm" className="-ml-1 mt-1" onClick={() => h.openGuest(g.id)}>
            Open guest profile
          </Button>
        </Section>
      )}

      {/* 5. payment (mock) */}
      <Section title="Payment">
        {pay.kind === "none" ? (
          <p className="text-text-secondary">No card or deposit for this booking.</p>
        ) : (
          <>
            <Row label={pay.kind === "card_hold" ? "Card hold" : "Deposit"}>
              {pay.kind === "card_hold"
                ? `${formatMoney(pay.amountPerGuestCents)}/guest no-show fee`
                : `${formatMoney(pay.amountCents)} paid`}
            </Row>
            <Row label="Card">{pay.cardLabel ?? "None"}</Row>
            <Row label="Status">{paymentStatusText(pay.status)}</Row>
            {freeUntil && upcoming && (
              <Row label={ms(freeUntil) <= nowMs ? "Free cancel ended" : "Free cancel until"}>{formatDateTime(freeUntil, tz)}</Row>
            )}
            {pay.mockRef && <Row label="Reference">{pay.mockRef}</Row>}
            {pay.feePending && (
              <div className="mt-2 rounded-[10px] bg-alert-late-bg px-3 py-2 text-alert-late-text">
                <p className="font-semibold">
                  The guest cancelled inside the window.{" "}
                  {canChargeRole ? `Charge or waive the ${formatMoney(pay.amountCents)} fee.` : "A manager can charge the fee later."}
                </p>
                <div className="mt-2 flex gap-2">
                  {canChargeRole && (
                    <Button variant="destructive" size="sm" loading={runner.isPending(`fee:${r.id}`)} onClick={() => void fee("charge")}>
                      Charge fee
                    </Button>
                  )}
                  <Button variant="gray" size="sm" disabled={runner.isPending(`fee:${r.id}`)} onClick={() => void fee("waive")}>
                    Waive
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
        {r.policyConsent && (
          <details className="mt-2 text-footnote text-text-secondary">
            <summary className="min-h-11 py-2.5">
              Policy agreed {formatDateTime(r.policyConsent.agreedAt, tz)} · {policyVersionLabel(r.policyConsent.policyVersion)}
            </summary>
            <p className="pb-1">{r.policyConsent.text}</p>
          </details>
        )}
      </Section>

      {/* 6. details */}
      <Section title="Booking">
        <Row label="Code">{r.code}</Row>
        <Row label="Source">{SOURCE[r.source] ?? r.source}</Row>
        {g?.phone && <Row label="Phone">{formatPhone(g.phone)}</Row>}
        {g?.email && <Row label="Email">{g.email}</Row>}
        <Row label="Texts">{r.smsConsent ? "Agreed to texts" : "No texts"}</Row>
        <Row label="Turn">{compactDuration(r.durationMin)}</Row>
        <Row label="Booked">{formatDateTime(r.createdAt, tz)}</Row>
      </Section>

      {/* 7. history */}
      {history.length > 0 && (
        <Section title="History">
          <ol className="flex flex-col gap-1">
            {history.map((a) => (
              <li key={a.id} className="flex gap-3">
                <span className="tabular w-[64px] shrink-0 text-text-secondary">{formatTime(a.at, tz)}</span>
                <span className="min-w-0">{a.summary}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </DetailShell>
  );
}

/** "hold-v1" -> "card hold policy, version 1"; anything else is shown as "policy <id>". */
export function policyVersionLabel(v: string): string {
  const m = /^(hold|deposit)-v(\d+)$/.exec(v);
  if (!m) return `policy ${v}`;
  return `${m[1] === "hold" ? "card hold" : "deposit"} policy, version ${m[2]}`;
}

function paymentStatusText(s: string): string {
  switch (s) {
    case "card_saved":
      return "Card saved, not charged";
    case "deposit_paid":
      return "Deposit paid";
    case "released":
      return "Hold released";
    case "refunded":
      return "Deposit refunded";
    case "fee_charged":
      return "Fee charged";
    case "forfeited":
      return "Deposit kept";
    default:
      return "None";
  }
}

// ------------------------------------------------------------------ table

export function TableDetail({ id, docked, onClose }: { id: ID; docked: boolean; onClose: () => void }) {
  const h = useHost();
  const { snap, tz, isToday, date, nowMs, runner } = h;
  const toast = useToast();
  const t = tableById(snap, id);
  if (!t) {
    return (
      <DetailShell title="Table" docked={docked} onClose={onClose}>
        <p className="text-subhead text-text-secondary">This table is not on this floor any more.</p>
      </DetailShell>
    );
  }
  const state = tableStateFor(snap, t.id);
  const visit = isToday && state?.visitId ? (snap.visits.find((v) => v.id === state.visitId) ?? null) : null;
  const hold = isToday && state?.holdId ? (snap.holds.find((x) => x.id === state.holdId) ?? null) : null;
  const res = snap.reservations
    .filter(
      (r) =>
        r.date === date &&
        r.tableIds.includes(t.id) &&
        ["booked", "confirmed", "arrived"].includes(r.status),
    )
    .sort((a, b) => ms(a.startsAt) - ms(b.startsAt));
  const visitRes = visit?.reservationId ? (snap.reservations.find((r) => r.id === visit.reservationId) ?? null) : null;
  const name = visit ? visitName(snap, visit) : "";
  const status: StatusKind = isToday ? (state?.status ?? "open") : "open";
  const freeToday = state?.freeUntil && localDateOf(state.freeUntil, tz) === date ? state.freeUntil : null;
  const freeMin = freeToday ? Math.max(0, Math.round((ms(freeToday) - nowMs) / MINUTE_MS)) : null;

  async function release() {
    if (!hold) return;
    const ok = await runner.run(`hold:${hold.id}`, () => actions.hold.release(hold.id));
    if (ok) toast.success(`${t!.name} released.`, "It can take walk-ins and online bookings again.");
  }

  return (
    <DetailShell title={`Table ${t.name}`} docked={docked} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="tabular text-title-2">{t.name}</p>
        <span className="tabular text-subhead text-text-secondary">
          {seatsText(t)} seats · {snap.config.areas.find((a) => a.id === t.areaId)?.name ?? ""}
        </span>
        {isToday && <StatusPill kind={status} />}
      </div>
      {isToday && state && !visit && status !== "held" && (
        <p className="tabular mt-1 text-subhead text-text-secondary">
          {freeToday ? `Free until ${formatTime(freeToday, tz)} · ${compactDuration(freeMin ?? 0)}` : "Free for the rest of the night"}
        </p>
      )}

      {visit && (
        <Section title="Seated now">
          <p className="text-headline">
            {visitRes ? (
              <button
                type="button"
                className="min-h-11 rounded-[6px] text-left underline-offset-2 outline-none hover:underline focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
                onClick={(e) => h.openDetail({ kind: "reservation", id: visitRes.id }, e.currentTarget)}
              >
                {name}
              </button>
            ) : (
              name
            )}
          </p>
          <GuestHeadsUp r={visitRes} guestId={visit.guestId ?? visitRes?.guestId ?? null} showNotes />
          {(visit.guestId ?? visitRes?.guestId) ? (
            <div className="mt-1.5">
              <GuestTags guestId={(visit.guestId ?? visitRes?.guestId)!} max={4} omitAllergy />
            </div>
          ) : null}
          <Row label="Party">{visit.partySize}</Row>
          <Row label="Seated">{formatTime(visit.seatedAt, tz)}</Row>
          <Row label="Expected to leave">{formatTime(visit.expectedEndAt, tz)}</Row>
          {state?.minutesRemaining !== null && state?.minutesRemaining !== undefined && (
            <Row label="Turn">
              <span className={state.minutesRemaining < 0 ? "text-status-over-turn-text" : ""}>{formatCountdown(state.minutesRemaining)}</span>
            </Row>
          )}
          {visit.tableIds.length > 1 && <Row label="Joined">{tableLabel(snap, visit.tableIds)}</Row>}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="filled" loading={runner.isPending(`clear:${visit.id}`)} onClick={() => h.clearVisit(visit)}>
              Clear table
            </Button>
            <Button
              variant="tinted"
              disabled={h.seatActive}
              onClick={(e) => h.startSeat(seatRequestFor(snap, "move", visitRes, visit, name), e.currentTarget)}
            >
              Move
            </Button>
            <Button variant="gray" loading={runner.isPending(`extend:${visit.id}`)} onClick={() => h.extendVisit(visit)}>
              Extend 15 min
            </Button>
          </div>
        </Section>
      )}

      {hold && (
        <Section title="Held">
          <p className="font-semibold">{hold.reason}</p>
          <Row label="From">{formatTime(hold.startsAt, tz)}</Row>
          <Row label="Until">{formatTime(hold.endsAt, tz)}</Row>
          <p className="mt-1 text-footnote text-text-secondary">Released automatically {snap.config.bookingRules.holdReleaseMin / 60} h before the hold starts (rule).</p>
          <Button variant="tinted" size="sm" className="mt-2" loading={runner.isPending(`hold:${hold.id}`)} onClick={() => void release()}>
            Release hold
          </Button>
        </Section>
      )}

      <Section title={isToday ? "Next on this table today" : `Bookings on ${formatLocalDate(date)}`}>
        {res.length === 0 ? (
          <p className="text-text-secondary">{isToday ? "Nothing else booked tonight." : "No bookings on this day."}</p>
        ) : (
          <ul className="-mx-1.5 flex flex-col">
            {res.map((r) => {
              const g = guestById(snap, r.guestId);
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={(e) => h.openDetail({ kind: "reservation", id: r.id }, e.currentTarget)}
                    className="flex min-h-11 w-full items-center gap-3 rounded-[8px] px-1.5 text-left outline-none hover:bg-fill focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
                  >
                    <span className="tabular w-[64px] shrink-0 font-semibold">{formatTime(r.startsAt, tz)}</span>
                    <span className="min-w-0 flex-1 truncate">{guestName(g)}</span>
                    <span className="tabular text-text-secondary">{r.partySize}</span>
                    <Icon name="chevron-right" size={16} className="text-text-tertiary" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </DetailShell>
  );
}
