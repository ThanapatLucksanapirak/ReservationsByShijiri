import { beforeEach, describe, expect, it } from "vitest";
import { addDays, addMinutes } from "@/lib/domain/time";
import type { ErrorCode, SlotTakenDetails, TableUnavailableDetails } from "@/lib/domain/types";
import * as cmd from "./commands";
import { DomainError } from "./errors";
import { buildSnapshot, publicAvailability, publicLocations, toPublicReservation, toPublicWaitlistStatus, waitQuote } from "./queries";
import { assertNoOverlappingLocks } from "./seed";
import { getConfig, nowIso, type Store } from "./store";
import { DAY, at, bookingBody, makeStore, tid } from "./testkit";

const LOC = "loc_demo";
const FUTURE = "2026-12-15"; // Tuesday, 4 days out: empty book, outside every cancel window
const TOMORROW = addDays(DAY, 1);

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

/** A second location with ONE 2-top, no pacing: "the last table" is easy to reason about. */
function oneTableLocation(s: Store): { locationId: string; tableId: string } {
  const loc = cmd.createLocation(s, { name: "One Table" });
  const cfg = getConfig(s, loc.id);
  const table = cfg.tables.find((t) => t.name === "T1")!;
  cmd.saveConfig(s, loc.id, {
    tables: [table],
    combinations: [],
    servicePeriods: cfg.servicePeriods.map((p) => ({ ...p, maxCoversPerSlot: null, maxPartiesPerSlot: null })),
  });
  return { locationId: loc.id, tableId: table.id };
}

let s: Store;
beforeEach(() => {
  s = makeStore();
});

describe("createPublicReservation", () => {
  it("books, locks a table, queues mock messages, audits and bumps the version", () => {
    const v0 = s.version;
    const outbox0 = s.outbox.length;
    const { reservation: r, replayed } = cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE) }), { ip: "203.0.113.9" });
    expect(replayed).toBe(false);
    expect(r).toMatchObject({ status: "booked", source: "online", date: FUTURE, partySize: 2, durationMin: 120, endsAt: at("21:00", FUTURE) });
    expect(r.code).toMatch(/^SHJ-[A-Z0-9]{4}$/);
    expect(r.tableIds).toEqual([tid("T1")]); // best fit: first 2-top
    expect(s.reservationTables.filter((l) => l.reservationId === r.id)).toEqual([
      expect.objectContaining({ tableId: tid("T1"), startsAt: r.startsAt, endsAt: r.endsAt }),
    ]);
    expect(r.payment).toMatchObject({ kind: "card_hold", status: "card_saved", amountCents: 5000, cardLabel: "Test card •••• 1111" });
    expect(r.policyConsent).toMatchObject({ policyVersion: "hold-v1", ip: "203.0.113.9", agreedAt: nowIso(s) });
    expect(r.policyConsent?.text).toContain("$25 per guest");
    const sent = s.outbox.slice(outbox0);
    expect(sent.map((m) => [m.channel, m.kind, m.status])).toEqual([
      ["sms", "booking_confirmation", "mock_sent"],
      ["email", "booking_confirmation", "mock_sent"],
    ]);
    expect(sent[0].body).toContain(`/r/${r.manageToken}`);
    expect(s.audit.at(-1)).toMatchObject({ action: "reservation.create", actor: "guest", entityId: r.id });
    expect(s.version).toBe(v0 + 1);
    assertNoOverlappingLocks(s);
  });

  it("idempotency: the same key twice returns the original and writes ONE reservation", () => {
    const body = bookingBody({ startsAt: at("19:00", FUTURE) });
    const count0 = s.reservations.length;
    const first = cmd.createPublicReservation(s, body);
    const v = s.version;
    const second = cmd.createPublicReservation(s, body);
    expect(second.replayed).toBe(true);
    expect(second.reservation).toBe(first.reservation);
    expect(s.reservations.length).toBe(count0 + 1);
    expect(s.version).toBe(v); // nothing written
    // The same key with a DIFFERENT payload is refused, never silently replayed (stress-05 / glitches-09).
    const err = expectError(() => cmd.createPublicReservation(s, { ...body, partySize: 4 }), "IDEMPOTENCY_CONFLICT");
    expect(err.status).toBe(409);
    expectError(() => cmd.createPublicReservation(s, { ...body, startsAt: at("19:30", FUTURE) }), "IDEMPOTENCY_CONFLICT");
    expectError(() => cmd.createPublicReservation(s, { ...body, guest: { ...body.guest, phone: "(555) 010-9999" } }), "IDEMPOTENCY_CONFLICT");
    expect(s.reservations.length).toBe(count0 + 1);
    // Same payload with cosmetic differences (phone formatting, email case) still replays.
    const again = cmd.createPublicReservation(s, {
      ...body,
      guest: { ...body.guest, phone: body.guest.phone.replace(/[^0-9]/g, ""), email: body.guest.email?.toUpperCase() },
    });
    expect(again).toMatchObject({ replayed: true, reservation: { id: first.reservation.id } });
  });

  it("RACE: 10 concurrent requests for the last table -> exactly one success, nine SLOT_TAKEN", async () => {
    const { locationId, tableId } = oneTableLocation(s);
    const results = await Promise.all(
      Array.from({ length: 10 }, async (_, i) => {
        await Promise.resolve(); // let every request get in line first
        try {
          return cmd.createPublicReservation(s, bookingBody({ locationId, startsAt: at("19:00", FUTURE), guest: { firstName: `Racer${i}`, lastName: "Test", phone: `(555) 010-20${String(i).padStart(2, "0")}` } }));
        } catch (err) {
          return err as DomainError;
        }
      }),
    );
    const ok = results.filter((r) => !(r instanceof DomainError));
    const failed = results.filter((r): r is DomainError => r instanceof DomainError);
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(9);
    expect(failed.every((e) => e.code === "SLOT_TAKEN" && e.status === 409)).toBe(true);
    const locks = s.reservationTables.filter((l) => l.tableId === tableId);
    expect(locks).toHaveLength(1);
    expect(s.reservations.filter((r) => r.locationId === locationId)).toHaveLength(1);
    assertNoOverlappingLocks(s);
  });

  it("RACE on the seeded floor: 12 parties of 2 want 19:00 -> pacing lets 4 in, never a double-booked table", () => {
    const outcomes = Array.from({ length: 12 }, () => {
      try {
        cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE) }));
        return "ok";
      } catch (err) {
        return (err as DomainError).code;
      }
    });
    expect(outcomes.filter((o) => o === "ok")).toHaveLength(4); // maxPartiesPerSlot
    expect(outcomes.filter((o) => o === "SLOT_TAKEN")).toHaveLength(8);
    const tables = s.reservations.filter((r) => r.date === FUTURE).map((r) => r.tableIds[0]);
    expect(new Set(tables).size).toBe(4);
    assertNoOverlappingLocks(s);
  });

  it("SLOT_TAKEN carries nearby alternatives", () => {
    const { locationId } = oneTableLocation(s);
    cmd.createPublicReservation(s, bookingBody({ locationId, startsAt: at("19:00", FUTURE) }));
    const err = expectError(() => cmd.createPublicReservation(s, bookingBody({ locationId, startsAt: at("19:30", FUTURE) })), "SLOT_TAKEN");
    const details = err.details as SlotTakenDetails;
    expect(details.reason).toBe("no_table");
    expect(details.alternatives.map((a) => a.localTime)).toEqual(["17:00", "21:00"]);
    expect(details.alternatives.every((a) => a.available)).toBe(true);
  });

  it("validates input and reports field errors", () => {
    const fields = (e: DomainError) => (e.details as { fields: Record<string, string> }).fields;
    const bad = expectError(
      () => cmd.createPublicReservation(s, bookingBody({ guest: { firstName: "", lastName: "X", phone: "123", email: "nope" } })),
      "VALIDATION",
    );
    expect(Object.keys(fields(bad)).sort()).toEqual(["guest.email", "guest.firstName", "guest.phone"]);
    expect(bad.status).toBe(400);
    expect(fields(expectError(() => cmd.createPublicReservation(s, bookingBody({ partySize: 9 })), "VALIDATION")).partySize).toMatch(/please call us/);
    expect(fields(expectError(() => cmd.createPublicReservation(s, bookingBody({ policyAgreed: false })), "VALIDATION")).policyAgreed).toBeDefined();
    expect(fields(expectError(() => cmd.createPublicReservation(s, bookingBody({ mockPayment: undefined })), "VALIDATION")).mockPayment).toBeDefined();
    expect(fields(expectError(() => cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:07", FUTURE) })), "VALIDATION")).startsAt).toMatch(/not a bookable time/);
    expect(fields(expectError(() => cmd.createPublicReservation(s, bookingBody({ startsAt: at("17:00") })), "VALIDATION")).startsAt).toMatch(/passed/);
    expectError(() => cmd.createPublicReservation(s, bookingBody({ idempotencyKey: "short" })), "VALIDATION");
    expectError(() => cmd.createPublicReservation(s, bookingBody({ locationId: "loc_nope" })), "NOT_FOUND");
    expectError(() => cmd.createPublicReservation(s, bookingBody({ startsAt: at("18:30") })), "SLOT_TAKEN"); // inside the 60 min cutoff
    expect(s.reservations.filter((r) => r.date === FUTURE)).toHaveLength(0); // nothing leaked
  });

  it("a party of 6 pays the mock deposit; SMS without consent is skipped, email still goes", () => {
    const n = s.outbox.length;
    const { reservation: r } = cmd.createPublicReservation(s, bookingBody({ partySize: 6, smsConsent: false, startsAt: at("19:00", FUTURE) }));
    expect(r.payment).toMatchObject({ kind: "deposit", status: "deposit_paid", amountCents: 12000 });
    expect(r.tableIds).toEqual([tid("T8")]); // the 6-top, not a combination
    expect(r.durationMin).toBe(180);
    expect(s.outbox.slice(n).map((m) => [m.channel, m.status])).toEqual([
      ["sms", "skipped_no_consent"],
      ["email", "mock_sent"],
    ]);
  });

  it("finds an existing guest by phone instead of creating a duplicate", () => {
    const guests = s.guests.length;
    const { reservation: r } = cmd.createPublicReservation(
      s,
      bookingBody({ startsAt: at("19:00", FUTURE), guest: { firstName: "Ava", lastName: "M", phone: "555-010-0101" } }),
    );
    expect(r.guestId).toBe("gst_1");
    expect(s.guests.length).toBe(guests);
  });
});

describe("createStaffReservation", () => {
  it("bypasses the same-day cutoff and the online party limit, with no payment", () => {
    const { reservation: r } = cmd.createStaffReservation(s, {
      locationId: LOC, startsAt: at("18:15"), partySize: 2, guest: { firstName: "Phone", lastName: "Guest", phone: "(555) 010-3001" }, source: "phone",
    });
    expect(r).toMatchObject({ source: "phone", status: "booked" });
    expect(r.payment.kind).toBe("none");
    const big = cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("18:00", FUTURE), partySize: 9, guestId: "gst_8" }).reservation;
    expect(big.tableIds).toEqual([tid("T7"), tid("T8")]);
    expect(big.durationMin).toBe(240);
    assertNoOverlappingLocks(s);
  });

  it("still never double-books: explicit busy tables are refused", () => {
    const err = expectError(
      () => cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("19:00"), partySize: 2, guestId: "gst_2", tableIds: [tid("T8")] }),
      "TABLE_UNAVAILABLE",
    );
    expect((err.details as TableUnavailableDetails).reason).toBe("occupied");
    const ok = cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("20:15"), partySize: 2, guestId: "gst_2", tableIds: [tid("T4")] });
    expect(ok.reservation.tableIds).toEqual([tid("T4")]);
  });

  it("respects pacing unless the host overrides it", () => {
    const body = { locationId: LOC, startsAt: at("19:00", TOMORROW), partySize: 2, guestId: "gst_3" };
    expectError(() => cmd.createStaffReservation(s, body), "SLOT_TAKEN");
    expect(cmd.createStaffReservation(s, { ...body, overridePacing: true }).reservation.status).toBe("booked");
  });

  it("supports an idempotency key and validates the guest", () => {
    const body = { idempotencyKey: "staff-key-0001", locationId: LOC, startsAt: at("19:00", FUTURE), partySize: 2, guestId: "gst_2" };
    const a = cmd.createStaffReservation(s, body);
    expect(cmd.createStaffReservation(s, body)).toMatchObject({ replayed: true, reservation: { id: a.reservation.id } });
    expectError(() => cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("19:00", FUTURE), partySize: 2 }), "VALIDATION");
    expectError(() => cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("19:00", FUTURE), partySize: 2, guestId: "gst_nope" }), "VALIDATION");
  });
});

describe("reservation lifecycle", () => {
  const act = (id: string, action: Parameters<typeof cmd.reservationAction>[2]["action"], extra: object = {}) =>
    cmd.reservationAction(s, id, { action, ...extra });
  const byTime = (time: string) => s.reservations.find((r) => r.startsAt === at(time) && ["booked", "confirmed", "arrived"].includes(r.status))!;

  it("confirm -> arrive -> seat -> finish", () => {
    const r = byTime("18:00"); // T1, booked
    expect(act(r.id, "confirm").reservation.status).toBe("confirmed");
    expect(act(r.id, "arrive").reservation).toMatchObject({ status: "arrived", arrivedAt: at("17:40") });
    const { visit } = act(r.id, "seat");
    expect(r.status).toBe("seated");
    expect(visit).toMatchObject({ tableIds: [tid("T1")], status: "seated", seatedAt: at("17:40"), expectedEndAt: at("19:40"), reservationId: r.id });
    // The lock is re-pointed to the actual sitting.
    expect(s.reservationTables.filter((l) => l.reservationId === r.id)).toEqual([
      expect.objectContaining({ tableId: tid("T1"), startsAt: at("17:40"), endsAt: at("19:40") }),
    ]);
    expect(buildSnapshot(s, LOC).tableStates.find((t) => t.tableId === tid("T1"))).toMatchObject({ status: "seated", minutesRemaining: 120 });
    const visits0 = s.guests.find((g) => g.id === r.guestId)!.visitCount;
    act(r.id, "finish");
    expect(r).toMatchObject({ status: "finished", finishedAt: at("17:40") });
    expect(visit).toMatchObject({ status: "finished" });
    expect(s.reservationTables.some((l) => l.reservationId === r.id)).toBe(false);
    expect(s.guests.find((g) => g.id === r.guestId)!.visitCount).toBe(visits0 + 1);
    expect(buildSnapshot(s, LOC).tableStates.find((t) => t.tableId === tid("T1"))?.status).toBe("open");
  });

  it("rejects invalid transitions with 409 INVALID_TRANSITION", () => {
    const booked = byTime("18:00");
    expectError(() => act(booked.id, "finish"), "INVALID_TRANSITION");
    const seated = s.reservations.find((r) => r.status === "seated")!;
    for (const a of ["confirm", "arrive", "seat", "no_show", "cancel"] as const) expectError(() => act(seated.id, a), "INVALID_TRANSITION");
    const arrived = s.reservations.find((r) => r.status === "arrived")!;
    expectError(() => act(arrived.id, "no_show"), "INVALID_TRANSITION");
    expectError(() => act(arrived.id, "confirm"), "INVALID_TRANSITION");
    const cancelled = s.reservations.find((r) => r.status === "cancelled")!;
    for (const a of ["confirm", "arrive", "seat", "finish", "no_show", "move"] as const) expectError(() => act(cancelled.id, a, { tableIds: [tid("T1")] }), "INVALID_TRANSITION");
    expectError(() => act(booked.id, "explode" as never), "VALIDATION");
    expectError(() => act("res_nope", "confirm"), "NOT_FOUND");
  });

  it("seat on a table someone is sitting at -> TABLE_UNAVAILABLE (occupied)", () => {
    const r = byTime("18:00");
    const err = expectError(() => act(r.id, "seat", { tableIds: [tid("T2")] }), "TABLE_UNAVAILABLE");
    expect(err.details).toMatchObject({ reason: "occupied", canAllowShort: false });
    expect(r.status).toBe("booked");
    expect(s.visits.filter((v) => v.reservationId === r.id)).toHaveLength(0);
  });

  it("seat on a table needed soon -> TABLE_UNAVAILABLE (short) unless allowShort", () => {
    const r = byTime("20:30"); // party of 2; try T7, which is booked at 18:30
    const err = expectError(() => act(r.id, "seat", { tableIds: [tid("T7")] }), "TABLE_UNAVAILABLE");
    expect(err.details).toMatchObject({ reason: "short", canAllowShort: true, minutesAvailable: 50, freeUntil: at("18:30") });
    const { visit } = act(r.id, "seat", { tableIds: [tid("T7")], allowShort: true });
    expect(visit?.expectedEndAt).toBe(at("18:30")); // capped at the next booking
    expect(r.tableIds).toEqual([tid("T7")]);
    assertNoOverlappingLocks(s);
  });

  it("seating frees the originally assigned table when the host picks another", () => {
    const r = byTime("18:00"); // assigned T1
    act(r.id, "seat", { tableIds: [tid("T6")] });
    expect(s.reservationTables.filter((l) => l.tableId === tid("T1") && l.startsAt < at("23:59"))).toHaveLength(0);
    expect(s.reservationTables.filter((l) => l.reservationId === r.id).map((l) => l.tableId)).toEqual([tid("T6")]);
    expect(buildSnapshot(s, LOC).tableStates.find((t) => t.tableId === tid("T6"))?.status).toBe("seated");
  });

  it("cancel releases the lock so the slot is bookable again", () => {
    const { locationId } = oneTableLocation(s);
    const { reservation: r } = cmd.createPublicReservation(s, bookingBody({ locationId, startsAt: at("19:00", FUTURE) }));
    const open = () => publicAvailability(s, { locationId, date: FUTURE, partySize: 2 }).slots.find((x) => x.localTime === "19:00")!.available;
    expect(open()).toBe(false);
    const { outcome } = cmd.cancelReservation(s, r.id, { actor: "guest" });
    expect(r).toMatchObject({ status: "cancelled", cancelledBy: "guest", cancelledAt: nowIso(s) });
    expect(outcome).toMatchObject({ insideWindow: false, paymentStatus: "released", feeCents: 0 });
    expect(s.reservationTables.some((l) => l.reservationId === r.id)).toBe(false);
    expect(open()).toBe(true);
    expect(s.outbox.at(-1)).toMatchObject({ kind: "booking_cancelled" });
    // A double tap reports the same thing and writes nothing.
    const v = s.version;
    expect(cmd.cancelReservation(s, r.id, { actor: "guest" }).outcome.message).toMatch(/already cancelled/);
    expect(s.version).toBe(v);
  });

  it("guest cancelling inside the window leaves a fee pending; staff charge or waive it", () => {
    const r = byTime("19:30"); // tonight: inside 24 h
    const { outcome } = cmd.cancelReservation(s, r.id, { actor: "guest" });
    expect(outcome).toMatchObject({ insideWindow: true, feePending: true, feeCents: 5000 });
    expect(r.payment).toMatchObject({ status: "card_saved", feePending: true });
    expect(act(r.id, "charge_fee").reservation.payment).toMatchObject({ status: "fee_charged", feePending: false });
    expectError(() => act(r.id, "waive_fee"), "INVALID_TRANSITION"); // already settled
  });

  it("staff cancel: fee only with the chargeFee flag; a guest cannot cancel once arrived", () => {
    const a = byTime("19:30");
    expect(act(a.id, "cancel").outcome).toMatchObject({ paymentStatus: "released", feeCents: 0 });
    const b = byTime("19:00"); // deposit, party of 6
    expect(act(b.id, "cancel", { chargeFee: true }).outcome).toMatchObject({ paymentStatus: "forfeited", feeCents: 12000 });
    const arrived = s.reservations.find((r) => r.status === "arrived")!;
    expectError(() => cmd.cancelReservation(s, arrived.id, { actor: "guest" }), "INVALID_TRANSITION");
    expect(act(arrived.id, "cancel").reservation.status).toBe("cancelled");
  });

  it("no-show: counts on the guest, releases the table, fee only with chargeFee; undo restores everything", () => {
    const r = byTime("17:30"); // the late party on T4
    const guest = s.guests.find((g) => g.id === r.guestId)!;
    const before = guest.noShowCount;
    const res = act(r.id, "no_show");
    expect(res.reservation.status).toBe("no_show");
    expect(res.outcome).toMatchObject({ paymentStatus: "released", feeCents: 0 });
    expect(guest.noShowCount).toBe(before + 1);
    expect(s.reservationTables.some((l) => l.reservationId === r.id)).toBe(false);

    const undone = act(r.id, "undo").reservation;
    expect(undone).toMatchObject({ status: "confirmed", tableIds: [tid("T4")] });
    expect(undone.payment.status).toBe("card_saved");
    expect(guest.noShowCount).toBe(before);
    expect(s.reservationTables.filter((l) => l.reservationId === r.id)).toHaveLength(1);

    expect(act(r.id, "no_show", { chargeFee: true }).outcome).toMatchObject({ paymentStatus: "fee_charged", feeCents: 5000 });
    assertNoOverlappingLocks(s);
  });

  it("undo of a cancellation re-assigns when the old table is gone, and fails when nothing is free", () => {
    const { locationId } = oneTableLocation(s);
    const a = cmd.createPublicReservation(s, bookingBody({ locationId, startsAt: at("19:00", FUTURE) })).reservation;
    cmd.cancelReservation(s, a.id, { actor: "staff" });
    cmd.createPublicReservation(s, bookingBody({ locationId, startsAt: at("19:00", FUTURE) })); // someone else takes it
    expectError(() => act(a.id, "undo"), "TABLE_UNAVAILABLE");
    expect(a.status).toBe("cancelled");

    const seeded = byTime("18:00"); // T1 on the big floor
    act(seeded.id, "cancel");
    cmd.createStaffReservation(s, { locationId: LOC, startsAt: at("18:00"), partySize: 2, guestId: "gst_9", tableIds: [tid("T1")] });
    const restored = act(seeded.id, "undo").reservation;
    expect(restored.status).toBe("booked");
    expect(restored.tableIds).not.toEqual([tid("T1")]);
    assertNoOverlappingLocks(s);
  });

  it("undo of arrived goes back to the previous status", () => {
    const r = s.reservations.find((x) => x.status === "arrived")!;
    expect(act(r.id, "undo").reservation).toMatchObject({ status: "confirmed", arrivedAt: null });
  });

  it("move re-assigns a future booking only to free tables", () => {
    const r = byTime("20:30"); // T3
    expectError(() => act(r.id, "move", { tableIds: [tid("T2")] }), "TABLE_UNAVAILABLE"); // 19:30-21:30 VIP
    expect(act(r.id, "move", { tableIds: [tid("T4")] }).reservation.tableIds).toEqual([tid("T4")]);
    expect(s.reservationTables.filter((l) => l.reservationId === r.id).map((l) => l.tableId)).toEqual([tid("T4")]);
    expectError(() => act(r.id, "move"), "VALIDATION");
    assertNoOverlappingLocks(s);
  });

  it("move of a seated party moves the visit and frees the old table", () => {
    const seated = s.reservations.find((r) => r.status === "seated" && r.tableIds[0] === tid("T2"))!;
    act(seated.id, "move", { tableIds: [tid("T6")] });
    const snap = buildSnapshot(s, LOC);
    const t2 = snap.tableStates.find((t) => t.tableId === tid("T2"))!;
    expect(t2.visitId).toBeNull();
    expect(["open", "reserved_soon"]).toContain(t2.status);
    expect(snap.tableStates.find((t) => t.tableId === tid("T6"))?.status).toBe("seated");
    expect(snap.visits.find((v) => v.reservationId === seated.id)?.tableIds).toEqual([tid("T6")]);
  });
});

describe("modifyReservation", () => {
  it("changes the time atomically and keeps the same table when it can", () => {
    const r = cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE) })).reservation;
    const n = s.outbox.length;
    cmd.modifyPublicReservation(s, r, { startsAt: at("20:00", FUTURE), notes: "Window seat" });
    expect(r).toMatchObject({ startsAt: at("20:00", FUTURE), endsAt: at("22:00", FUTURE), notes: "Window seat", tableIds: [tid("T1")] });
    expect(s.reservationTables.filter((l) => l.reservationId === r.id)).toEqual([
      expect.objectContaining({ startsAt: at("20:00", FUTURE), endsAt: at("22:00", FUTURE) }),
    ]);
    expect(s.outbox.slice(n).every((m) => m.kind === "booking_updated")).toBe(true);
    assertNoOverlappingLocks(s);
  });

  it("a bigger party gets a bigger table, a longer turn and a recalculated hold", () => {
    const r = cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE) })).reservation;
    cmd.modifyPublicReservation(s, r, { partySize: 4 });
    expect(r).toMatchObject({ partySize: 4, durationMin: 150, tableIds: [tid("T5")] });
    expect(r.payment.amountCents).toBe(10000);
  });

  it("a taken slot -> SLOT_TAKEN and NOTHING changes", () => {
    const { locationId } = oneTableLocation(s);
    const a = cmd.createPublicReservation(s, bookingBody({ locationId, startsAt: at("17:00", FUTURE) })).reservation;
    cmd.createPublicReservation(s, bookingBody({ locationId, startsAt: at("19:00", FUTURE) }));
    const before = JSON.stringify(a);
    const locks = JSON.stringify(s.reservationTables);
    expectError(() => cmd.modifyPublicReservation(s, a, { startsAt: at("18:00", FUTURE) }), "SLOT_TAKEN");
    expect(JSON.stringify(a)).toBe(before);
    expect(JSON.stringify(s.reservationTables)).toBe(locks);
    // Its own lock does not block a small shift.
    const c = cmd.createPublicReservation(s, bookingBody({ locationId, startsAt: at("19:00", addDays(FUTURE, 1)) })).reservation;
    expect(cmd.modifyPublicReservation(s, c, { startsAt: at("19:30", addDays(FUTURE, 1)) }).startsAt).toBe(at("19:30", addDays(FUTURE, 1)));
  });

  it("A6: a host-labelled request never charges a fee; a manager's does", () => {
    const r = s.reservations.find((x) => x.id === "res_4")!; // Clark, late, card on file
    expectError(() => cmd.reservationAction(s, r.id, { action: "no_show", chargeFee: true, role: "host" }), "VALIDATION");
    expect(r.status).not.toBe("no_show");
    expect(cmd.reservationAction(s, r.id, { action: "no_show", chargeFee: true, role: "manager" }).outcome).toMatchObject({ paymentStatus: "fee_charged" });
  });

  it("S7/H15: Kitchen told is recorded in the reservation history and changes nothing else", () => {
    const r = s.reservations.find((x) => x.id === "res_6")!;
    const before = JSON.stringify(r);
    cmd.reservationAction(s, r.id, { action: "kitchen_told", role: "host" });
    expect(JSON.stringify(r)).toBe(before);
    expect(s.audit.at(-1)).toMatchObject({ action: "reservation.kitchen_told", entityId: r.id, summary: expect.stringMatching(/^Kitchen told: /) });
    cmd.reservationAction(s, "res_2", { action: "kitchen_told" }); // seated parties too
    const cancelled = s.reservations.find((x) => x.status === "cancelled")!;
    expectError(() => cmd.reservationAction(s, cancelled.id, { action: "kitchen_told" }), "INVALID_TRANSITION");
  });

  it("seed history reads like real history (no internal 'Seed:' lines)", () => {
    expect(s.audit.filter((a) => a.summary.startsWith("Seed"))).toEqual([]);
  });

  it("G1: inside the cancel window a guest can fix requests and drop guests, not move or grow the booking", () => {
    const r = cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE), partySize: 4 })).reservation;
    cmd.setDemoClock(s, { setTo: at("12:00", FUTURE) });
    expectError(() => cmd.modifyPublicReservation(s, r, { startsAt: at("20:00", FUTURE) }), "VALIDATION");
    expectError(() => cmd.modifyPublicReservation(s, r, { partySize: 5 }), "VALIDATION");
    cmd.modifyPublicReservation(s, r, { dietary: "Shellfish allergy", notes: "Quiet corner" });
    cmd.modifyPublicReservation(s, r, { partySize: 3 });
    expect(r).toMatchObject({ partySize: 3, dietary: "Shellfish allergy", notes: "Quiet corner", startsAt: at("19:00", FUTURE) });
    // Staff can still move it.
    cmd.reservationAction(s, r.id, { action: "update", patch: { startsAt: at("20:00", FUTURE) } });
    expect(r.startsAt).toBe(at("20:00", FUTURE));
  });

  it("guests cannot exceed the online maximum or edit staff notes; staff can", () => {
    const r = cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE) })).reservation;
    expectError(() => cmd.modifyPublicReservation(s, r, { partySize: 9 }), "VALIDATION");
    cmd.modifyReservation(s, r.id, { staffNotes: "hacked" }, { actor: "guest" });
    expect(r.staffNotes).toBe("");
    cmd.reservationAction(s, r.id, { action: "update", patch: { staffNotes: "Regular's cousin", partySize: 9 } });
    expect(r).toMatchObject({ staffNotes: "Regular's cousin", partySize: 9, tableIds: [tid("T7"), tid("T8")] });
  });

  it("X2: a size no table fits is refused, then saved without a table when the host asks (guests never can)", () => {
    // Lopez (res_6) 4 -> 6 at 6:30 PM today: T8 is booked at 7:00 and every 6-seat combination is taken.
    const err = expectError(() => cmd.reservationAction(s, "res_6", { action: "update", patch: { partySize: 6 } }), "SLOT_TAKEN");
    expect((err.details as { reason?: string }).reason).toBe("no_table");
    const before = s.reservations.find((r) => r.id === "res_6")!;
    expect(before.partySize).toBe(4);
    const r = cmd.reservationAction(s, "res_6", { action: "update", patch: { partySize: 6, withoutTable: true } }).reservation;
    expect(r).toMatchObject({ partySize: 6, tableIds: [], combinationId: null, durationMin: 180 });
    expect(s.reservationTables.some((l) => l.reservationId === "res_6")).toBe(false);
    expect(s.audit.at(-1)?.summary).toContain("no table yet");
    // A guest can't save a booking without a table.
    const g = cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE) })).reservation;
    expect(() => cmd.modifyReservation(s, g.id, { partySize: 40, withoutTable: true }, { actor: "guest" })).toThrow();
  });

  it("cancelled bookings cannot be changed", () => {
    const r = cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE) })).reservation;
    cmd.cancelReservation(s, r.id, { actor: "guest" });
    expectError(() => cmd.modifyPublicReservation(s, r, { notes: "x" }), "INVALID_TRANSITION");
  });
});

describe("walk-ins and visits", () => {
  it("seats a walk-in on a table free for the full turn", () => {
    const visit = cmd.seatWalkIn(s, { locationId: LOC, partySize: 2, tableIds: [tid("T6")], name: "Pat" });
    expect(visit).toMatchObject({ source: "walk_in", name: "Pat", tableIds: [tid("T6")], expectedEndAt: at("19:40"), reservationId: null });
    expect(buildSnapshot(s, LOC).tableStates.find((t) => t.tableId === tid("T6"))?.status).toBe("seated");
  });

  it("TABLE_UNAVAILABLE when occupied or locked within the turn; allowShort seats a shorter stay", () => {
    expect(expectError(() => cmd.seatWalkIn(s, { locationId: LOC, partySize: 2, tableIds: [tid("T5")] }), "TABLE_UNAVAILABLE").details).toMatchObject({ reason: "occupied" });
    const short = expectError(() => cmd.seatWalkIn(s, { locationId: LOC, partySize: 2, tableIds: [tid("T1")] }), "TABLE_UNAVAILABLE");
    expect(short.details).toMatchObject({ reason: "short", minutesAvailable: 20, canAllowShort: true });
    expect(short.message).toContain("6:00 PM");
    const visit = cmd.seatWalkIn(s, { locationId: LOC, partySize: 2, tableIds: [tid("T1")], allowShort: true });
    expect(visit.expectedEndAt).toBe(at("18:00"));
    expectError(() => cmd.seatWalkIn(s, { locationId: LOC, partySize: 2, tableIds: [] }), "VALIDATION");
    expectError(() => cmd.seatWalkIn(s, { locationId: LOC, partySize: 0, tableIds: [tid("T6")] }), "VALIDATION");
  });

  it("the held table (P2) can take a walk-in that ends before the hold", () => {
    expect(cmd.seatWalkIn(s, { locationId: LOC, partySize: 2, tableIds: [tid("P2")] }).expectedEndAt).toBe(at("19:40"));
  });

  it("finish frees the table; a finished visit cannot be finished again", () => {
    const visit = s.visits.find((v) => v.id === "vis_3")!; // over-time walk-in on P1
    cmd.visitAction(s, visit.id, { action: "finish" });
    expect(visit).toMatchObject({ status: "finished", finishedAt: at("17:40") });
    expect(buildSnapshot(s, LOC).tableStates.find((t) => t.tableId === tid("P1"))?.status).toBe("open");
    expectError(() => cmd.visitAction(s, visit.id, { action: "finish" }), "INVALID_TRANSITION");
  });

  it("finishing a reservation's visit finishes the reservation too", () => {
    cmd.visitAction(s, "vis_1", { action: "finish" });
    expect(s.reservations.find((r) => r.id === "res_1")).toMatchObject({ status: "finished" });
    expect(s.reservationTables.some((l) => l.reservationId === "res_1")).toBe(false);
  });

  it("extend pushes the expected end (from now when over time) and never overlaps the next lock", () => {
    const over = cmd.visitAction(s, "vis_3", { action: "extend", minutes: 30 });
    expect(over.expectedEndAt).toBe(at("18:10")); // now 17:40 + 30
    expect(buildSnapshot(s, LOC).tableStates.find((t) => t.tableId === tid("P1"))).toMatchObject({ status: "seated", minutesRemaining: 30 });
    // vis_1 sits on T2 until 19:05; the VIP has T2 at 19:30.
    cmd.visitAction(s, "vis_1", { action: "extend", minutes: 60 });
    expect(s.visits.find((v) => v.id === "vis_1")?.expectedEndAt).toBe(at("20:05"));
    expect(s.reservationTables.find((l) => l.reservationId === "res_1")?.endsAt).toBe(at("19:30"));
    assertNoOverlappingLocks(s);
    expectError(() => cmd.visitAction(s, "vis_1", { action: "extend", minutes: 0 }), "VALIDATION");
  });

  it("undo a walk-in seat (W4): the visit is removed and the table is free again; reservation visits can't be unseated", () => {
    const visit = cmd.seatWalkIn(s, { locationId: LOC, partySize: 2, tableIds: [tid("T6")], name: "Walk-in · 2 · T6" });
    cmd.visitAction(s, visit.id, { action: "unseat" });
    expect(s.visits.some((v) => v.id === visit.id)).toBe(false);
    expect(buildSnapshot(s, LOC).tableStates.find((t) => t.tableId === tid("T6"))?.status).toBe("open");
    expectError(() => cmd.visitAction(s, "vis_1", { action: "unseat" }), "VALIDATION");
  });

  it("undo Clear table (W4): reopen puts the party back, restores the booking and its lock; only within 15 min", () => {
    cmd.visitAction(s, "vis_1", { action: "finish" });
    cmd.visitAction(s, "vis_1", { action: "reopen" });
    expect(s.visits.find((v) => v.id === "vis_1")).toMatchObject({ status: "seated", finishedAt: null });
    expect(s.reservations.find((r) => r.id === "res_1")).toMatchObject({ status: "seated", finishedAt: null });
    expect(s.reservationTables.filter((l) => l.reservationId === "res_1").map((l) => l.tableId)).toEqual([tid("T2")]);
    assertNoOverlappingLocks(s);
    expectError(() => cmd.visitAction(s, "vis_1", { action: "reopen" }), "INVALID_TRANSITION");

    cmd.visitAction(s, "vis_1", { action: "finish" });
    cmd.setDemoClock(s, { advanceMin: 16 });
    expectError(() => cmd.visitAction(s, "vis_1", { action: "reopen" }), "INVALID_TRANSITION");
  });

  it("reopen refuses when someone else took the table", () => {
    cmd.visitAction(s, "vis_3", { action: "finish" }); // P1 free
    cmd.seatWalkIn(s, { locationId: LOC, partySize: 2, tableIds: [tid("P1")] });
    expectError(() => cmd.visitAction(s, "vis_3", { action: "reopen" }), "TABLE_UNAVAILABLE");
  });

  it("move a walk-in to another table", () => {
    cmd.visitAction(s, "vis_3", { action: "move", tableIds: [tid("T6")] });
    expect(s.visits.find((v) => v.id === "vis_3")?.tableIds).toEqual([tid("T6")]);
    expectError(() => cmd.visitAction(s, "vis_3", { action: "move", tableIds: [tid("T5")] }), "TABLE_UNAVAILABLE");
  });
});

describe("waitlist", () => {
  it("add stores the live quote and queues a mock SMS with the /w/<token> link", () => {
    const quote = waitQuote(s, { locationId: LOC, partySize: 2 });
    const entry = cmd.addToWaitlist(s, { locationId: LOC, name: "Robin", phone: "(555) 010-4001", partySize: 2, smsConsent: true });
    expect(entry).toMatchObject({ status: "waiting", quotedMinLow: quote.minLow, quotedMinHigh: quote.minHigh, phone: "+15550104001", joinedAt: at("17:40") });
    const sms = s.outbox.at(-1)!;
    expect(sms).toMatchObject({ channel: "sms", kind: "waitlist_joined", status: "mock_sent", to: "+15550104001", waitlistEntryId: entry.id });
    expect(sms.body).toContain(`/w/${entry.token}`);
    // G8: absolute links, no exclamation marks.
    expect(sms.body).toMatch(new RegExp(`https://[^\\s/]+/w/${entry.token}`));
    expect(sms.body).not.toContain("!");
    expect(toPublicWaitlistStatus(s, entry)).toMatchObject({ status: "waiting", partiesAhead: 3, name: "Robin" });
  });

  it("without consent the SMS is recorded as skipped; without a phone nothing is queued", () => {
    cmd.addToWaitlist(s, { locationId: LOC, name: "NoText", phone: "(555) 010-4002", partySize: 2, smsConsent: false });
    expect(s.outbox.at(-1)).toMatchObject({ kind: "waitlist_joined", status: "skipped_no_consent" });
    const n = s.outbox.length;
    const entry = cmd.addToWaitlist(s, { locationId: LOC, name: "NoPhone", partySize: 3, smsConsent: false });
    expect(entry).toMatchObject({ phone: null, smsConsent: false });
    expect(s.outbox.length).toBe(n);
    // Asking to text a party with no number is a 400, not a silent "no" (stress-06).
    const err = expectError(() => cmd.addToWaitlist(s, { locationId: LOC, name: "NoPhone", partySize: 3, smsConsent: true }), "VALIDATION");
    expect(err.message).toBe("Add a mobile number to send texts.");
    expectError(() => cmd.waitlistAction(s, entry.id, { action: "update", patch: { smsConsent: true } }), "VALIDATION");
  });

  it("a later party is quoted behind the queue", () => {
    const a = cmd.addToWaitlist(s, { locationId: LOC, name: "A", partySize: 2, smsConsent: false });
    const b = cmd.addToWaitlist(s, { locationId: LOC, name: "B", partySize: 2, smsConsent: false });
    expect(b.quotedMinLow).toBeGreaterThanOrEqual(a.quotedMinLow);
    expect(toPublicWaitlistStatus(s, b).partiesAhead).toBe(toPublicWaitlistStatus(s, a).partiesAhead + 1);
  });

  it("notify -> mock 'table ready' SMS; seat -> visit; then no more actions", () => {
    const entry = s.waitlist.find((w) => w.id === "wl_2")!;
    cmd.waitlistAction(s, entry.id, { action: "notify" });
    expect(entry).toMatchObject({ status: "notified", notifiedAt: at("17:40") });
    expect(s.outbox.at(-1)).toMatchObject({ kind: "waitlist_table_ready", status: "mock_sent" });
    expect(s.outbox.at(-1)?.body).toMatch(/table is ready/);
    expectError(() => cmd.waitlistAction(s, entry.id, { action: "notify" }), "INVALID_TRANSITION");
    const { visit } = cmd.waitlistAction(s, entry.id, { action: "seat", tableIds: [tid("T6")] });
    expect(entry).toMatchObject({ status: "seated", visitId: visit?.id });
    expect(visit).toMatchObject({ source: "waitlist", waitlistEntryId: entry.id, name: "Harper", tableIds: [tid("T6")] });
    for (const a of ["notify", "seat", "leave", "requeue", "update"] as const) {
      expectError(() => cmd.waitlistAction(s, entry.id, { action: a, tableIds: [tid("T8")] }), "INVALID_TRANSITION");
    }
  });

  it("seat needs a free table", () => {
    expectError(() => cmd.waitlistAction(s, "wl_2", { action: "seat" }), "VALIDATION");
    expectError(() => cmd.waitlistAction(s, "wl_2", { action: "seat", tableIds: [tid("T2")] }), "TABLE_UNAVAILABLE");
    expect(s.waitlist.find((w) => w.id === "wl_2")?.status).toBe("waiting");
  });

  it("leave and requeue", () => {
    const entry = s.waitlist.find((w) => w.id === "wl_3")!;
    cmd.waitlistAction(s, entry.id, { action: "leave", reason: "walked_away" });
    expect(entry).toMatchObject({ status: "left", leftReason: "walked_away", leftAt: at("17:40") });
    expect(toPublicWaitlistStatus(s, entry)).toMatchObject({ status: "left", partiesAhead: 0 });
    cmd.waitlistAction(s, entry.id, { action: "requeue" });
    expect(entry).toMatchObject({ status: "waiting", leftReason: null, leftAt: null });
    // The guest leaving twice from the status page is harmless.
    cmd.waitlistAction(s, entry.id, { action: "leave" }, { actor: "guest" });
    expect(entry.leftReason).toBe("guest_cancelled");
    expect(cmd.waitlistAction(s, entry.id, { action: "leave" }, { actor: "guest" }).entry.status).toBe("left");
  });

  it("update edits the party and validates", () => {
    cmd.waitlistAction(s, "wl_2", { action: "update", patch: { partySize: 3, notes: "Now three", quotedMinLow: 10, quotedMinHigh: 20 } });
    expect(s.waitlist.find((w) => w.id === "wl_2")).toMatchObject({ partySize: 3, notes: "Now three", quotedMinLow: 10, quotedMinHigh: 20 });
    expectError(() => cmd.waitlistAction(s, "wl_2", { action: "update", patch: { partySize: 0 } }), "VALIDATION");
    expectError(() => cmd.addToWaitlist(s, { locationId: LOC, name: "", partySize: 2, smsConsent: false }), "VALIDATION");
    expectError(() => cmd.waitlistAction(s, "wl_nope", { action: "notify" }), "NOT_FOUND");
  });
});

describe("guests, holds, alerts, rule effects", () => {
  it("updates a guest's tags, notes and contact details", () => {
    const g = cmd.updateGuest(s, "gst_5", { tags: ["VIP", " VIP ", "Window"], notes: "Likes the patio", phone: "(555) 010-5005", email: "EMMA@EXAMPLE.COM" });
    expect(g).toMatchObject({ tags: ["VIP", "Window"], notes: "Likes the patio", phone: "+15550105005", email: "emma@example.com" });
    expectError(() => cmd.updateGuest(s, "gst_5", { phone: "(555) 010-0101" }), "VALIDATION"); // belongs to gst_1
    expectError(() => cmd.updateGuest(s, "gst_5", { email: "nope" }), "VALIDATION");
    expectError(() => cmd.updateGuest(s, "gst_nope", { notes: "x" }), "NOT_FOUND");
  });

  it("a hold blocks availability until it is released", () => {
    const { locationId, tableId } = oneTableLocation(s);
    const hold = cmd.createHold(s, { locationId, tableId, reason: "Chef's friends", startsAt: at("18:00", FUTURE), endsAt: at("23:00", FUTURE) });
    const openSlots = () => publicAvailability(s, { locationId, date: FUTURE, partySize: 2 }).slots.filter((x) => x.available).length;
    expect(openSlots()).toBe(0);
    expectError(() => cmd.createPublicReservation(s, bookingBody({ locationId, startsAt: at("19:00", FUTURE) })), "SLOT_TAKEN");
    cmd.releaseHold(s, hold.id);
    expect(hold).toMatchObject({ releasedBy: "staff", releasedAt: nowIso(s) });
    expect(openSlots()).toBe(17);
    const v = s.version;
    cmd.releaseHold(s, hold.id); // idempotent
    expect(s.version).toBe(v);
  });

  it("refuses a hold over an existing booking and validates times", () => {
    const err = expectError(
      () => cmd.createHold(s, { locationId: LOC, tableId: tid("T8"), reason: "x", startsAt: at("18:00"), endsAt: at("20:00") }),
      "CONFLICT",
    );
    expect(err.details).toMatchObject({ kind: "lock" });
    expectError(() => cmd.createHold(s, { locationId: LOC, tableId: tid("T4"), reason: "x", startsAt: at("22:00"), endsAt: at("21:00") }), "VALIDATION");
    expectError(() => cmd.createHold(s, { locationId: LOC, tableId: "tbl_nope", reason: "", startsAt: at("21:00"), endsAt: at("22:00") }), "VALIDATION");
  });

  it("applyRuleEffects is idempotent by key", () => {
    const effects = [
      {
        type: "raise_alert" as const,
        alert: {
          locationId: LOC, key: "late_arrival:res_5", kind: "late_arrival" as const, severity: "warning" as const,
          title: "Mason Clark is 10 min late", body: "Party of 2, T4", reservationId: "res_5", visitId: null, tableId: tid("T4"), waitlistEntryId: null,
        },
      },
      { type: "release_hold" as const, holdId: "hold_1" },
      {
        type: "queue_message" as const,
        key: "running_late:res_5",
        message: {
          locationId: LOC, channel: "sms" as const, kind: "running_late_check" as const, to: "+15550100110", subject: null,
          body: "Running late? Reply to let us know.", reservationId: "res_5", waitlistEntryId: null, guestId: "gst_10",
        },
      },
    ];
    const first = cmd.applyRuleEffects(s, LOC, effects);
    expect(first).toMatchObject({ applied: 3, skipped: 0 });
    expect(s.alerts).toHaveLength(1);
    expect(s.alerts[0]).toMatchObject({ status: "active", key: "late_arrival:res_5" });
    expect(s.holds[0]).toMatchObject({ releasedBy: "system" });
    const v = s.version;
    const second = cmd.applyRuleEffects(s, LOC, effects);
    expect(second).toMatchObject({ applied: 0, skipped: 3 });
    expect(s.version).toBe(v);
    expect(s.alerts).toHaveLength(1);
    expect(s.outbox.filter((m) => m.kind === "running_late_check")).toHaveLength(1);
    // resolve_alert, then raising the same key again stays quiet (no alert spam).
    expect(cmd.applyRuleEffects(s, LOC, [{ type: "resolve_alert", key: "late_arrival:res_5" }]).applied).toBe(1);
    expect(s.alerts[0].status).toBe("resolved");
    expect(cmd.applyRuleEffects(s, LOC, [effects[0]]).applied).toBe(0);
    expectError(() => cmd.applyRuleEffects(s, LOC, [{ type: "nope" } as never]), "VALIDATION");
  });

  it("alerts are dismissed by staff and auto-resolved when the party is dealt with", () => {
    const raise = (key: string, reservationId: string) =>
      cmd.applyRuleEffects(s, LOC, [
        { type: "raise_alert", alert: { locationId: LOC, key, kind: "late_arrival", severity: "warning", title: key, body: "", reservationId, visitId: null, tableId: null, waitlistEntryId: null } },
      ]);
    const late = s.reservations.find((r) => r.startsAt === at("17:30") && r.status === "confirmed")!;
    raise("late_arrival:a", late.id);
    cmd.reservationAction(s, late.id, { action: "arrive" });
    expect(s.alerts[0]).toMatchObject({ status: "resolved" });
    raise("late_arrival:b", late.id);
    const dismissed = cmd.alertAction(s, s.alerts[1].id, { action: "dismiss" });
    expect(dismissed.status).toBe("dismissed");
    expectError(() => cmd.alertAction(s, "alert_nope", { action: "dismiss" }), "NOT_FOUND");
    expectError(() => cmd.alertAction(s, s.alerts[1].id, { action: "explode" as never }), "VALIDATION");
  });
});

describe("locations and config", () => {
  it("adds a mock location with a sensible default config; guests are shared", () => {
    const loc = cmd.createLocation(s, { name: "Shijiri Uptown", timeZone: "America/Chicago" });
    expect(loc).toMatchObject({ isMock: true, active: true, timeZone: "America/Chicago" });
    const cfg = getConfig(s, loc.id);
    expect(cfg.tables).toHaveLength(10);
    expect(cfg.tables.reduce((n, t) => n + t.maxSeats, 0)).toBe(30);
    expect(cfg.combinations).toHaveLength(6);
    expect(cfg.tables.every((t) => t.locationId === loc.id && !getConfig(s, LOC).tables.some((x) => x.id === t.id))).toBe(true);
    const snap = buildSnapshot(s, loc.id);
    expect(snap.reservations).toEqual([]);
    // Guests are org-wide records, but a location's snapshot only carries ITS guests (glitches-08).
    expect(snap.guests).toEqual([]);
    expect(buildSnapshot(s, LOC).guests.length).toBeGreaterThan(0);
    expect(snap.locations).toHaveLength(2);
    expect(publicLocations(s).map((l) => l.name)).toEqual(["Shijiri Demo", "Shijiri Uptown"]);
    // 19:00 Chicago is 01:00 UTC the next day.
    const r = cmd.createPublicReservation(s, bookingBody({ locationId: loc.id, startsAt: at("19:00", FUTURE, "America/Chicago") })).reservation;
    expect(r).toMatchObject({ date: FUTURE, locationId: loc.id });
    expect(buildSnapshot(s, LOC).reservations.some((x) => x.id === r.id)).toBe(false);
    const there = buildSnapshot(s, loc.id);
    expect(there.guests.map((g) => g.id)).toEqual([r.guestId]);
    expectError(() => cmd.createLocation(s, { name: "Shijiri Uptown" }), "VALIDATION");
    expectError(() => cmd.createLocation(s, { name: "Elsewhere", timeZone: "Mars/Base" }), "VALIDATION");
  });

  it("updates a location and keeps at least one active", () => {
    expect(cmd.updateLocation(s, LOC, { name: "Shijiri Demo 2", timeZone: "Asia/Tokyo" })).toMatchObject({ name: "Shijiri Demo 2", timeZone: "Asia/Tokyo" });
    expectError(() => cmd.updateLocation(s, LOC, { active: false }), "VALIDATION");
    const other = cmd.createLocation(s, { name: "Second" });
    expect(cmd.updateLocation(s, other.id, { active: false }).active).toBe(false);
    expect(publicLocations(s)).toHaveLength(1);
    expectError(() => cmd.createPublicReservation(s, bookingBody({ locationId: other.id })), "NOT_FOUND");
  });

  it("saveConfig changes availability immediately", () => {
    const slots = () => publicAvailability(s, { locationId: LOC, date: FUTURE, partySize: 2 }).slots;
    expect(slots().at(-1)?.localTime).toBe("21:00");
    const cfg = getConfig(s, LOC);
    const v = s.version;
    cmd.saveConfig(s, LOC, {
      servicePeriods: cfg.servicePeriods.map((p) => (p.name === "Dinner" ? { ...p, lastSeating: "20:00", slotIntervalMin: 30 } : p)),
      bookingRules: { maxOnlinePartySize: 4 },
    });
    expect(s.version).toBe(v + 1);
    expect(slots().map((x) => x.localTime)).toEqual(["17:00", "17:30", "18:00", "18:30", "19:00", "19:30", "20:00"]);
    expect(publicAvailability(s, { locationId: LOC, date: FUTURE, partySize: 5 }).callUs).toBe(true);
    expect(getConfig(s, LOC).bookingRules.bookingWindowDays).toBe(60); // untouched keys survive the merge
  });

  it("saveConfig turn-time and payment edits flow into new bookings", () => {
    const cfg = getConfig(s, LOC);
    cmd.saveConfig(s, LOC, {
      turnTimeRules: cfg.turnTimeRules.map((r) => (r.minParty === 1 ? { ...r, minutes: 90 } : r)),
      paymentRules: cfg.paymentRules.map((r) => (r.kind === "card_hold" ? { ...r, amountPerGuestCents: 1000, cancelWindowHours: 12, policyVersion: "hold-v2" } : r)),
    });
    const r = cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE) })).reservation;
    expect(r.durationMin).toBe(90);
    expect(r.payment).toMatchObject({ amountCents: 2000, cancelWindowHours: 12 });
    expect(r.policyConsent).toMatchObject({ policyVersion: "hold-v2" });
    expect(r.policyConsent?.text).toContain("less than 12 hours");
  });

  it("new rows get ids; 'new...' ids can reference each other in one request", () => {
    const cfg = getConfig(s, LOC);
    const saved = cmd.saveConfig(s, LOC, {
      areas: [...cfg.areas, { id: "new-bar", name: "Bar", sortOrder: 3 }],
      tables: [
        ...cfg.tables,
        { id: "new-b1", areaId: "new-bar", name: "B1", minSeats: 1, maxSeats: 2, combinable: true, onlineBookable: false, active: true, priority: 20, shape: "round", x: 80, y: 40, w: 8, h: 8 },
        { areaId: "new-bar", name: "B2", minSeats: 1, maxSeats: 2, combinable: true, onlineBookable: false, active: true, priority: 21, shape: "round", x: 90, y: 40, w: 8, h: 8 },
      ],
      combinations: [...cfg.combinations, { id: "new-c", name: "B1 + B2", tableIds: ["new-b1", cfg.tables[0].id], minSeats: 3, maxSeats: 4, onlineBookable: false, priority: 9, active: true }],
    });
    const bar = saved.areas.find((a) => a.name === "Bar")!;
    const b1 = saved.tables.find((t) => t.name === "B1")!;
    expect(bar.id).toMatch(/^area_\d+$/);
    expect(b1).toMatchObject({ areaId: bar.id, locationId: LOC });
    expect(saved.tables.find((t) => t.name === "B2")?.areaId).toBe(bar.id);
    expect(saved.combinations.at(-1)?.tableIds).toEqual([b1.id, cfg.tables[0].id]);
    expect(saved.tables).toHaveLength(12);
  });

  it("refuses to delete or switch off a table with future bookings -> CONFLICT listing them", () => {
    const cfg = getConfig(s, LOC);
    const err = expectError(() => cmd.saveConfig(s, LOC, { tables: cfg.tables.filter((t) => t.name !== "T8"), combinations: cfg.combinations.filter((c) => !c.name.includes("T8")) }), "CONFLICT");
    const blocked = (err.details as { blocked: { name: string; type: string; reservations: { code: string }[] }[] }).blocked;
    expect(blocked[0]).toMatchObject({ type: "table", name: "T8" });
    expect(blocked[0].reservations.length).toBe(2); // tonight 19:00 and the day after tomorrow
    expect(err.message).toMatch(/T8 has upcoming reservations/);
    expectError(() => cmd.saveConfig(s, LOC, { tables: cfg.tables.map((t) => (t.name === "T8" ? { ...t, active: false } : t)) }), "CONFLICT");
    // A combination with a booking on it cannot go either; one without bookings can.
    expect((expectError(() => cmd.saveConfig(s, LOC, { combinations: cfg.combinations.filter((c) => c.name !== "T5 + T6") }), "CONFLICT").details as { blocked: { type: string }[] }).blocked[0].type).toBe("combination");
    expect(cmd.saveConfig(s, LOC, { combinations: cfg.combinations.filter((c) => c.name !== "P1 + P2") }).combinations).toHaveLength(5);
    expect(getConfig(s, LOC).tables).toHaveLength(10); // nothing was deleted by the failed saves
  });

  it("rejects an invalid config with field errors and changes nothing", () => {
    const cfg = getConfig(s, LOC);
    const err = expectError(() => cmd.saveConfig(s, LOC, { turnTimeRules: cfg.turnTimeRules.slice(1) }), "VALIDATION");
    expect((err.details as { fields: Record<string, string> }).fields.turnTimeRules).toMatch(/start at a party of 1/);
    expectError(() => cmd.saveConfig(s, LOC, { combinations: [{ name: "Ghost", tableIds: ["tbl_x", "tbl_y"], minSeats: 3, maxSeats: 4, onlineBookable: true, priority: 1, active: true }] }), "VALIDATION");
    expectError(() => cmd.saveConfig(s, LOC, { bookingRules: { bufferMin: -1 } }), "VALIDATION");
    expectError(() => cmd.saveConfig(s, LOC, { tables: "nope" as never }), "VALIDATION");
    expect(getConfig(s, LOC).turnTimeRules).toHaveLength(4);
    expectError(() => cmd.saveConfig(s, "loc_nope", {}), "NOT_FOUND");
  });
});

describe("demo clock and reset", () => {
  it("advancing the clock changes the derived table states", () => {
    const status = (name: string) => buildSnapshot(s, LOC).tableStates.find((t) => t.tableId === tid(name))!;
    expect(status("T6").status).toBe("open"); // free until 8:00, 2 h 20 m
    expect(status("T7").status).toBe("reserved_soon"); // 6:30 is too soon for a 2 h turn
    expect(status("T2")).toMatchObject({ status: "seated", minutesRemaining: 85 });
    const v = s.version;
    const clock = cmd.setDemoClock(s, { advanceMin: 30 });
    expect(clock.now).toBe(at("18:10"));
    expect(s.version).toBe(v + 1);
    expect(status("T6").status).toBe("reserved_soon"); // 8:00 is now 1 h 50 m away
    expect(status("T2")).toMatchObject({ status: "seated", minutesRemaining: 55 });
    expect(status("P1")).toMatchObject({ status: "over_time", minutesRemaining: -35 });
    cmd.setDemoClock(s, { advanceMin: 90 }); // 19:40
    expect(status("T2")).toMatchObject({ status: "over_time", minutesRemaining: -35 });
    expect(buildSnapshot(s, LOC).today).toBe(DAY);
  });

  it("setTo, moving back and useRealTime", () => {
    expect(cmd.setDemoClock(s, { setTo: at("12:00", TOMORROW) })).toMatchObject({ now: at("12:00", TOMORROW), isReal: false });
    expect(buildSnapshot(s, LOC).today).toBe(TOMORROW);
    expect(cmd.setDemoClock(s, { advanceMin: -60 }).now).toBe(at("11:00", TOMORROW));
    const real = cmd.setDemoClock(s, { useRealTime: true });
    expect(real).toMatchObject({ isReal: true, offsetMs: 0, now: at("10:00") });
    expectError(() => cmd.setDemoClock(s, {}), "VALIDATION");
    expectError(() => cmd.setDemoClock(s, { setTo: "tomorrow" }), "VALIDATION");
    expectError(() => cmd.setDemoClock(s, { advanceMin: 0 }), "VALIDATION");
  });

  it("the cutoff follows the demo clock", () => {
    const first = () => publicAvailability(s, { locationId: LOC, date: DAY, partySize: 2 }).slots.find((x) => x.available)?.localTime;
    const before = first();
    cmd.setDemoClock(s, { advanceMin: 60 });
    expect(first()! > before!).toBe(true);
  });

  it("reset restores the seed and the default clock, and keeps the version growing", () => {
    const pristine = JSON.stringify({ ...buildSnapshot(makeStore(), LOC), version: 0 });
    cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE) }));
    cmd.createLocation(s, { name: "Temp" });
    cmd.setDemoClock(s, { advanceMin: 500 });
    cmd.reservationAction(s, "res_5", { action: "cancel" });
    const v = s.version;
    const out = cmd.resetDemo(s);
    expect(out.version).toBe(v + 1);
    expect(out.clock.now).toBe(at("17:40"));
    expect(JSON.stringify({ ...buildSnapshot(s, LOC), version: 0 })).toBe(pristine);
    expect(s.locations).toHaveLength(1);
    expect(s.idempotency.size).toBe(0);
  });
});

describe("public views never leak staff data", () => {
  it("PublicReservation has no staff notes, ids, tables or other guests", () => {
    const r = cmd.createPublicReservation(s, bookingBody({ startsAt: at("19:00", FUTURE), notes: "Quiet table please" })).reservation;
    cmd.reservationAction(s, r.id, { action: "update", patch: { staffNotes: "SECRET-STAFF-NOTE" } });
    cmd.updateGuest(s, r.guestId, { notes: "SECRET-GUEST-NOTE", tags: ["SECRET-TAG"] });
    const pub = toPublicReservation(s, r);
    const json = JSON.stringify(pub);
    expect(json).not.toContain("SECRET");
    expect(json).not.toContain(r.id);
    expect(json).not.toContain(r.guestId);
    expect(json).not.toContain("tbl_");
    expect(Object.keys(pub)).not.toContain("staffNotes");
    expect(Object.keys(pub)).not.toContain("tableIds");
    expect(pub).toMatchObject({ code: r.code, manageToken: r.manageToken, canCancelFree: true, canModify: true, notes: "Quiet table please" });
    expect(pub.freeCancelUntil).toBe(addMinutes(r.startsAt, -24 * 60));
    expect(pub.location).toEqual({ id: LOC, name: "Shijiri Demo", address: expect.any(String), phone: "(555) 010-0199", timeZone: "America/New_York", isMock: true });
  });

  it("PublicWaitlistStatus and PublicLocation expose only what a guest needs", () => {
    const w = toPublicWaitlistStatus(s, s.waitlist.find((x) => x.id === "wl_3")!);
    expect(w).toMatchObject({ status: "waiting", name: "Diaz family", partySize: 4, partiesAhead: 2 });
    const json = JSON.stringify(w);
    expect(json).not.toContain("+1555");
    expect(json).not.toContain("demowait");
    expect(json).not.toContain("High chair");
    const notified = toPublicWaitlistStatus(s, s.waitlist.find((x) => x.id === "wl_1")!);
    expect(notified).toMatchObject({ status: "notified", partiesAhead: 0, minHigh: 0, notifyGraceMin: 10 });
    const [loc] = publicLocations(s);
    expect(loc).toMatchObject({ id: LOC, isMock: true, maxOnlinePartySize: 8, bookingWindowDays: 60, today: DAY, lastBookableDate: addDays(DAY, 60) });
    expect(loc.hoursSummary).toEqual(["Dinner: Every day, 5:00 PM – 11:00 PM", "Weekend Lunch: Sat – Sun, 11:30 AM – 3:30 PM"]);
    expect(JSON.stringify(loc)).not.toMatch(/squareLocationId|maxCoversPerSlot|tbl_/);
  });

  it("canCancelFree is false tonight; canModify is false once seated", () => {
    const tonight = s.reservations.find((r) => r.startsAt === at("19:30"))!;
    expect(toPublicReservation(s, tonight)).toMatchObject({ canCancelFree: false, canModify: true });
    const seated = s.reservations.find((r) => r.status === "seated")!;
    expect(toPublicReservation(s, seated).canModify).toBe(false);
  });
});
