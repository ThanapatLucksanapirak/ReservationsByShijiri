"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/ui";
import { AlertCard } from "./AlertCard";
import { liveAlertText } from "./engine";
import { useAlerts } from "./useAlerts";

/**
 * "Needs you" cards: the `max` most urgent ACTIVE warning / critical alerts with
 * their actions (critical > warning, then soonest consequence). Extras collapse
 * to "N more", which expands in place. Renders nothing when all is calm.
 * Info alerts (over turn with nothing waiting, hold released) never become cards.
 *
 * `compact` (host rail): one line per alert (title + main action) with a count and an
 * expand / collapse toggle, so the Upcoming and Waitlist lists keep most of the height.
 * New alerts are still announced through a polite live region.
 */
export function NeedsYouStack({ locationId, max = 3, compact = false }: { locationId: string; max?: number; compact?: boolean }) {
  const { snap, now, needsYou } = useAlerts(locationId);
  const [expanded, setExpanded] = useState(false);
  const headingId = useId();
  const listId = useId();
  if (!snap || needsYou.length === 0) return null;

  const announce = `${needsYou.length} ${needsYou.length === 1 ? "alert needs" : "alerts need"} you. ${liveAlertText(needsYou[0], snap, now).title}`;

  if (compact) {
    const lines = 2;
    const shown = expanded ? needsYou : needsYou.slice(0, lines);
    const hidden = needsYou.length - shown.length;
    return (
      <section
        aria-labelledby={headingId}
        className="rounded-[12px] bg-bg-inset px-2.5 pb-1 pt-1.5 ring-1 ring-separator"
        data-testid="needs-you"
        data-compact=""
      >
        <div className="flex min-h-7 items-center gap-2">
          <h2 id={headingId} className="flex flex-1 items-center gap-1.5 text-footnote font-semibold text-text-secondary">
            Needs you
            <span className="tabular rounded-full bg-fill px-1.5 text-caption text-text-secondary">{needsYou.length}</span>
          </h2>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-label={expanded ? "Collapse alerts" : hidden > 0 ? `All ${needsYou.length} alerts` : "Expand alerts"}
            onClick={() => setExpanded((x) => !x)}
            className="relative -mr-1 inline-flex min-h-7 items-center gap-1 rounded-[8px] px-2 text-footnote font-semibold text-accent outline-none after:absolute after:-inset-y-2 after:inset-x-0 after:content-[''] hover:bg-accent-tint focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
          >
            {expanded ? "Collapse" : hidden > 0 ? `All ${needsYou.length}` : "Expand"}
            <Icon name={expanded ? "chevron-up" : "chevron-down"} size={14} />
          </button>
        </div>
        <ul
          id={listId}
          aria-label="Alerts that need you"
          className={expanded ? "flex max-h-[45dvh] flex-col gap-2 overflow-y-auto overscroll-contain pb-1.5 pt-1" : "flex flex-col"}
        >
          {shown.map((a) => (
            <li key={a.id} data-focus-row={`alert:${a.id}`}>
              {expanded ? (
                <AlertCard alert={a} snap={snap} now={now} />
              ) : (
                <AlertCard alert={a} snap={snap} now={now} variant="line" onExpand={() => setExpanded(true)} />
              )}
            </li>
          ))}
        </ul>
        <p className="sr-only" role="status" aria-live="polite">
          {announce}
        </p>
      </section>
    );
  }

  const limit = Math.max(1, max);
  const shown = expanded ? needsYou : needsYou.slice(0, limit);
  const extra = needsYou.length - shown.length;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2 py-2" data-testid="needs-you">
      <h2 id={headingId} className="flex items-center gap-1.5 px-1 text-footnote font-semibold text-text-secondary">
        Needs you
        <span className="tabular rounded-full bg-fill px-1.5 text-caption text-text-secondary">{needsYou.length}</span>
      </h2>
      <ul id={listId} className="flex flex-col gap-2" aria-label="Alerts that need you">
        {shown.map((a) => (
          <li key={a.id} data-focus-row={`alert:${a.id}`}>
            <AlertCard alert={a} snap={snap} now={now} />
          </li>
        ))}
      </ul>
      {(extra > 0 || (expanded && needsYou.length > limit)) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((x) => !x)}
          className="flex min-h-11 items-center justify-center gap-1 rounded-[10px] text-subhead font-semibold text-accent hover:bg-accent-tint focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
        >
          {expanded ? "Show fewer" : `${extra} more`}
          <Icon name={expanded ? "chevron-up" : "chevron-down"} size={16} />
        </button>
      )}
    </section>
  );
}
