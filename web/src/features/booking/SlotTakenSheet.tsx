"use client";

import { Button, Sheet } from "@/components/ui";
import { formatParty } from "@/lib/client";
import type { LocalDate, SlotOption, SlotTakenDetails } from "@/lib/domain/types";
import { TimeGrid } from "./TimeChips";
import { dayLong } from "./text";

/** 409 SLOT_TAKEN: nearby times (same day first, then other dates) as one-tap choices. */
export function SlotTakenSheet({
  open,
  takenLabel,
  party,
  details,
  date,
  onPick,
  onClose,
  onOtherDate,
  title = "That time was just taken.",
}: {
  open: boolean;
  takenLabel: string;
  party: number;
  details: SlotTakenDetails | null;
  date: LocalDate;
  onPick: (slot: SlotOption, date: LocalDate) => void;
  onClose: () => void;
  onOtherDate: () => void;
  title?: string;
}) {
  const same = (details?.alternatives ?? []).filter((s) => s.available !== false).slice(0, 8);
  const others = (details?.otherDates ?? []).slice(0, 2);
  const nothing = same.length === 0 && others.length === 0;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description={
        nothing
          ? `Someone booked ${takenLabel} a moment ago.`
          : `Someone booked ${takenLabel} a moment ago. These times are still open for ${formatParty(party)}:`
      }
      footer={
        <Button variant="plain" fullWidth onClick={onOtherDate}>
          Choose another date
        </Button>
      }
    >
      <div className="flex flex-col gap-5 px-5 pb-4">
        {same.length > 0 ? (
          <div>
            <p className="mb-2 text-subhead font-semibold text-text-primary">{dayLong(date)}</p>
            <TimeGrid label={`Open times, ${dayLong(date)}`} slots={same} value={null} onChange={(s) => onPick(s, date)} />
          </div>
        ) : null}
        {others.map((o) => (
          <div key={o.date}>
            <p className="mb-2 text-subhead font-semibold text-text-primary">{dayLong(o.date)}</p>
            <TimeGrid
              label={`Open times, ${dayLong(o.date)}`}
              slots={o.slots.slice(0, 4)}
              value={null}
              onChange={(s) => onPick(s, o.date)}
            />
          </div>
        ))}
        {nothing ? (
          <p className="text-body text-text-secondary">No nearby times are open for this party. Please choose another date.</p>
        ) : null}
      </div>
    </Sheet>
  );
}
