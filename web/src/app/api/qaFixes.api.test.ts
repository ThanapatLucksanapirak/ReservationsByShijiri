/**
 * Route-level regression tests for the "fix-platform" QA batch.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "@/lib/domain/time";
import type { PublicLocation, PublicReservation, WaitQuote } from "@/lib/domain/types";
import { getStore } from "@/lib/server/store";
import type { TickResult } from "@/features/ops/tickTypes";
import { POST as postClock } from "./demo/clock/route";
import { POST as resetDemo } from "./demo/reset/route";
import { POST as tick } from "./ops/tick/route";
import { GET as getPublicLocations } from "./public/locations/route";
import { POST as publicBook } from "./public/reservations/route";
import { GET as getPublicReservation } from "./public/reservations/[token]/route";
import { POST as cancelPublicReservation } from "./public/reservations/[token]/cancel/route";
import * as reservationsRoute from "./reservations/route";
import * as reservationRoute from "./reservations/[id]/route";
import { GET as getState } from "./state/route";
import { POST as addWaitlist } from "./waitlist/route";
import { GET as getQuote } from "./waitlist/quote/route";
import { POST as walkIn } from "./walkins/route";

const BASE = "http://test.local";
const LOC = "loc_demo";
const get = (path: string) => new Request(`${BASE}${path}`);
const send = (method: string, path: string, body?: unknown) =>
  new Request(`${BASE}${path}`, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const params = <K extends string>(p: Record<K, string>) => ({ params: Promise.resolve(p) });
async function json<T>(res: Response | Promise<Response>): Promise<{ status: number; body: T; headers: Headers }> {
  const r = await res;
  const text = await r.text();
  return { status: r.status, body: (text ? JSON.parse(text) : null) as T, headers: r.headers };
}
type Err = { error: { code: string; message: string; details?: Record<string, unknown> } };

let future: string;
beforeEach(async () => {
  await resetDemo();
  const { body } = await json<{ locations: PublicLocation[] }>(getPublicLocations());
  future = addDays(body.locations[0].today, 5);
});

describe("405 carries the JSON error envelope (stress-06)", () => {
  it("GET /api/reservations and DELETE /api/reservations/x", async () => {
    const a = await json<Err>((reservationsRoute as unknown as Record<string, () => Response>).GET());
    expect(a.status).toBe(405);
    expect(a.body.error).toMatchObject({ code: "METHOD_NOT_ALLOWED" });
    expect(a.headers.get("Allow")).toBe("POST");
    const b = await json<Err>((reservationRoute as unknown as Record<string, () => Response>).DELETE());
    expect(b.status).toBe(405);
    expect(b.headers.get("Allow")).toBe("PATCH");
  });
});

describe("role and consent validation (stress-06)", () => {
  it("PATCH with role 'hacker' is a 400; POST /api/waitlist with smsConsent and no phone is a 400", async () => {
    const r = await json<Err>(reservationRoute.PATCH(send("PATCH", "/api/reservations/res_5", { action: "cancel", role: "hacker" }), params({ id: "res_5" })));
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe("VALIDATION");
    expect(getStore().reservations.find((x) => x.id === "res_5")?.status).not.toBe("cancelled");
    const w = await json<Err>(addWaitlist(send("POST", "/api/waitlist", { locationId: LOC, name: "No Phone", partySize: 2, smsConsent: true })));
    expect(w.status).toBe(400);
    expect(w.body.error.details).toMatchObject({ fields: { smsConsent: "Add a mobile number to send texts." } });
  });
});

describe("idempotency key reuse (stress-05)", () => {
  it("same key, different party -> 409 IDEMPOTENCY_CONFLICT; same body -> 200 replay", async () => {
    const body = {
      idempotencyKey: "api-fp-key-0001",
      locationId: LOC,
      // 7:00 PM New York on `future` (= midnight UTC the next day).
      startsAt: new Date(Date.parse(`${future}T00:00:00Z`) + 24 * 3600_000).toISOString(),
      partySize: 2,
      guest: { firstName: "Key", lastName: "Reuse", phone: "(555) 010-7777", email: "key@example.com" },
      smsConsent: true,
      policyAgreed: true,
      mockPayment: { useTestCard: true },
    };
    const first = await json<{ reservation: { id: string } }>(publicBook(send("POST", "/api/public/reservations", body)));
    expect(first.status).toBe(201);
    const replay = await json<{ replayed: boolean }>(publicBook(send("POST", "/api/public/reservations", body)));
    expect(replay.status).toBe(200);
    expect(replay.body.replayed).toBe(true);
    const clash = await json<Err>(publicBook(send("POST", "/api/public/reservations", { ...body, partySize: 4 })));
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe("IDEMPOTENCY_CONFLICT");
  });
});

describe("capacity over allowShort (glitches-03)", () => {
  it("POST /api/walkins party 8 at T1 with allowShort -> 409 party_too_large", async () => {
    const r = await json<Err>(walkIn(send("POST", "/api/walkins", { locationId: LOC, partySize: 8, tableIds: ["tbl_t1"], allowShort: true })));
    expect(r.status).toBe(409);
    expect(r.body.error).toMatchObject({ code: "TABLE_UNAVAILABLE", message: "T1 seats 2. This party is 8.", details: { reason: "party_too_large" } });
  });

  it("POST /api/reservations party 20 with overridePacing -> 409 party_too_large, not pacing", async () => {
    const r = await json<Err>(
      reservationsRoute.POST(
        send("POST", "/api/reservations", {
          locationId: LOC,
          startsAt: "2026-12-11T23:00:00Z",
          partySize: 20,
          overridePacing: true,
          guest: { firstName: "Big", lastName: "Group", phone: "(555) 010-8888" },
        }),
      ),
    );
    expect(r.status).toBe(409);
    expect(r.body.error).toMatchObject({ code: "TABLE_UNAVAILABLE", message: "No table or combination seats a party of 20. The largest is 12." });
    expect(r.body.error.details).toMatchObject({ reason: "party_too_large", maxSeats: 12 });
  });
});

describe("guest grace (usability-02 / glitches-04)", () => {
  it("public view has holdUntil; cancel after the start is a 409 and leaves the booking alone", async () => {
    const r = getStore().reservations.find((x) => x.id === "res_4")!;
    const view = await json<PublicReservation>(getPublicReservation(get(`/api/public/reservations/${r.manageToken}`), params({ token: r.manageToken })));
    expect(view.body.holdUntil).toBe(new Date(Date.parse(r.startsAt) + 20 * 60_000).toISOString());
    const c = await json<Err>(cancelPublicReservation(send("POST", `/api/public/reservations/${r.manageToken}/cancel`), params({ token: r.manageToken })));
    expect(c.status).toBe(409);
    expect(c.body.error.message).toBe("This reservation has already started. Please call us.");
    expect(r.status).toBe("confirmed");
    expect(r.payment.feePending).toBe(false);
  });
});

describe("end of day through the routes (stress-02)", () => {
  it("+3 days then tick: closedOut reported, nothing stale left in /api/state", async () => {
    await postClock(send("POST", "/api/demo/clock", { advanceMin: 4320 }));
    const t = await json<TickResult>(tick());
    expect(t.status).toBe(200);
    expect(t.body.closedOut).toBeGreaterThan(15);
    const snap = await json<{
      reservations: { status: string; startsAt: string }[];
      waitlist: { status: string }[];
      visits: { status: string }[];
      alerts: { status: string; kind: string }[];
    }>(getState(get(`/api/state?locationId=${LOC}`)));
    const now = Date.now() + getStore().clock.offsetMs;
    expect(snap.body.reservations.filter((r) => ["booked", "confirmed", "arrived"].includes(r.status) && Date.parse(r.startsAt) < now)).toEqual([]);
    expect(snap.body.waitlist.filter((w) => w.status === "waiting" || w.status === "notified")).toEqual([]);
    expect(snap.body.visits.filter((v) => v.status === "seated")).toEqual([]);
    expect(snap.body.alerts.filter((a) => a.status === "active")).toEqual([]);
  });
});

describe("quote route (stress-01)", () => {
  it("GET /api/waitlist/quote is capped with a long list", async () => {
    for (let i = 0; i < 40; i++) await addWaitlist(send("POST", "/api/waitlist", { locationId: LOC, name: `P${i}`, partySize: 1 + (i % 6) }));
    const q = await json<WaitQuote>(getQuote(get(`/api/waitlist/quote?locationId=${LOC}&partySize=2`)));
    expect(q.body).toMatchObject({ capped: true, minLow: 120, minHigh: 120 });
  });
});
