"use client";

import { LocationSwitcher } from "@/components/ui";
import { DEFAULT_LOCATION_ID, useCurrentLocation } from "@/lib/client/location";

const FALLBACK = [{ id: DEFAULT_LOCATION_ID, name: "Shijiri Demo", isMock: true }];

/**
 * Location switcher wired to app state (no props; StaffShell renders it).
 * Lists the ACTIVE locations, marks mock ones, and persists the choice
 * (localStorage + `?loc=`). Every staff screen reads the same choice through
 * `useCurrentLocation()`.
 */
export function LocationSwitcherConnected() {
  const { locationId, setLocationId, activeLocations } = useCurrentLocation();
  const options = activeLocations.length
    ? activeLocations.map((l) => ({ id: l.id, name: l.name, isMock: l.isMock }))
    : FALLBACK;
  const value = options.some((o) => o.id === locationId) ? locationId : options[0].id;
  return <LocationSwitcher locations={options} value={value} onChange={setLocationId} />;
}
