"use client";

/**
 * Which location the staff screens are looking at. Persisted in localStorage;
 * a `?loc=<id>` in the URL wins (handy for links and tests).
 */
import { useEffect, useSyncExternalStore } from "react";
import type { ID, Location, StaffRole } from "@/lib/domain/types";
import { apiGet } from "./api";
import { useResource } from "./resource";

/** Id of the seeded mock location ("Shijiri Demo"). */
export const DEFAULT_LOCATION_ID: ID = "loc_demo";
export const LOCATION_STORAGE_KEY = "shijiri.locationId";

let current: ID = DEFAULT_LOCATION_ID;
let initialised = false;
const listeners = new Set<() => void>();

function readInitial(): void {
  if (initialised || typeof window === "undefined") return;
  initialised = true;
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("loc");
    const stored = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    const next = fromUrl || stored;
    if (next && next !== current) current = next;
    if (fromUrl) window.localStorage.setItem(LOCATION_STORAGE_KEY, fromUrl);
  } catch {
    // Private mode / blocked storage: stay on the default.
  }
}

function subscribe(listener: () => void): () => void {
  const before = current;
  readInitial();
  listeners.add(listener);
  if (current !== before) queueMicrotask(() => listener());
  return () => listeners.delete(listener);
}

export function getCurrentLocationId(): ID {
  return current;
}

export function setCurrentLocationId(id: ID): void {
  initialised = true;
  if (!id || id === current) return;
  current = id;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCATION_STORAGE_KEY, id);
      const url = new URL(window.location.href);
      if (url.searchParams.has("loc")) {
        url.searchParams.set("loc", id);
        window.history.replaceState(window.history.state, "", url);
      }
    } catch {
      // ignore
    }
  }
  for (const l of [...listeners]) l();
}

const fetchLocations = () => apiGet<{ locations: Location[] }>("/api/locations");

export interface CurrentLocation {
  /** Always a string. Before the list has loaded it is the stored choice or "loc_demo". */
  locationId: ID;
  setLocationId: (id: ID) => void;
  /** Every location, including inactive ones (Admin needs them). */
  locations: Location[];
  /** Locations the switcher offers. */
  activeLocations: Location[];
  /** The selected Location row once the list has loaded. */
  location: Location | null;
  isLoading: boolean;
}

const EMPTY: Location[] = [];

export function useCurrentLocation(): CurrentLocation {
  const locationId = useSyncExternalStore(subscribe, getCurrentLocationId, () => DEFAULT_LOCATION_ID);
  const { data, isLoading } = useResource("/api/locations", fetchLocations, 15_000);
  const locations = data?.locations ?? EMPTY;

  // A stored id that no longer exists (reset, deleted) falls back to the first active location.
  useEffect(() => {
    if (locations.length === 0) return;
    const selected = locations.find((l) => l.id === locationId);
    if (!selected || !selected.active) {
      const fallback = locations.find((l) => l.active) ?? locations[0];
      if (fallback && fallback.id !== locationId) setCurrentLocationId(fallback.id);
    }
  }, [locations, locationId]);

  return {
    locationId,
    setLocationId: setCurrentLocationId,
    locations,
    activeLocations: locations.filter((l) => l.active),
    location: locations.find((l) => l.id === locationId) ?? null,
    isLoading,
  };
}

// ------------------------------------------------------------- staff role
// Placeholder only (no auth in Phase 1): recorded on audit entries.


export const ROLE_STORAGE_KEY = "shijiri.staffRole";
let role: StaffRole = "host";
let roleInitialised = false;
const roleListeners = new Set<() => void>();

function readRole(): void {
  if (roleInitialised || typeof window === "undefined") return;
  roleInitialised = true;
  try {
    const stored = window.localStorage.getItem(ROLE_STORAGE_KEY);
    if (stored === "owner" || stored === "manager" || stored === "host") role = stored;
  } catch {
    // ignore
  }
}
export function getStaffRole(): StaffRole {
  readRole();
  return role;
}
export function setStaffRole(next: StaffRole): void {
  roleInitialised = true;
  role = next;
  try {
    window.localStorage.setItem(ROLE_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  for (const l of [...roleListeners]) l();
}
export function useStaffRole(): { role: StaffRole; setRole: (role: StaffRole) => void } {
  const value = useSyncExternalStore(
    (listener) => {
      const before = role;
      readRole();
      roleListeners.add(listener);
      if (role !== before) queueMicrotask(() => listener());
      return () => roleListeners.delete(listener);
    },
    () => role,
    () => "host" as StaffRole,
  );
  return { role: value, setRole: setStaffRole };
}
