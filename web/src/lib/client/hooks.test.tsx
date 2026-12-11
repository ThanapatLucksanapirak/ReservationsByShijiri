/**
 * Hooks + actions against the REAL route handlers: global fetch is replaced
 * by a tiny in-process router, so this covers client -> API -> commands.
 */
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays } from "@/lib/domain/time";
import type { SlotTakenDetails } from "@/lib/domain/types";
import * as demoClockRoute from "@/app/api/demo/clock/route";
import * as resetRoute from "@/app/api/demo/reset/route";
import * as guestRoute from "@/app/api/guests/[id]/route";
import * as locationsRoute from "@/app/api/locations/route";
import * as availabilityRoute from "@/app/api/public/availability/route";
import * as publicLocationsRoute from "@/app/api/public/locations/route";
import * as publicReservationsRoute from "@/app/api/public/reservations/route";
import * as publicReservationRoute from "@/app/api/public/reservations/[token]/route";
import * as publicCancelRoute from "@/app/api/public/reservations/[token]/cancel/route";
import * as publicWaitlistRoute from "@/app/api/public/waitlist/[token]/route";
import * as publicLeaveRoute from "@/app/api/public/waitlist/[token]/leave/route";
import * as reservationRoute from "@/app/api/reservations/[id]/route";
import * as stateRoute from "@/app/api/state/route";
import * as suggestRoute from "@/app/api/tables/suggest/route";
import * as quoteRoute from "@/app/api/waitlist/quote/route";
import * as walkinsRoute from "@/app/api/walkins/route";
import { getStore } from "@/lib/server/store";
import { LocationSwitcherConnected } from "@/components/shell/LocationSwitcherConnected";
import { actions, newIdempotencyKey } from "./actions";
import { ApiError } from "./api";
import { useClockReady, useNow } from "./clock";
import {
  useAvailability,
  useDemoClock,
  useGuestProfile,
  usePublicLocations,
  usePublicReservation,
  useStaffSnapshot,
  useTableSuggestions,
  useWaitQuote,
  useWaitlistStatus,
} from "./hooks";
import { LOCATION_STORAGE_KEY, setCurrentLocationId, useCurrentLocation } from "./location";
import { clearResources } from "./resource";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Mod = Partial<Record<"GET" | "POST" | "PATCH" | "PUT", unknown>>;
const routes: [RegExp, Mod, string[]][] = [
  [/^\/api\/state$/, stateRoute, []],
  [/^\/api\/locations$/, locationsRoute, []],
  [/^\/api\/demo\/clock$/, demoClockRoute, []],
  [/^\/api\/demo\/reset$/, resetRoute, []],
  [/^\/api\/public\/locations$/, publicLocationsRoute, []],
  [/^\/api\/public\/availability$/, availabilityRoute, []],
  [/^\/api\/public\/reservations$/, publicReservationsRoute, []],
  [/^\/api\/public\/reservations\/([^/]+)$/, publicReservationRoute, ["token"]],
  [/^\/api\/public\/reservations\/([^/]+)\/cancel$/, publicCancelRoute, ["token"]],
  [/^\/api\/public\/waitlist\/([^/]+)$/, publicWaitlistRoute, ["token"]],
  [/^\/api\/public\/waitlist\/([^/]+)\/leave$/, publicLeaveRoute, ["token"]],
  [/^\/api\/reservations\/([^/]+)$/, reservationRoute, ["id"]],
  [/^\/api\/tables\/suggest$/, suggestRoute, []],
  [/^\/api\/waitlist\/quote$/, quoteRoute, []],
  [/^\/api\/walkins$/, walkinsRoute, []],
  [/^\/api\/guests\/([^/]+)$/, guestRoute, ["id"]],
];

let calls: string[] = [];
const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = new URL(String(input), "http://test.local");
  const method = (init?.method ?? "GET") as "GET" | "POST" | "PATCH" | "PUT";
  calls.push(`${method} ${url.pathname}${url.search}`);
  for (const [pattern, mod, names] of routes) {
    const m = pattern.exec(url.pathname);
    if (!m || typeof mod[method] !== "function") continue;
    const params = Object.fromEntries(names.map((name, i) => [name, decodeURIComponent(m[i + 1])]));
    const req = new Request(url, { method, headers: init?.headers, body: init?.body as string | undefined });
    return (mod[method] as Handler)(req, { params: Promise.resolve(params) });
  }
  return Response.json({ error: { code: "NOT_FOUND", message: `No route ${method} ${url.pathname}` } }, { status: 404 });
});

const stateCalls = () => calls.filter((c) => c.startsWith("GET /api/state"));

beforeEach(async () => {
  vi.stubGlobal("fetch", fetchMock);
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
  clearResources();
  setCurrentLocationId("loc_demo");
  await resetRoute.POST();
  calls = [];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useStaffSnapshot", () => {
  it("loads the snapshot; many components share ONE request", async () => {
    const a = renderHook(() => useStaffSnapshot("loc_demo"));
    const b = renderHook(() => useStaffSnapshot("loc_demo"));
    expect(a.result.current).toMatchObject({ data: undefined, isLoading: true });
    await waitFor(() => expect(a.result.current.data).toBeDefined());
    expect(b.result.current.data).toBe(a.result.current.data); // same object: one cache entry
    expect(a.result.current.data?.config.location.name).toBe("Shijiri Demo");
    expect(a.result.current.data?.tableStates).toHaveLength(10);
    expect(a.result.current.isLoading).toBe(false);
    expect(stateCalls()).toHaveLength(1);
  });

  it("is idle without a location id and reports an unknown location as an error", async () => {
    const idle = renderHook(() => useStaffSnapshot(null));
    expect(idle.result.current).toMatchObject({ data: undefined, isLoading: false, error: undefined });
    expect(calls).toEqual([]);
    const bad = renderHook(() => useStaffSnapshot("loc_nope"));
    await waitFor(() => expect(bad.result.current.error).toBeInstanceOf(ApiError));
    expect((bad.result.current.error as ApiError).code).toBe("NOT_FOUND");
  });

  it("refreshes immediately after an action", async () => {
    const { result } = renderHook(() => useStaffSnapshot("loc_demo"));
    await waitFor(() => expect(result.current.data).toBeDefined());
    const v = result.current.data!.version;
    await act(async () => {
      const r = await actions.reservation.confirm("res_5");
      expect(r.status).toBe("confirmed");
    });
    await waitFor(() => expect(result.current.data!.version).toBe(v + 1));
    expect(result.current.data!.reservations.find((r) => r.id === "res_5")?.status).toBe("confirmed");
    expect(result.current.data!.audit.at(-1)).toMatchObject({ action: "reservation.confirm", role: "host" });
  });

  it("polls every 3 s with ?v=<version>, keeps the same object on 304, pauses when hidden", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = renderHook(() => useStaffSnapshot("loc_demo"));
    await waitFor(() => expect(result.current.data).toBeDefined());
    const first = result.current.data;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    expect(stateCalls()).toHaveLength(2);
    expect(stateCalls()[1]).toContain(`&v=${first!.version}`);
    expect(result.current.data).toBe(first); // 304: no re-render churn

    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(stateCalls()).toHaveLength(2); // paused

    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(stateCalls()).toHaveLength(3); // refreshed on return
  });

  it("stops polling when the last subscriber unmounts", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result, unmount } = renderHook(() => useStaffSnapshot("loc_demo"));
    await waitFor(() => expect(result.current.data).toBeDefined());
    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(stateCalls()).toHaveLength(1);
  });
});

describe("demo clock hooks", () => {
  it("useNow follows the server's demo clock, not the device clock", async () => {
    const snap = renderHook(() => useStaffSnapshot("loc_demo"));
    const now = renderHook(() => ({ now: useNow(), ready: useClockReady() }));
    await waitFor(() => expect(now.result.current.ready).toBe(true));
    const serverNow = Date.parse(snap.result.current.data!.clock.now);
    expect(Math.abs(now.result.current.now.getTime() - serverNow)).toBeLessThan(5000);
    expect(Math.abs(now.result.current.now.getTime() - Date.now())).toBeGreaterThan(60_000); // demo offset applied
  });

  it("useDemoClock advances the clock and every snapshot follows", async () => {
    const snap = renderHook(() => useStaffSnapshot("loc_demo"));
    const clock = renderHook(() => useDemoClock());
    await waitFor(() => expect(snap.result.current.data).toBeDefined());
    const before = Date.parse(snap.result.current.data!.clock.now);
    // T6 is free until 8:00: open at 5:40, reserved soon once the gap is shorter than a 2 h turn.
    const t7 = () => snap.result.current.data!.tableStates.find((t) => t.tableId === "tbl_t6")!.status;
    expect(t7()).toBe("open");
    await act(async () => {
      await clock.result.current.advance(30);
    });
    await waitFor(() => expect(t7()).toBe("reserved_soon"));
    expect(Date.parse(clock.result.current.clock!.now) - before).toBeGreaterThanOrEqual(30 * 60_000);
    await act(async () => {
      await clock.result.current.reset();
    });
    await waitFor(() => expect(t7()).toBe("open"));
  });
});

describe("useCurrentLocation + LocationSwitcherConnected", () => {
  it("defaults to the mock location, lists active locations and persists the choice", async () => {
    render(<LocationSwitcherConnected />);
    const select = (await screen.findByRole("combobox")) as HTMLSelectElement;
    expect(select.value).toBe("loc_demo");
    await waitFor(() => expect(calls).toContain("GET /api/locations"));
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(["Shijiri Demo"]);

    let secondId = "";
    await act(async () => {
      secondId = (await actions.admin.createLocation({ name: "Shijiri Second" })).id;
    });
    await waitFor(() => expect(select.options).toHaveLength(2));
    const hook = renderHook(() => useCurrentLocation());
    act(() => hook.result.current.setLocationId(secondId));
    expect(hook.result.current.locationId).toBe(secondId);
    expect(select.value).toBe(secondId);
    expect(window.localStorage.getItem(LOCATION_STORAGE_KEY)).toBe(secondId);
    expect(hook.result.current.location?.name).toBe("Shijiri Second");
  });

  it("falls back to an active location when the stored one no longer exists", async () => {
    setCurrentLocationId("loc_deleted");
    const hook = renderHook(() => useCurrentLocation());
    expect(hook.result.current.locationId).toBe("loc_deleted");
    await waitFor(() => expect(hook.result.current.locationId).toBe("loc_demo"));
    expect(hook.result.current.activeLocations).toHaveLength(1);
  });
});

describe("guest hooks and booking actions", () => {
  it("usePublicLocations + useAvailability + booking.create / modify / cancel", async () => {
    const locations = renderHook(() => usePublicLocations());
    await waitFor(() => expect(locations.result.current.data).toHaveLength(1));
    const date = addDays(locations.result.current.data![0].today, 3);
    const availability = renderHook(() => useAvailability("loc_demo", date, 2));
    await waitFor(() => expect(availability.result.current.data).toBeDefined());
    const slot = availability.result.current.data!.slots.find((s) => s.localTime === "19:00")!;
    expect(slot.available).toBe(true);
    expect(availability.result.current.data!.policyText).toContain("$25 per guest");

    const body = {
      idempotencyKey: newIdempotencyKey(),
      locationId: "loc_demo",
      startsAt: slot.startsAt,
      partySize: 2,
      guest: { firstName: "Hook", lastName: "Tester", phone: "(555) 010-9001", email: "hook@example.com" },
      smsConsent: false,
      policyAgreed: true,
      mockPayment: { useTestCard: true as const },
    };
    let token = "";
    await act(async () => {
      const r = await actions.booking.create(body);
      const again = await actions.booking.create(body); // double tap
      expect(again.code).toBe(r.code);
      token = r.manageToken;
    });
    expect(getStore().reservations.filter((r) => r.idempotencyKey === body.idempotencyKey)).toHaveLength(1);

    const mine = renderHook(() => usePublicReservation(token));
    await waitFor(() => expect(mine.result.current.data?.status).toBe("booked"));
    await act(async () => {
      const changed = await actions.booking.modify(token, { partySize: 4 });
      expect(changed.durationMin).toBe(150);
    });
    await waitFor(() => expect(mine.result.current.data?.partySize).toBe(4));
    await act(async () => {
      const { outcome } = await actions.booking.cancel(token);
      expect(outcome.paymentStatus).toBe("released");
    });
    await waitFor(() => expect(mine.result.current.data?.status).toBe("cancelled"));
  });

  it("a taken slot throws ApiError SLOT_TAKEN with alternatives; validation errors expose fields", async () => {
    const locations = renderHook(() => usePublicLocations());
    await waitFor(() => expect(locations.result.current.data).toBeDefined());
    const tomorrow = addDays(locations.result.current.data![0].today, 1);
    const availability = renderHook(() => useAvailability("loc_demo", tomorrow, 2));
    await waitFor(() => expect(availability.result.current.data).toBeDefined());
    const full = availability.result.current.data!.slots.find((s) => s.localTime === "19:00")!;
    expect(full).toMatchObject({ available: false, reason: "pacing" });
    const body = {
      idempotencyKey: newIdempotencyKey(), locationId: "loc_demo", startsAt: full.startsAt, partySize: 2,
      guest: { firstName: "Late", lastName: "Comer", phone: "(555) 010-9002" }, smsConsent: false, policyAgreed: true, mockPayment: { useTestCard: true as const },
    };
    const err = await actions.booking.create(body).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: "SLOT_TAKEN" });
    const details = (err as ApiError).details as SlotTakenDetails;
    expect(details.reason).toBe("pacing");
    expect(details.alternatives.map((s) => s.localTime)).toContain("18:45");

    const invalid = await actions.booking.create({ ...body, guest: { firstName: "", lastName: "", phone: "" } }).catch((e: unknown) => e);
    expect((invalid as ApiError).code).toBe("VALIDATION");
    expect(Object.keys((invalid as ApiError).fields)).toContain("guest.phone");
  });

  it("useWaitlistStatus, useWaitQuote, useTableSuggestions and useGuestProfile load", async () => {
    const token = getStore().waitlist.find((w) => w.id === "wl_2")!.token;
    const status = renderHook(() => useWaitlistStatus(token));
    const quote = renderHook(() => useWaitQuote("loc_demo", 2));
    const tables = renderHook(() => useTableSuggestions("loc_demo", 2));
    const closed = renderHook(() => useTableSuggestions("loc_demo", 2, { enabled: false }));
    const profile = renderHook(() => useGuestProfile("gst_1"));
    await waitFor(() => expect(status.result.current.data?.status).toBe("waiting"));
    await waitFor(() => expect(quote.result.current.data?.partiesAhead).toBe(3));
    await waitFor(() => expect(tables.result.current.data?.candidates.length).toBeGreaterThan(0));
    await waitFor(() => expect(profile.result.current.data?.guest.firstName).toBe("Ava"));
    expect(closed.result.current).toMatchObject({ data: undefined, isLoading: false });
    expect(tables.result.current.data!.candidates.every((c) => c.fitsFullTurn)).toBe(true);

    // A walk-in changes the suggestions straight away (actions refresh every hook on screen).
    const first = tables.result.current.data!.candidates[0];
    await act(async () => {
      await actions.walkIn.seat({ locationId: "loc_demo", partySize: 2, tableIds: first.tableIds });
    });
    await waitFor(() => expect(tables.result.current.data!.all.some((c) => c.label === first.label)).toBe(false));
    await act(async () => {
      expect((await actions.waitlist.leaveByToken(token)).status).toBe("left");
    });
    await waitFor(() => expect(status.result.current.data?.status).toBe("left"));
  });
});
