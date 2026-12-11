// STUB created by core-ui - owned by core-domain
"use client";

import { LocationSwitcher } from "@/components/ui";

const STATIC_LOCATIONS = [{ id: "loc_demo", name: "Shijiri Demo", isMock: true }];

/**
 * Location switcher wired to app state. core-domain replaces the body with
 * `useCurrentLocation()`; until then it shows the one mock location.
 * Accepts no props (StaffShell renders it as-is).
 */
export function LocationSwitcherConnected() {
  return (
    <LocationSwitcher
      locations={STATIC_LOCATIONS}
      value={STATIC_LOCATIONS[0].id}
      onChange={() => {}}
    />
  );
}
