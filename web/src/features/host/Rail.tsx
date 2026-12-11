"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { EmptyState, Icon } from "@/components/ui";
import { NeedsYouStack } from "@/features/ops";
import { WaitlistPanel } from "@/features/waitlist";
import { cn } from "@/lib/ui";
import { activeWaitlist, formatLocalDate } from "@/lib/client";
import type { ID } from "@/lib/domain/types";
import { useHost } from "./HostContext";
import { DoneRow, ReservationRow, SeatedRow, WalkInSearchRow } from "./RailRows";
import { applyOrder, doneList, searchDate, seatedList, stableOrder, upcomingList } from "./railModel";
import { useFocusRescue } from "./useFocusRescue";

export type RailTab = "upcoming" | "waitlist" | "seated";

/**
 * Keep the shown order while the host is touching / focused in the list (+2 s after),
 * so a poll never moves a row under the finger. Pure ordering lives in railModel.
 */
function useStableIds(ids: ID[], frozen: boolean): ID[] {
  const key = ids.join(",");
  const [held, setHeld] = useState<{ key: string; order: ID[] }>({ key, order: ids });
  if (!frozen && held.key !== key) setHeld({ key, order: ids });
  return frozen ? stableOrder(held.order, ids) : ids;
}

function useInteracting(): { frozen: boolean; handlers: Record<string, () => void> } {
  const [inside, setInside] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [cooling, setCooling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const release = () => {
    setCooling(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCooling(false), 2000);
  };
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return {
    frozen: inside || focusWithin || cooling,
    handlers: {
      onPointerEnter: () => setInside(true),
      onPointerLeave: () => {
        setInside(false);
        release();
      },
      onFocus: () => setFocusWithin(true),
      onBlur: () => {
        setFocusWithin(false);
        release();
      },
    },
  };
}

export interface RailProps {
  tab: RailTab;
  onTab: (t: RailTab) => void;
  query: string;
}

export function Rail({ tab, onTab, query }: RailProps) {
  const { snap, date, isToday, locationId } = useHost();
  const { frozen, handlers } = useInteracting();
  const [showDone, setShowDone] = useState(false);

  const upcoming = upcomingList(snap, date);
  const seated = isToday ? seatedList(snap) : [];
  const done = doneList(snap, date);
  const waitCount = activeWaitlist(snap).length;

  const upOrder = useStableIds(upcoming.map((r) => r.id), frozen);
  const seatOrder = useStableIds(seated.map((s) => s.visit.id), frozen);
  const upcomingShown = applyOrder(upcoming, upOrder, (r) => r.id);
  const seatedShown = applyOrder(seated, seatOrder, (s) => s.visit.id);

  const tabs: { id: RailTab; label: string; count: number; hidden?: boolean }[] = [
    { id: "upcoming", label: "Upcoming", count: upcoming.length },
    { id: "waitlist", label: "Waitlist", count: waitCount, hidden: !isToday },
    { id: "seated", label: "Seated", count: seated.length, hidden: !isToday },
  ];
  const visibleTabs = tabs.filter((t) => !t.hidden);
  const current = visibleTabs.some((t) => t.id === tab) ? tab : "upcoming";
  const refs = useRef<Partial<Record<RailTab, HTMLButtonElement | null>>>({});

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % visibleTabs.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + visibleTabs.length) % visibleTabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = visibleTabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const t = visibleTabs[next].id;
    onTab(t);
    refs.current[t]?.focus();
  }

  const searching = query.trim().length > 0;
  const results = searching ? searchDate(snap, date, query) : null;
  const rootRef = useRef<HTMLDivElement>(null);
  useFocusRescue(rootRef);

  return (
    <div ref={rootRef} className="flex h-full min-h-0 flex-col outline-none" data-host-rail="">
      {isToday && !searching && (
        <div className="shrink-0 px-3 pt-2 empty:hidden">
          <NeedsYouStack locationId={locationId} compact />
        </div>
      )}

      {!searching && (
        <div role="tablist" aria-label="Reservations" className="flex min-w-0 shrink-0 gap-1 px-3 pb-2 pt-3">
          {visibleTabs.map((t, i) => {
            const selected = t.id === current;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  refs.current[t.id] = el;
                }}
                id={`rail-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`rail-panel-${t.id}`}
                aria-label={`${t.label}, ${t.count}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => onTab(t.id)}
                onKeyDown={(e) => onTabKey(e, i)}
                className={cn(
                  "flex min-h-11 min-w-0 flex-1 flex-wrap items-center justify-center gap-x-1.5 rounded-[10px] px-1.5 py-1 text-center text-subhead font-semibold leading-tight [overflow-wrap:anywhere] [hyphens:auto]",
                  "outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring",
                  selected ? "bg-fill-strong text-text-primary" : "text-text-secondary hover:bg-fill",
                )}
              >
                <span className="min-w-0">{t.label}</span>
                <span className="tabular text-footnote font-semibold text-text-secondary">{t.count}</span>
              </button>
            );
          })}
        </div>
      )}

      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        role={searching ? "region" : "tabpanel"}
        id={searching ? undefined : `rail-panel-${current}`}
        aria-labelledby={searching ? undefined : `rail-tab-${current}`}
        aria-label={searching ? `Search results for ${query}` : undefined}
        {...handlers}
      >
        {searching && results && (
          <>
            <h2 className="px-4 pb-1 pt-3 text-footnote font-semibold text-text-secondary">
              {results.reservations.length + results.walkIns.length} found for “{query.trim()}” · {formatLocalDate(date)}
            </h2>
            {results.reservations.length + results.walkIns.length === 0 ? (
              <EmptyState compact icon="search" title="No one by that name" body="Search by name, the last digits of a phone number, or a code like SHJ-4F7K." titleAs="p" />
            ) : (
              <ul aria-label="Search results">
                {results.reservations.map((r) =>
                  r.status === "seated" ? (
                    <SeatedFromReservation key={r.id} id={r.id} />
                  ) : r.status === "finished" || r.status === "cancelled" || r.status === "no_show" ? (
                    <DoneRow key={r.id} r={r} />
                  ) : (
                    <ReservationRow key={r.id} r={r} />
                  ),
                )}
                {results.walkIns.map((v) => (
                  <WalkInSearchRow key={v.id} visit={v} />
                ))}
              </ul>
            )}
          </>
        )}

        {!searching && current === "upcoming" && (
          <>
            {upcomingShown.length === 0 ? (
              <EmptyState
                compact
                icon="calendar"
                titleAs="p"
                title={isToday ? (done.length ? "No more reservations tonight." : "No reservations yet tonight.") : "No reservations on this day."}
                body={isToday ? "Walk-ins and phone bookings will appear here." : undefined}
              />
            ) : (
              <ul aria-label={`Upcoming, ${upcomingShown.length}`}>
                {upcomingShown.map((r) => (
                  <ReservationRow key={r.id} r={r} />
                ))}
              </ul>
            )}
            {done.length > 0 && (
              <div className="pb-4">
                <button
                  type="button"
                  aria-expanded={showDone}
                  aria-controls="rail-done"
                  onClick={() => setShowDone((v) => !v)}
                  className="flex min-h-11 w-full items-center gap-2 px-4 text-footnote font-semibold text-text-secondary outline-none hover:text-text-primary focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:-outline-offset-[3px]"
                >
                  <Icon name={showDone ? "chevron-down" : "chevron-right"} size={16} />
                  {isToday ? "Done tonight" : "Done"} · <span className="tabular">{done.length}</span>
                </button>
                {showDone && (
                  <ul id="rail-done" aria-label="Done">
                    {done.map((r) => (
                      <DoneRow key={r.id} r={r} />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        )}

        {!searching && current === "seated" && (
          seatedShown.length === 0 ? (
            <EmptyState compact icon="table" titleAs="p" title="No tables seated yet." />
          ) : (
            <ul aria-label={`Seated, ${seatedShown.length}`}>
              {seatedShown.map((s) => (
                <SeatedRow key={s.visit.id} visit={s.visit} minutesRemaining={s.minutesRemaining} />
              ))}
            </ul>
          )
        )}

        {!searching && current === "waitlist" && (
          <div className="px-1 pb-4">
            <WaitlistPanel locationId={locationId} />
          </div>
        )}
      </div>
    </div>
  );
}

function SeatedFromReservation({ id }: { id: ID }) {
  const { snap } = useHost();
  const visit = snap.visits.find((v) => v.reservationId === id && v.status === "seated");
  const r = snap.reservations.find((x) => x.id === id);
  if (!visit) return r ? <DoneRow r={r} /> : null;
  const state = snap.tableStates.find((s) => s.visitId === visit.id);
  return <SeatedRow visit={visit} minutesRemaining={state?.minutesRemaining ?? null} />;
}
