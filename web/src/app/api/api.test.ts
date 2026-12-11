/**
 * Route handlers called directly (they only use the standard Request /
 * Response), against the process-wide store, exactly as Next.js would.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "@/lib/domain/time";
import type {
  AvailabilityResult,
  PublicLocation,
  PublicReservation,
  StaffSnapshot,
  WaitQuote,
} from "@/lib/domain/types";
import * as cmd from "@/lib/server/commands";
import { getConfig, getStore } from "@/lib/server/store";
import { POST as applyEffects } from "./ops/apply/route";
import { GET as getClock, POST as postClock } from "./demo/clock/route";
import { POST as resetDemo } from "./demo/reset/route";
import { GET as getGuest, PATCH as patchGuest } from "./guests/[id]/route";
import { GET as listLocations, POST as createLocation } from "./locations/route";
import { GET as getConfigRoute, PUT as putConfig } from "./locations/[id]/config/route";
import { GET as getAvailability } from "./public/availability/route";
import { GET as getPublicLocations } from "./public/locations/route";
import { POST as publicBook } from "./public/reservations/route";
import { GET as getPublicReservation, PATCH as patchPublicReservation } from "./public/reservations/[token]/route";
import { POST as cancelPublicReservation } from "./public/reservations/[token]/cancel/route";
import { GET as getWaitlistStatus } from "./public/waitlist/[token]/route";
import { POST as leaveWaitlist } from "./public/waitlist/[token]/leave/route";
import { POST as staffBook } from "./reservations/route";
import { PATCH as patchReservation } from "./reservations/[id]/route";
import { GET as getState } from "./state/route";
import { GET as suggest } from "./tables/suggest/route";
import { PATCH as patchVisit } from "./visits/[id]/route";
import { POST as addWaitlist } from "./waitlist/route";
import { PATCH as patchWaitlist } from "./waitlist/[id]/route";
import { GET as getQuote } from "./waitlist/quote/route";
import { POST as walkIn } from "./walkins/route";

const BASE = "http://test.local";
const LOC = "loc_demo";
const get = (path: string) => new Request(`${BASE}${path}`);
const send = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
const params = <K extends string>(p: Record<K, string>) => ({ params: Promise.resolve(p) });
async function json<T>(res: Response | Promise<Response>): Promise<{ status: number; body: T }> {
  const r = await res;
  const text = await r.text();
  return { status: r.status, body: (text ? JSON.parse(text) : null) as T };
}
type Err = { error: { code: string; message: string; details?: Record<string, unknown> } };

let today: string;
let future: string;
let slotAt: (time: string, date?: string) => Promise<string>;
let n = 0;
const booking = (startsAt: string, extra: Record<string, unknown> = {}) => ({
  idempotencyKey: `api-test-${++n}-${Math.random().toString(36).slice(2)}`,
  locationId: LOC,
  startsAt,
  partySize: 2,
  guest: { firstName: "Api", lastName: `Tester${n}`, phone: `(555) 010-${String(6000 + n)}`, email: `api${n}@example.com` },
  smsConsent: true,
  policyAgreed: true,
  mockPayment: { useTestCard: true },
  ...extra,
});

beforeEach(async () => {
  await resetDemo();
  const { body } = await json<{ locations: PublicLocation[] }>(getPublicLocations());
  today = body.locations[0].today;
  future = addDays(today, 5);
  slotAt = async (time, date = future) => {
    const res = await json<AvailabilityResult>(getAvailability(get(`/api/public/availability?locationId=${LOC}&date=${date}&partySize=2`)));
    return res.body.slots.find((s) => s.localTime === time)!.startsAt;
  };
});

/** Shrink a fresh second location to ONE table without pacing. */
function oneTableLocation(): string {
  const store = getStore();
  const loc = cmd.createLocation(store, { name: `One Table ${++n}` });
  const cfg = getConfig(store, loc.id);
  cmd.saveConfig(store, loc.id, {
    tables: [cfg.tables[0]],
    combinations: [],
    servicePeriods: cfg.servicePeriods.map((p) => ({ ...p, maxCoversPerSlot: null, maxPartiesPerSlot: null })),
  });
  return loc.id;
}

describe("public API", () => {
  it("GET /api/public/locations lists the one mock location", async () => {
    const { status, body } = await json<{ locations: PublicLocation[] }>(getPublicLocations());
    expect(status).toBe(200);
    expect(body.locations).toHaveLength(1);
    expect(body.locations[0]).toMatchObject({ id: LOC, name: "Shijiri Demo", isMock: true, maxOnlinePartySize: 8, bookingWindowDays: 60 });
  });

  it("GET /api/public/availability answers for parties of 2, 4, 6 and says call us for 9", async () => {
    for (const party of [2, 4, 6]) {
      const { status, body } = await json<AvailabilityResult>(getAvailability(get(`/api/public/availability?locationId=${LOC}&date=${future}&partySize=${party}`)));
      expect(status).toBe(200);
      expect(body.slots.length).toBeGreaterThanOrEqual(17);
      expect(body.slots.some((s) => s.available)).toBe(true);
      expect(body.paymentRule?.kind).toBe(party >= 6 ? "deposit" : "card_hold");
    }
    const nine = await json<AvailabilityResult>(getAvailability(get(`/api/public/availability?locationId=${LOC}&date=${future}&partySize=9`)));
    expect(nine.body).toMatchObject({ callUs: true, slots: [] });
  });

  it("validates query parameters", async () => {
    const bad = async (q: string) => json<Err>(getAvailability(get(`/api/public/availability?${q}`)));
    expect((await bad(`locationId=${LOC}&date=2026-13-45&partySize=2`)).status).toBe(400);
    expect((await bad(`locationId=${LOC}&date=${future}&partySize=two`)).body.error.code).toBe("VALIDATION");
    expect((await bad(`date=${future}&partySize=2`)).status).toBe(400);
    expect((await bad(`locationId=loc_nope&date=${future}&partySize=2`)).status).toBe(404);
  });

  it("POST twice with the same idempotencyKey creates ONE reservation (201 then 200)", async () => {
    const body = booking(await slotAt("19:00"));
    const a = await json<{ reservation: PublicReservation; replayed: boolean }>(publicBook(send("POST", "/api/public/reservations", body)));
    const b = await json<{ reservation: PublicReservation; replayed: boolean }>(publicBook(send("POST", "/api/public/reservations", body)));
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(b.body.replayed).toBe(true);
    expect(b.body.reservation.code).toBe(a.body.reservation.code);
    expect(getStore().reservations.filter((r) => r.idempotencyKey === body.idempotencyKey)).toHaveLength(1);
  });

  it("RACE: 10 parallel POSTs for the last table -> exactly one 201, nine 409 SLOT_TAKEN", async () => {
    const locationId = oneTableLocation();
    const startsAt = await slotAt("19:00");
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => json<{ reservation?: PublicReservation } & Partial<Err>>(publicBook(send("POST", "/api/public/reservations", booking(startsAt, { locationId }))))),
    );
    const created = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(9);
    for (const c of conflicts) {
      expect(c.body.error?.code).toBe("SLOT_TAKEN");
      expect(Array.isArray(c.body.error?.details?.alternatives)).toBe(true);
    }
    const store = getStore();
    expect(store.reservations.filter((r) => r.locationId === locationId)).toHaveLength(1);
    expect(store.reservationTables.filter((l) => l.locationId === locationId)).toHaveLength(1);
  });

  it("RACE with retries: the same key fired 5 times in parallel still makes one booking", async () => {
    const body = booking(await slotAt("18:00"));
    const responses = await Promise.all(Array.from({ length: 5 }, () => json(publicBook(send("POST", "/api/public/reservations", body)))));
    expect(responses.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(getStore().reservations.filter((r) => r.idempotencyKey === body.idempotencyKey)).toHaveLength(1);
  });

  it("stores the consent IP from x-forwarded-for and never returns staff data", async () => {
    const res = await json<{ reservation: PublicReservation }>(
      publicBook(send("POST", "/api/public/reservations", booking(await slotAt("19:00")), { "x-forwarded-for": "198.51.100.7, 10.0.0.1" })),
    );
    expect(res.status).toBe(201);
    const stored = getStore().reservations.find((r) => r.manageToken === res.body.reservation.manageToken)!;
    expect(stored.policyConsent?.ip).toBe("198.51.100.7");
    const text = JSON.stringify(res.body);
    expect(text).not.toContain(stored.id);
    expect(text).not.toContain("staffNotes");
    expect(text).not.toContain("tbl_");
  });

  it("rejects bad bodies with 400 and a field map", async () => {
    const notJson = await json<Err>(publicBook(send("POST", "/api/public/reservations", "{nope")));
    expect(notJson.status).toBe(400);
    expect(notJson.body.error.code).toBe("VALIDATION");
    const empty = await json<Err>(publicBook(send("POST", "/api/public/reservations")));
    expect(empty.status).toBe(400);
    const bad = await json<Err>(publicBook(send("POST", "/api/public/reservations", booking(await slotAt("19:00"), { guest: { firstName: "", lastName: "", phone: "1" } }))));
    expect(bad.status).toBe(400);
    expect(Object.keys((bad.body.error.details as { fields: object }).fields).sort()).toEqual(["guest.firstName", "guest.lastName", "guest.phone"]);
  });

  it("manage by token: GET, PATCH (atomic re-assign), cancel; unknown token is 404", async () => {
    const created = await json<{ reservation: PublicReservation }>(publicBook(send("POST", "/api/public/reservations", booking(await slotAt("19:00")))));
    const token = created.body.reservation.manageToken;
    const got = await json<PublicReservation>(getPublicReservation(get(`/api/public/reservations/${token}`), params({ token })));
    expect(got.status).toBe(200);
    expect(got.body).toMatchObject({ status: "booked", partySize: 2, canCancelFree: true });

    const later = await slotAt("20:00");
    const patched = await json<{ reservation: PublicReservation }>(
      patchPublicReservation(send("PATCH", `/api/public/reservations/${token}`, { startsAt: later, partySize: 3 }), params({ token })),
    );
    expect(patched.status).toBe(200);
    expect(patched.body.reservation).toMatchObject({ startsAt: later, partySize: 3, durationMin: 150 });

    const cancelled = await json<{ reservation: PublicReservation; outcome: { paymentStatus: string } }>(
      cancelPublicReservation(send("POST", `/api/public/reservations/${token}/cancel`), params({ token })),
    );
    expect(cancelled.body.reservation.status).toBe("cancelled");
    expect(cancelled.body.outcome.paymentStatus).toBe("released");
    const again = await json<Err>(patchPublicReservation(send("PATCH", `/api/public/reservations/${token}`, { notes: "x" }), params({ token })));
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("INVALID_TRANSITION");

    const missing = await json<Err>(getPublicReservation(get(`/api/public/reservations/nope-nope-nope`), params({ token: "nope-nope-nope" })));
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");
  });

  it("waitlist status by token and leaving", async () => {
    const entry = getStore().waitlist.find((w) => w.id === "wl_2")!;
    const status = await json<{ status: string; partiesAhead: number }>(getWaitlistStatus(get(`/api/public/waitlist/${entry.token}`), params({ token: entry.token })));
    expect(status.body).toMatchObject({ status: "waiting", partiesAhead: 1 });
    const left = await json<{ waitlist: { status: string } }>(leaveWaitlist(send("POST", `/api/public/waitlist/${entry.token}/leave`), params({ token: entry.token })));
    expect(left.body.waitlist.status).toBe("left");
    expect(getStore().waitlist.find((w) => w.id === "wl_2")?.leftReason).toBe("guest_cancelled");
    expect((await json(getWaitlistStatus(get(`/api/public/waitlist/unknown-token`), params({ token: "unknown-token" })))).status).toBe(404);
  });
});

describe("staff API", () => {
  const state = () => json<StaffSnapshot>(getState(get(`/api/state?locationId=${LOC}`)));

  it("GET /api/state returns the snapshot; ?v=<version> answers 304 until something changes", async () => {
    const first = await state();
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ today, config: { location: { id: LOC } } });
    expect(first.body.tableStates).toHaveLength(10);
    expect(first.body.guests).toHaveLength(12);
    expect(first.body.clock.isReal).toBe(false);

    const same = await getState(get(`/api/state?locationId=${LOC}&v=${first.body.version}`));
    expect(same.status).toBe(304);
    expect(await same.text()).toBe("");

    await patchReservation(send("PATCH", "/api/reservations/res_5", { action: "confirm" }), params({ id: "res_5" }));
    const changed = await json<StaffSnapshot>(getState(get(`/api/state?locationId=${LOC}&v=${first.body.version}`)));
    expect(changed.status).toBe(200);
    expect(changed.body.version).toBe(first.body.version + 1);
    expect(changed.body.reservations.find((r) => r.id === "res_5")?.status).toBe("confirmed");

    expect((await json(getState(get(`/api/state?locationId=loc_nope`)))).status).toBe(404);
    expect((await json(getState(get(`/api/state`)))).status).toBe(400);
  });

  it("POST /api/demo/clock advance changes tableStates; GET reads the clock", async () => {
    const before = (await state()).body;
    // T6 is free until 8:00: open at 5:40 (2 h 20 m >= the 2 h shortest turn), not at 6:10.
    const t7 = (s: StaffSnapshot) => s.tableStates.find((t) => t.tableId === "tbl_t6")!.status;
    expect(t7(before)).toBe("open");
    const moved = await json<{ clock: { now: string }; version: number }>(postClock(send("POST", "/api/demo/clock", { advanceMin: 30 })));
    expect(moved.status).toBe(200);
    expect(Date.parse(moved.body.clock.now) - Date.parse(before.clock.now)).toBeGreaterThanOrEqual(30 * 60_000);
    const after = (await state()).body;
    expect(after.version).toBeGreaterThan(before.version);
    expect(t7(after)).toBe("reserved_soon");
    const clock = await json<{ clock: { isReal: boolean } }>(getClock());
    expect(clock.body.clock.isReal).toBe(false);
    expect((await json(postClock(send("POST", "/api/demo/clock", {})))).status).toBe(400);
  });

  it("POST /api/demo/reset restores the seed", async () => {
    await patchReservation(send("PATCH", "/api/reservations/res_5", { action: "cancel" }), params({ id: "res_5" }));
    await postClock(send("POST", "/api/demo/clock", { advanceMin: 300 }));
    const dirty = (await state()).body;
    const out = await json<{ version: number }>(resetDemo());
    expect(out.status).toBe(200);
    expect(out.body.version).toBeGreaterThan(dirty.version);
    const clean = (await state()).body;
    expect(clean.reservations.find((r) => r.id === "res_5")?.status).toBe("booked");
    expect(clean.tableStates.find((t) => t.tableId === "tbl_p1")).toMatchObject({ status: "over_time", minutesRemaining: -5 });
  });

  it("staff booking, table suggestions, seat, visit actions", async () => {
    const startsAt = await slotAt("18:00", today);
    const booked = await json<{ reservation: { id: string; tableIds: string[] } }>(
      staffBook(send("POST", "/api/reservations", { locationId: LOC, startsAt, partySize: 2, guest: { firstName: "Phone", phone: "(555) 010-7001" }, source: "phone" })),
    );
    expect(booked.status).toBe(201);
    const id = booked.body.reservation.id;

    const sug = await json<{ candidates: { label: string; assigned: boolean }[]; all: unknown[]; durationMin: number }>(
      suggest(get(`/api/tables/suggest?locationId=${LOC}&partySize=2&reservationId=${id}`)),
    );
    expect(sug.status).toBe(200);
    expect(sug.body.durationMin).toBe(120);
    expect(sug.body.candidates.length).toBeGreaterThan(0);
    expect(sug.body.candidates.length).toBeLessThanOrEqual(3);
    expect(sug.body.all.length).toBeGreaterThanOrEqual(sug.body.candidates.length);

    const occupied = await json<Err>(patchReservation(send("PATCH", `/api/reservations/${id}`, { action: "seat", tableIds: ["tbl_t5"] }), params({ id })));
    expect(occupied.status).toBe(409);
    expect(occupied.body.error.code).toBe("TABLE_UNAVAILABLE");

    const seated = await json<{ reservation: { status: string }; visit: { id: string } }>(
      patchReservation(send("PATCH", `/api/reservations/${id}`, { action: "seat", tableIds: ["tbl_t6"] }), params({ id })),
    );
    expect(seated.body.reservation.status).toBe("seated");
    const visitId = seated.body.visit.id;
    const extended = await json<{ visit: { expectedEndAt: string } }>(patchVisit(send("PATCH", `/api/visits/${visitId}`, { action: "extend", minutes: 15 }), params({ id: visitId })));
    expect(extended.status).toBe(200);
    const finished = await json<{ visit: { status: string } }>(patchVisit(send("PATCH", `/api/visits/${visitId}`, { action: "finish" }), params({ id: visitId })));
    expect(finished.body.visit.status).toBe("finished");
    const twice = await json<Err>(patchVisit(send("PATCH", `/api/visits/${visitId}`, { action: "finish" }), params({ id: visitId })));
    expect(twice.body.error.code).toBe("INVALID_TRANSITION");
  });

  it("walk-ins and the waitlist", async () => {
    const quote = await json<WaitQuote>(getQuote(get(`/api/waitlist/quote?locationId=${LOC}&partySize=2`)));
    expect(quote.status).toBe(200);
    expect(quote.body.partiesAhead).toBe(3);

    const walk = await json<{ visit: { tableIds: string[] } }>(walkIn(send("POST", "/api/walkins", { locationId: LOC, partySize: 2, tableIds: ["tbl_t6"], name: "Sam" })));
    expect(walk.status).toBe(201);
    const blocked = await json<Err>(walkIn(send("POST", "/api/walkins", { locationId: LOC, partySize: 2, tableIds: ["tbl_t6"] })));
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.details).toMatchObject({ reason: "occupied" });

    const added = await json<{ entry: { id: string; token: string } }>(addWaitlist(send("POST", "/api/waitlist", { locationId: LOC, name: "Jo", phone: "(555) 010-7002", partySize: 2, smsConsent: true })));
    expect(added.status).toBe(201);
    const id = added.body.entry.id;
    const notified = await json<{ entry: { status: string } }>(patchWaitlist(send("PATCH", `/api/waitlist/${id}`, { action: "notify" }), params({ id })));
    expect(notified.body.entry.status).toBe("notified");
    const seated = await json<{ entry: { status: string }; visit: { tableIds: string[] } }>(
      patchWaitlist(send("PATCH", `/api/waitlist/${id}`, { action: "seat", tableIds: ["tbl_p2"] }), params({ id })),
    );
    expect(seated.body).toMatchObject({ entry: { status: "seated" }, visit: { tableIds: ["tbl_p2"] } });
    expect(getStore().outbox.filter((m) => m.waitlistEntryId === id).map((m) => m.kind)).toEqual(["waitlist_joined", "waitlist_table_ready"]);
  });

  it("guest profile, locations, config and ops/apply", async () => {
    const profile = await json<{ guest: { id: string }; reservations: { locationName: string; tableLabel: string }[] }>(getGuest(get("/api/guests/gst_1"), params({ id: "gst_1" })));
    expect(profile.body.guest.id).toBe("gst_1");
    expect(profile.body.reservations.length).toBeGreaterThanOrEqual(2);
    expect(profile.body.reservations[0]).toMatchObject({ locationName: "Shijiri Demo" });
    const patched = await json<{ guest: { tags: string[] } }>(patchGuest(send("PATCH", "/api/guests/gst_1", { tags: ["VIP", "Wine lover"] }), params({ id: "gst_1" })));
    expect(patched.body.guest.tags).toEqual(["VIP", "Wine lover"]);

    const created = await json<{ location: { id: string; isMock: boolean } }>(createLocation(send("POST", "/api/locations", { name: "Shijiri Second" })));
    expect(created.status).toBe(201);
    expect(created.body.location.isMock).toBe(true);
    const all = await json<{ locations: unknown[] }>(listLocations());
    expect(all.body.locations).toHaveLength(2);
    const second = await json<StaffSnapshot>(getState(get(`/api/state?locationId=${created.body.location.id}`)));
    expect(second.body.reservations).toEqual([]);
    expect(second.body.config.tables).toHaveLength(10);

    const cfg = await json<{ config: { bookingRules: { sameDayCutoffMin: number } } }>(getConfigRoute(get(`/api/locations/${LOC}/config`), params({ id: LOC })));
    expect(cfg.body.config.bookingRules.sameDayCutoffMin).toBe(60);
    const saved = await json<{ config: { bookingRules: { sameDayCutoffMin: number } } }>(
      putConfig(send("PUT", `/api/locations/${LOC}/config`, { bookingRules: { sameDayCutoffMin: 0 } }), params({ id: LOC })),
    );
    expect(saved.body.config.bookingRules.sameDayCutoffMin).toBe(0);
    const conflict = await json<Err>(putConfig(send("PUT", `/api/locations/${LOC}/config`, { tables: [] }), params({ id: LOC })));
    expect([400, 409]).toContain(conflict.status);

    const effect = {
      type: "raise_alert",
      alert: { locationId: LOC, key: "over_turn:vis_3", kind: "over_turn", severity: "warning", title: "P1 is over time", body: "", reservationId: null, visitId: "vis_3", tableId: "tbl_p1", waitlistEntryId: null },
    };
    const applied = await json<{ applied: number; skipped: number }>(applyEffects(send("POST", "/api/ops/apply", { locationId: LOC, effects: [effect] })));
    expect(applied.body).toMatchObject({ applied: 1, skipped: 0 });
    const replay = await json<{ applied: number; skipped: number }>(applyEffects(send("POST", "/api/ops/apply", { locationId: LOC, effects: [effect] })));
    expect(replay.body).toMatchObject({ applied: 0, skipped: 1 });
    expect((await state()).body.alerts).toHaveLength(1);
  });
});
