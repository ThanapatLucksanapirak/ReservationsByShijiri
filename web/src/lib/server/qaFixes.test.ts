/**
 * Regression tests for the QA fix batch "fix-platform" (docs/build/TRIAGE.md).
 * Each describe names the finding it covers.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { evaluateRules } from "@/features/ops/engine";
import { businessDateOf, businessDayEndMs } from "@/lib/domain/businessDay";
import { addDays, addMinutes } from "@/lib/domain/time";
import type { ErrorCode, SlotTakenDetails, TableUnavailableDetails } from "@/lib/domain/types";
import * as cmd from "./commands";
import { DomainError } from "./errors";
import { buildSnapshot, toPublicReservation, toPublicWaitlistStatus, waitQuote } from "./queries";
import { assertNoOverlappingLocks } from "./seed";
import { getConfig, nowIso, type Store } from "./store";
import { DAY, REAL_NOW, at, bookingBody, makeStore, tid } from "./testkit";

const LOC = "loc_demo";
const FUTURE = "2026-12-15";

function expectError(fn: () => unknown, code: ErrorCode): DomainError {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(DomainError);
    expect((err as DomainError).code).toBe(code);
    return err as DomainError;
  }
  throw new Error(`expected ${code} but nothing was thrown`);
}
const details = (e: DomainError) => e.details as TableUnavailableDetails;
const res = (s: Store, id: string) => s.reservations.find((r) => r.id === id)!;
const byTime = (s: Store, time: string, date = DAY) =>
  s.reservations.find((r) => r.startsAt === at(time, date) && ["booked", "confirmed", "arrived"].includes(r.status))!;
function setClock(s: Store, iso: string): void {
  s.clock.offsetMs = Date.parse(iso) - REAL_NOW;
}
/** One server tick, exactly as POST /api/ops/tick does it. */
function tick(s: Store) {
  const closed = cmd.closeOutPastDays(s, LOC);
  const snap = buildSnapshot(s, LOC);
  const effects = evaluateRules({ ...snap, now: snap.clock.now });
  cmd.applyRuleEffects(s, LOC, effects);
  return { closed, effects };
}

let s: Store;
beforeEach(() => {
  s = makeStore();
});

describe("glitches-03: capacity is a hard rule, allowShort or not", () => {
  it("walk-in of 8 at T1 (seats 2) is refused with party_too_large", () => {
    for (const allowShort of [true, false]) {
      const e = expectError(() => cmd.seatWalkIn(s, { locationId: LOC, partySize: 8, tableIds: [tid("T1")], allowShort }), "TABLE_UNAVAILABLE");
      expect(e.status).toBe(409);
      expect(e.message).toBe("T1 seats 2. This party is 8.");
      expect(details(e)).toMatchObject({ reason: "party_too_large", maxSeats: 2, partySize: 8, canAllowShort: false });
    }
    expect(s.visits.some((v) => v.partySize === 8)).toBe(false);
  });

  it("seating a party of 5 at T7 (seats 4) is refused; a combination's own maxSeats counts", () => {
    const r = byTime(s, "20:00"); // party of 5, T5 + T6
    cmd.reservationAction(s, r.id, { action: "arrive" });
    for (const allowShort of [true, false]) {
      const e = expectError(() => cmd.reservationAction(s, r.id, { action: "seat", tableIds: [tid("T7")], allowShort }), "TABLE_UNAVAILABLE");
      expect(e.message).toBe("T7 seats 4. This party is 5.");
      expect(details(e).reason).toBe("party_too_large");
    }
    expect(res(s, r.id).status).toBe("arrived");
    // T1 + T2 is a predefined combination of max 4: its maxSeats wins over the table sum.
    const e = expectError(() => cmd.reservationAction(s, r.id, { action: "move", tableIds: [tid("T1"), tid("T2")] }), "TABLE_UNAVAILABLE");
    expect(e.message).toBe("T1 + T2 seats 4. This party is 5.");
  });

  it("moving a seated party to a smaller table is refused", () => {
    const e = expectError(() => cmd.visitAction(s, "vis_2", { action: "move", tableIds: [tid("P2")], allowShort: true }), "TABLE_UNAVAILABLE");
    expect(e.message).toBe("P2 seats 2. This party is 4.");
  });

  it("without allowShort a big-enough table that is only free for a while still reports 'short'", () => {
    // T7 is booked at 6:30 PM: a party of 4 now only gets 50 min there.
    const e = expectError(() => cmd.seatWalkIn(s, { locationId: LOC, partySize: 4, tableIds: [tid("T7")] }), "TABLE_UNAVAILABLE");
    expect(details(e)).toMatchObject({ reason: "short", canAllowShort: true });
  });
});

describe("glitches-01: staff booking for a party nobody can seat", () => {
  it("says so before pacing, and overridePacing cannot override it", () => {
    for (const overridePacing of [false, true]) {
      const e = expectError(
        () => cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("19:00", "2026-12-12"), partySize: 20, guestId: "gst_2", overridePacing }),
        "TABLE_UNAVAILABLE",
      );
      expect(e.message).toBe("No table or combination seats a party of 20. The largest is 12.");
      expect(details(e)).toMatchObject({ reason: "party_too_large", maxSeats: 12, partySize: 20 });
    }
  });

  it("a party that fits a combination but finds it busy gets a staff-worded no_table message", () => {
    const e = expectError(() => cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("18:00"), partySize: 12, guestId: "gst_2", overridePacing: true }), "SLOT_TAKEN");
    expect((e.details as SlotTakenDetails).reason).toBe("no_table");
    expect(e.message).toBe("No table or combination that seats 12 is free at 6:00 PM. Please choose another time.");
  });

  it("explicit tables that are too small are refused the same way", () => {
    const e = expectError(
      () => cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("19:00", FUTURE), partySize: 6, guestId: "gst_2", tableIds: [tid("T1")] }),
      "TABLE_UNAVAILABLE",
    );
    expect(e.message).toBe("T1 seats 2. This party is 6.");
  });
});

describe("usability-03: undo a seat while the visit is open", () => {
  it("seated -> arrived: visit removed, tables freed, arrival kept, original lock restored, audited", () => {
    const r = byTime(s, "17:45"); // Sofia: arrived, T3
    const arrivedAt = r.arrivedAt;
    const lockBefore = s.reservationTables.filter((l) => l.reservationId === r.id).map((l) => ({ ...l }));
    const { visit } = cmd.reservationAction(s, r.id, { action: "seat", tableIds: [tid("T7")], allowShort: true });
    expect(buildSnapshot(s, LOC).tableStates.find((t) => t.tableId === tid("T7"))?.status).toBe("seated");
    const v0 = s.version;
    const out = cmd.reservationAction(s, r.id, { action: "undo" });
    expect(out.reservation).toMatchObject({ status: "arrived", arrivedAt, seatedAt: null, previousStatus: "confirmed", tableIds: [tid("T3")] });
    expect(s.visits.some((v) => v.id === visit!.id)).toBe(false);
    expect(s.reservationTables.filter((l) => l.reservationId === r.id)).toEqual(lockBefore);
    expect(buildSnapshot(s, LOC).tableStates.find((t) => t.tableId === tid("T7"))?.status).not.toBe("seated");
    expect(s.audit.at(-1)).toMatchObject({ action: "reservation.undo", entityId: r.id });
    expect(s.audit.at(-1)?.summary).toContain("Undid seating");
    expect(s.version).toBe(v0 + 1);
    assertNoOverlappingLocks(s);
    // A second undo goes back to the pre-arrival status, as before.
    expect(cmd.reservationAction(s, r.id, { action: "undo" }).reservation.status).toBe("confirmed");
  });

  it("is refused once the visit has finished", () => {
    const r = byTime(s, "17:45");
    cmd.reservationAction(s, r.id, { action: "seat" });
    cmd.reservationAction(s, r.id, { action: "finish" });
    const e = expectError(() => cmd.reservationAction(s, r.id, { action: "undo" }), "INVALID_TRANSITION");
    expect(e.message).toBe("This reservation has already finished, so it can no longer be undone.");
  });
});

describe("usability-02 / glitches-04: grace period and late guest cancel", () => {
  it("the public view carries holdUntil = startsAt + no-show grace", () => {
    const r = res(s, "res_4"); // 5:30 PM, clock 5:40 PM
    expect(toPublicReservation(s, r).holdUntil).toBe(addMinutes(r.startsAt, 20));
  });

  it("a guest cannot cancel (or change) a reservation that has started; the fee is untouched", () => {
    const r = res(s, "res_4");
    const payment = { ...r.payment };
    const e = expectError(() => cmd.cancelReservation(s, r.id, { actor: "guest" }), "INVALID_TRANSITION");
    expect(e.message).toBe("This reservation has already started. Please call us.");
    expect(r.status).toBe("confirmed");
    expect(r.payment).toEqual(payment);
    expectError(() => cmd.modifyPublicReservation(s, r, { notes: "late" }), "INVALID_TRANSITION");
    // Staff still can.
    expect(cmd.cancelReservation(s, r.id, { actor: "staff" }).reservation.status).toBe("cancelled");
  });
});

describe("stress-02 / glitches-07: end of day", () => {
  it("no-show prompts keep coming after the booking's slot has ended (23:30 same day)", () => {
    setClock(s, at("23:30"));
    const { closed, effects } = tick(s);
    expect(closed.total).toBe(0); // still the same business day
    const prompts = effects.filter((e) => e.type === "raise_alert" && e.alert.kind === "no_show_prompt");
    expect(prompts.length).toBeGreaterThanOrEqual(5);
    expect(s.alerts.some((a) => a.key === "no_show_prompt:res_4" && a.status === "active")).toBe(true);
  });

  it("+3 day jump: past bookings become no-shows (no fee), waitlist expires, visits finish, locks released", () => {
    const pastBooked = s.reservations.filter((r) => ["booked", "confirmed"].includes(r.status) && r.date <= addDays(DAY, 2)).map((r) => r.id);
    const holdRes = pastBooked.map((id) => res(s, id)).find((r) => r.payment.status === "card_saved")!;
    expect(holdRes).toBeTruthy();
    const future = cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("19:00", addDays(DAY, 10)), partySize: 2, guestId: "gst_2" }).reservation;
    cmd.setDemoClock(s, { advanceMin: 3 * 24 * 60 });
    const { closed, effects } = tick(s);

    expect(closed.noShows).toBe(pastBooked.length);
    expect(closed.visitsFinished).toBe(3); // vis_1, vis_2 and the patio walk-in
    expect(closed.waitlistExpired).toBeGreaterThanOrEqual(3);
    for (const id of pastBooked) {
      const r = res(s, id);
      expect(r.status).toBe("no_show");
      expect(s.reservationTables.some((l) => l.reservationId === id)).toBe(false);
    }
    // No fee charged automatically; left pending for staff.
    expect(res(s, holdRes.id).payment).toMatchObject({ status: "card_saved", feePending: true });
    expect(s.audit.filter((a) => a.summary.includes("auto-closed at end of day")).length).toBe(closed.total);
    expect(s.audit.find((a) => a.entityId === holdRes.id && a.action === "reservation.auto_no_show")).toMatchObject({ actor: "system" });
    expect(s.waitlist.filter((w) => w.status === "waiting" || w.status === "notified")).toEqual([]);
    expect(s.visits.filter((v) => v.status === "seated")).toEqual([]);
    expect(s.reservations.filter((r) => ["booked", "confirmed", "arrived", "seated"].includes(r.status)).map((r) => r.id)).toEqual([future.id]);
    // No stale prompts flood in, and nothing old stays active.
    expect(effects.filter((e) => e.type === "raise_alert")).toEqual([]);
    expect(s.alerts.filter((a) => a.status === "active")).toEqual([]);
    // Idempotent.
    const v = s.version;
    expect(tick(s).closed.total).toBe(0);
    expect(s.version).toBe(v);
    // Staff can review the fee, or undo the automatic no-show.
    expect(cmd.reservationAction(s, holdRes.id, { action: "waive_fee" }).reservation.payment).toMatchObject({ status: "released", feePending: false });
    assertNoOverlappingLocks(s);
  });

  it("at midnight tonight is not over: unresolved bookings stay on tonight's list (E2), closed at 4:00 AM with no fee", () => {
    setClock(s, at("00:30", addDays(DAY, 1)));
    expect(tick(s).closed.total).toBe(0);
    expect(res(s, "res_4").status).toBe("confirmed"); // still unresolved and visible tonight
    expect(buildSnapshot(s, LOC).today).toBe(DAY);
    setClock(s, at("04:00", addDays(DAY, 1)));
    const { closed } = tick(s);
    expect(closed.noShows).toBeGreaterThan(0);
    expect(buildSnapshot(s, LOC).today).toBe(addDays(DAY, 1));
    expect(res(s, "res_4").status).toBe("no_show");
    // Tomorrow's 6:00 PM booking is now today's: untouched.
    expect(byTime(s, "18:00", addDays(DAY, 1)).status).toBe("confirmed");
  });

  it("business days follow the service close, not just midnight", () => {
    const cfg = getConfig(s, LOC);
    // Dinner closes 11 PM: "tonight" still lasts until 4:00 AM.
    expect(businessDayEndMs(cfg, DAY)).toBe(Date.parse(at("04:00", addDays(DAY, 1))));
    expect(businessDateOf(cfg, at("01:30", addDays(DAY, 1)))).toBe(DAY);
    expect(businessDateOf(cfg, at("04:00", addDays(DAY, 1)))).toBe(addDays(DAY, 1));
    // A late service closing 4 AM keeps the day open for a grace hour after it.
    cfg.servicePeriods = cfg.servicePeriods.map((p) => ({ ...p, closesAt: "04:00" }));
    expect(businessDateOf(cfg, at("04:30", addDays(DAY, 1)))).toBe(DAY);
    expect(businessDateOf(cfg, at("05:00", addDays(DAY, 1)))).toBe(addDays(DAY, 1));
  });
});

describe("stress-01: capped waitlist quote everywhere it is shown", () => {
  it("a long list caps the quote, the stored entry and the public status", () => {
    for (let i = 0; i < 40; i++) cmd.addToWaitlist(s, { locationId: LOC, name: `P${i}`, partySize: 1 + (i % 6), smsConsent: false });
    const q = waitQuote(s, { locationId: LOC, partySize: 2 });
    expect(q).toMatchObject({ capped: true, minLow: 120, minHigh: 120 });
    const entry = cmd.addToWaitlist(s, { locationId: LOC, name: "Last", partySize: 2, smsConsent: false });
    expect(entry).toMatchObject({ quoteCapped: true, quotedMinLow: 120, quotedMinHigh: 120 });
    expect(toPublicWaitlistStatus(s, entry)).toMatchObject({ capped: true, minLow: 120, minHigh: 120 });
    // A host-typed quote is not "capped".
    const typed = cmd.addToWaitlist(s, { locationId: LOC, name: "Typed", partySize: 2, smsConsent: false, quotedMinLow: 90 });
    expect(typed.quoteCapped).toBeUndefined();
  });
});

describe("stress-03 / glitches-08: bounded snapshot", () => {
  it("drops history before yesterday, keeps live and future rows, caps outbox / audit at 100", () => {
    for (let i = 0; i < 150; i++) cmd.setDemoClock(s, { advanceMin: i % 2 ? 1 : -1 }); // 150 audit rows
    const far = cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("19:00", addDays(DAY, 45)), partySize: 2, guestId: "gst_2" }).reservation;
    cmd.setDemoClock(s, { advanceMin: 3 * 24 * 60 });
    cmd.closeOutPastDays(s, LOC);
    const snap = buildSnapshot(s, LOC);
    expect(snap.audit.length).toBe(100);
    expect(snap.audit.at(-1)?.id).toBe(s.audit.at(-1)?.id); // the newest rows
    expect(snap.outbox.length).toBeLessThanOrEqual(100);
    // Today is DAY+3: DAY's rows are gone, DAY+2's (yesterday) stay, the far-future booking stays.
    expect(snap.reservations.some((r) => r.date === DAY)).toBe(false);
    expect(snap.reservations.some((r) => r.date === addDays(DAY, 2))).toBe(true);
    expect(snap.reservations.some((r) => r.id === far.id)).toBe(true);
    expect(snap.visits).toEqual([]);
    // Guests: only those on the rows sent.
    const ids = new Set([...snap.reservations, ...snap.visits, ...snap.waitlist].map((x) => x.guestId).filter(Boolean));
    expect(snap.guests.every((g) => ids.has(g.id))).toBe(true);
    expect(snap.guests.length).toBe(ids.size);
    // The store itself keeps everything.
    expect(s.reservations.some((r) => r.date === DAY)).toBe(true);
  });

  it("on the seed day nothing live is dropped", () => {
    const snap = buildSnapshot(s, LOC);
    expect(snap.reservations.length).toBe(s.reservations.length);
    expect(snap.waitlist.length).toBe(s.waitlist.length);
    expect(snap.visits.length).toBe(s.visits.length);
  });
});

describe("stress-05 / glitches-09: idempotency fingerprint (staff)", () => {
  it("same key + different party is a 409 IDEMPOTENCY_CONFLICT; same payload replays", () => {
    const body = { idempotencyKey: "staff-key-fp-01", locationId: LOC, startsAt: at("19:00", FUTURE), partySize: 2, guestId: "gst_2" };
    const a = cmd.createStaffReservation(s, body);
    expect(cmd.createStaffReservation(s, body)).toMatchObject({ replayed: true, reservation: { id: a.reservation.id } });
    const e = expectError(() => cmd.createStaffReservation(s, { ...body, partySize: 4 }), "IDEMPOTENCY_CONFLICT");
    expect(e.status).toBe(409);
  });
});

describe("stress-06: API hygiene in commands", () => {
  it("an unknown role is a 400 and nothing changes", () => {
    const r = byTime(s, "18:00");
    const v = s.version;
    const e = expectError(() => cmd.reservationAction(s, r.id, { action: "cancel", role: "hacker" as never }), "VALIDATION");
    expect(e.message).toBe('Role must be "owner", "manager" or "host".');
    expect(r.status).toBe("booked");
    expect(s.version).toBe(v);
    expectError(() => cmd.seatWalkIn(s, { locationId: LOC, partySize: 2, tableIds: [tid("T4")], role: "root" as never }), "VALIDATION");
    expectError(() => cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("19:00", FUTURE), partySize: 2, guestId: "gst_2", role: "x" as never }), "VALIDATION");
    expect(s.version).toBe(v);
    expect(cmd.reservationAction(s, r.id, { action: "confirm", role: "manager" }).reservation.status).toBe("confirmed");
  });
});

describe("glitches-10: same-day cutoff message", () => {
  it("a slot inside the cutoff names the rule", () => {
    const e = expectError(() => cmd.createPublicReservation(s, bookingBody({ startsAt: at("18:15") })), "SLOT_TAKEN");
    expect(e.message).toBe("Online booking closes 60 minutes before each time. Please call us.");
    expect((e.details as SlotTakenDetails).reason).toBe("cutoff");
  });
  it("an off-grid time inside the cutoff names the rule too", () => {
    const e = expectError(() => cmd.createPublicReservation(s, bookingBody({ startsAt: "2026-12-11T22:50:00Z" })), "VALIDATION");
    expect(e.message).toBe("Online booking closes 60 minutes before each time. Please call us.");
  });
});

describe("glitches-06: plain INVALID_TRANSITION copy", () => {
  it("never shows raw action names", () => {
    const r = byTime(s, "17:45");
    cmd.reservationAction(s, r.id, { action: "cancel" });
    const e = expectError(() => cmd.reservationAction(s, r.id, { action: "seat", tableIds: [tid("T3")] }), "INVALID_TRANSITION");
    expect(e.message).toBe("This reservation was cancelled, so it can no longer be seated.");
    const b = byTime(s, "18:00");
    expect(expectError(() => cmd.reservationAction(s, b.id, { action: "finish" }), "INVALID_TRANSITION").message).toBe(
      "This reservation is not here yet, so it cannot be finished right now.",
    );
    const noShow = expectError(() => cmd.reservationAction(s, b.id, { action: "charge_fee" }), "INVALID_TRANSITION");
    expect(noShow.message).not.toMatch(/"|_/);
  });
});

it("nowIso sanity for this file", () => {
  expect(nowIso(s)).toBe(at("17:40"));
});
