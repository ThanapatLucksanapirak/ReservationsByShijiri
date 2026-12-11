"use client";

/**
 * Data hooks. All of them return { data, error, isLoading, refresh } and share
 * one cache (resource.ts): many components can call the same hook and there is
 * still one request / one poll timer per key.
 */
import { useCallback, useMemo } from "react";
import type {
  AvailabilityResult,
  DemoClock,
  GuestProfile,
  ID,
  ISODateTime,
  LocalDate,
  PublicLocation,
  PublicReservation,
  PublicWaitlistStatus,
  StaffSnapshot,
  TableCandidate,
  WaitQuote,
} from "@/lib/domain/types";
import { apiGet, apiGetIfChanged, withQuery } from "./api";
import { setServerClock, useServerClock } from "./clock";
import { demoActions } from "./actions";
import { NOT_MODIFIED, peekResource, useResource, type UseResourceResult } from "./resource";

export const SNAPSHOT_POLL_MS = 3000;
export const WAITLIST_STATUS_POLL_MS = 5000;
export const AVAILABILITY_POLL_MS = 15000;
export const QUOTE_POLL_MS = 10000;

const snapshotKey = (locationId: ID) => `/api/state?locationId=${encodeURIComponent(locationId)}`;

/**
 * Everything the staff screens need for one location, polled every 3 s
 * (version counter: an unchanged store answers 304). Shared per location;
 * pauses while the tab is hidden; refreshed immediately after any action.
 * Pass null / "" to skip.
 */
export function useStaffSnapshot(locationId: ID | null | undefined): UseResourceResult<StaffSnapshot> {
  const key = locationId ? snapshotKey(locationId) : null;
  return useResource<StaffSnapshot>(
    key,
    async (previous) => {
      const path = previous ? `${key}&v=${previous.version}` : (key as string);
      const next = await apiGetIfChanged<StaffSnapshot>(path);
      if (next === null) return NOT_MODIFIED;
      setServerClock(next.clock);
      return next;
    },
    SNAPSHOT_POLL_MS,
  );
}

/** The cached snapshot of a location, without subscribing (event handlers). */
export function peekStaffSnapshot(locationId: ID): StaffSnapshot | undefined {
  return peekResource<StaffSnapshot>(snapshotKey(locationId));
}

/** Active locations for the guest location picker. */
export function usePublicLocations(): UseResourceResult<PublicLocation[]> {
  return useResource<PublicLocation[]>(
    "/api/public/locations",
    async () => (await apiGet<{ locations: PublicLocation[] }>("/api/public/locations")).locations,
    60_000,
  );
}

/**
 * Bookable times for a party on a date (online rules). Skips until all three
 * arguments are set. `opts.token` = manage token of the booking being changed
 * (so its own table does not count against it).
 */
export function useAvailability(
  locationId: ID | null | undefined,
  date: LocalDate | null | undefined,
  partySize: number | null | undefined,
  opts: { token?: string | null } = {},
): UseResourceResult<AvailabilityResult> {
  const key =
    locationId && date && partySize
      ? withQuery("/api/public/availability", { locationId, date, partySize, token: opts.token })
      : null;
  return useResource<AvailabilityResult>(key, () => apiGet<AvailabilityResult>(key as string), AVAILABILITY_POLL_MS);
}

/** A guest's own reservation by manage token (the /r/[token] page). */
export function usePublicReservation(token: string | null | undefined): UseResourceResult<PublicReservation> {
  const key = token ? `/api/public/reservations/${encodeURIComponent(token)}` : null;
  return useResource<PublicReservation>(key, () => apiGet<PublicReservation>(key as string), 30_000);
}

/** Live waitlist status for the /w/[token] page, polled every 5 s. */
export function useWaitlistStatus(token: string | null | undefined): UseResourceResult<PublicWaitlistStatus> {
  const key = token ? `/api/public/waitlist/${encodeURIComponent(token)}` : null;
  return useResource<PublicWaitlistStatus>(key, () => apiGet<PublicWaitlistStatus>(key as string), WAITLIST_STATUS_POLL_MS);
}

/** Wait quote for a NEW party of this size (table-inventory simulation on the server). */
export function useWaitQuote(
  locationId: ID | null | undefined,
  partySize: number | null | undefined,
): UseResourceResult<WaitQuote> {
  const key = locationId && partySize ? withQuery("/api/waitlist/quote", { locationId, partySize }) : null;
  return useResource<WaitQuote>(key, () => apiGet<WaitQuote>(key as string), QUOTE_POLL_MS);
}

export interface TableSuggestions {
  /** Best three that fit the full turn. */
  candidates: TableCandidate[];
  /** Every valid candidate, best first; with allowShort also tables free now but needed sooner (fitsFullTurn false). */
  all: TableCandidate[];
  durationMin: number;
  at: ISODateTime;
}

export interface TableSuggestionOptions {
  /** Instant to seat at. Default: demo-now (walk-in / seat-now mode). */
  at?: ISODateTime | null;
  /** Seating or moving this reservation: its own lock is ignored and its table is flagged `assigned`. */
  reservationId?: ID | null;
  /** Default true. */
  allowShort?: boolean;
  areaId?: ID | null;
  /** Set false to skip the request (e.g. sheet closed). */
  enabled?: boolean;
}

/** Scored table suggestions for a party (top 3 + all valid). */
export function useTableSuggestions(
  locationId: ID | null | undefined,
  partySize: number | null | undefined,
  opts: TableSuggestionOptions = {},
): UseResourceResult<TableSuggestions> {
  const key =
    locationId && partySize && opts.enabled !== false
      ? withQuery("/api/tables/suggest", {
          locationId,
          partySize,
          at: opts.at,
          reservationId: opts.reservationId,
          allowShort: opts.allowShort === false ? "0" : undefined,
          areaId: opts.areaId,
        })
      : null;
  return useResource<TableSuggestions>(key, () => apiGet<TableSuggestions>(key as string), SNAPSHOT_POLL_MS);
}

/** Guest profile: guest + reservations + visits + waitlist entries across locations. */
export function useGuestProfile(guestId: ID | null | undefined): UseResourceResult<GuestProfile> {
  const key = guestId ? `/api/guests/${encodeURIComponent(guestId)}` : null;
  return useResource<GuestProfile>(key, () => apiGet<GuestProfile>(key as string), 30_000);
}

export interface DemoClockApi {
  /** Last clock the server sent; null until synced. Use useNow() for a ticking value. */
  clock: DemoClock | null;
  setTo: (iso: ISODateTime) => Promise<DemoClock>;
  /** Minutes; negative moves back. */
  advance: (minutes: number) => Promise<DemoClock>;
  /** Stop the demo offset and follow the real clock. (Named like a hook for the plan's sake; it is a plain function. `realTime` is the same thing.) */
  useRealTime: () => Promise<DemoClock>;
  realTime: () => Promise<DemoClock>;
  reset: () => Promise<DemoClock>;
}

/** Read and control the demo clock. */
export function useDemoClock(): DemoClockApi {
  const clock = useServerClock();
  const setTo = useCallback((iso: ISODateTime) => demoActions.setClock(iso), []);
  const advance = useCallback((minutes: number) => demoActions.advance(minutes), []);
  const realTime = useCallback(() => demoActions.useRealTime(), []);
  const reset = useCallback(async () => (await demoActions.reset()).clock, []);
  return useMemo(
    () => ({ clock, setTo, advance, useRealTime: realTime, realTime, reset }),
    [clock, setTo, advance, realTime, reset],
  );
}
