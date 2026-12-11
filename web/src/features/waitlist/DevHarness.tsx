"use client";

import { useState } from "react";
import { PageBody, PageHeader } from "@/components/shell";
import { Banner, Button, ConfirmDialog, GroupedList, ListRow, MockBadge, StatusPill, useToast } from "@/components/ui";
import { GuestProfileSheet, GuestTags } from "@/features/guests";
import { actions, guestName, useCurrentLocation, useStaffSnapshot } from "@/lib/client";
import { WaitlistPanel } from "./WaitlistPanel";
import { WalkInButton } from "./WalkInButton";

/** /w/dev-harness: feat-waitlist components on the mock location (for builders and testers). */
export function WaitlistDevHarness() {
  const { locationId } = useCurrentLocation();
  const { data: snap } = useStaffSnapshot(locationId);
  const toast = useToast();
  const [guestId, setGuestId] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function reset() {
    setResetting(true);
    try {
      await actions.demo.reset();
      toast.success("Demo data restored");
      setResetOpen(false);
    } catch {
      toast.error("Reset failed. Try again.");
    } finally {
      setResetting(false);
    }
  }

  const entries = snap?.waitlist.filter((w) => w.locationId === locationId) ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Dev harness"
        title="Waitlist & walk-ins"
        subtitle="feat-waitlist components on mock data. Not a product screen: the real host view is /host."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="gray" onClick={() => setResetOpen(true)}>
              Reset demo data
            </Button>
            <WalkInButton locationId={locationId} />
          </div>
        }
      />
      <PageBody width="full">
        <div className="flex flex-col gap-6">
          <Banner tone="mock" title="Dev harness">
            Follows your system light / dark setting (/host is dark by default). The left column is rail width (380px).
          </Banner>
          <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
            <section aria-label="Rail width preview" className="w-full max-w-[380px] overflow-hidden rounded-[16px] bg-bg-elevated shadow-[var(--shadow-1)]">
              <WaitlistPanel locationId={locationId} />
            </section>
            <div className="flex min-w-0 flex-col gap-6">
              <GroupedList header="Guest pages (/w/token)" footer="Open in another window to watch it update while you act on the left.">
                {entries.length === 0 ? (
                  <ListRow title="No waitlist entries" />
                ) : (
                  entries.map((w) => (
                    <ListRow
                      key={w.id}
                      title={`${w.name} · ${w.partySize}`}
                      subtitle={<span className="font-mono text-footnote">/w/{w.token}</span>}
                      trailing={<StatusPill kind={w.status} size="sm" />}
                      href={`/w/${w.token}`}
                    />
                  ))
                )}
              </GroupedList>
              <GroupedList header={<>Guests <MockBadge /></>} footer="Tap a guest to open the profile sheet (tags, notes, history).">
                {(snap?.guests ?? []).map((g) => (
                  <ListRow
                    key={g.id}
                    title={
                      <span className="flex flex-wrap items-center gap-2">
                        {guestName(g)}
                        <GuestTags guestId={g.id} max={2} />
                      </span>
                    }
                    subtitle={`${g.visitCount} visits${g.noShowCount ? ` · ${g.noShowCount} no-shows` : ""}`}
                    chevron
                    onClick={() => setGuestId(g.id)}
                  />
                ))}
              </GroupedList>
            </div>
          </div>
        </div>
      </PageBody>
      <GuestProfileSheet guestId={guestId} open={!!guestId} onClose={() => setGuestId(null)} />
      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => void reset()}
        title="Reset demo data?"
        description="Everything goes back to the seeded evening."
        confirmLabel="Reset"
        destructive
        loading={resetting}
      />
    </>
  );
}
