// STUB created by core-ui - owned by feat-waitlist
"use client";

import { EmptyState, Sheet } from "@/components/ui";

/** Waitlist panel for the host dashboard. */
export function WaitlistPanel({ locationId }: { locationId: string }) {
  return (
    <div data-stub="WaitlistPanel" data-location-id={locationId}>
      <EmptyState
        compact
        icon="list"
        title="Waitlist"
        body="Coming soon: quoted waits, table-ready texts and walk-ins. (feat-waitlist)"
      />
    </div>
  );
}

/** Button that opens the walk-in / add-to-waitlist flow. */
export function WalkInButton({ locationId }: { locationId: string }) {
  void locationId;
  return null;
}

/** Guest profile (contact, tags, notes, history) in a sheet. */
export function GuestProfileSheet({
  guestId,
  open,
  onClose,
}: {
  guestId: string | null;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Guest profile">
      <EmptyState
        compact
        icon="user"
        title="Guest profile"
        body={`Coming soon (feat-waitlist).${guestId ? ` Guest ${guestId}.` : ""}`}
      />
    </Sheet>
  );
}

/** Small tag badges (VIP, Allergy, Regular) for a guest. */
export function GuestTags({ guestId, max }: { guestId: string; max?: number }) {
  void guestId;
  void max;
  return null;
}
