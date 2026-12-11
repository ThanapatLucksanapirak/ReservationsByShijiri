"use client";

import Link from "next/link";
import { useId, useMemo, useRef, useState } from "react";
import {
  Banner,
  Button,
  EmptyState,
  GroupedList,
  Icon,
  IconButton,
  ListRow,
  Sheet,
  Skeleton,
  StatusPill,
  useToast,
} from "@/components/ui";
import { GuestProfileSheet, GuestTags } from "@/features/guests";
import {
  actions,
  formatPhone,
  formatTime,
  isApiError,
  tableLabel,
  useClockReady,
  useNowMinute,
  useStaffSnapshot,
} from "@/lib/client";
import type { ID, StaffSnapshot, TableCandidate, WaitlistEntry, WaitlistLeftReason } from "@/lib/domain/types";
import { cn } from "@/lib/ui";
import { dismissMockHint, showMockHint, useMockHint } from "./mockHint";
import { allocateFits, graceInfo, quoteRangeText, splitWaitlist, waitedInfo } from "./model";
import { SeatOptions } from "./SeatOptions";
import { WaitlistForm } from "./WaitlistForm";

type SheetState =
  | { kind: "add" }
  | { kind: "entry"; id: ID }
  | { kind: "remove"; id: ID }
  | { kind: "edit"; id: ID }
  | { kind: "seat"; id: ID }
  | null;

const REMOVE_REASONS: { reason: WaitlistLeftReason; label: string; sub: string }[] = [
  { reason: "walked_away", label: "Walked away", sub: "They left without telling us." },
  { reason: "no_response", label: "No answer", sub: "We texted and they didn't come back in time." },
  { reason: "guest_cancelled", label: "Guest cancelled", sub: "They told us they're leaving." },
  { reason: "removed", label: "Duplicate or other", sub: "Removed by the host." },
];

const REASON_TEXT: Record<WaitlistLeftReason, string> = {
  walked_away: "walked away",
  no_response: "no answer",
  guest_cancelled: "guest cancelled",
  removed: "removed",
};

/** Waitlist panel for the host rail (340-380px) or full width. Data from the shared snapshot. */
export function WaitlistPanel({ locationId }: { locationId: string }) {
  const { data: snap, error, refresh } = useStaffSnapshot(locationId);
  const toast = useToast();
  const now = useNowMinute();
  const clockReady = useClockReady();
  const nowMs = clockReady ? now.getTime() : null;
  const hint = useMockHint();

  const [sheet, setSheet] = useState<SheetState>(null);
  const [guestId, setGuestId] = useState<ID | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [busyId, setBusyId] = useState<ID | null>(null);
  const lastTrigger = useRef<HTMLElement | null>(null);
  const uid = useId();
  const headingId = `${uid}-heading`;
  const doneId = `${uid}-done`;

  const tz = snap?.config.location.timeZone ?? "America/New_York";
  const split = useMemo(
    () => (snap ? splitWaitlist(snap.waitlist, locationId, snap.today, tz) : null),
    [snap, locationId, tz],
  );
  const nowIso = nowMs !== null ? new Date(nowMs).toISOString() : null;
  const fits = useMemo(() => {
    if (!snap || !split || !nowIso || snap.config.location.id !== locationId) return new Map<ID, TableCandidate>();
    try {
      return allocateFits(snap.config, snap, split.active, nowIso);
    } catch {
      return new Map<ID, TableCandidate>();
    }
  }, [snap, split, nowIso, locationId]);

  function open(next: SheetState, trigger?: HTMLElement | null) {
    if (trigger) lastTrigger.current = trigger;
    setSheet(next);
  }
  function closeAll() {
    setSheet(null);
    const t = lastTrigger.current;
    requestAnimationFrame(() => {
      if (t && t.isConnected) t.focus();
    });
  }

  async function notify(entry: WaitlistEntry) {
    if (busyId) return;
    setBusyId(entry.id);
    try {
      const e = await actions.waitlist.notify(entry.id);
      toast.success(
        `${e.name} notified · ${formatTime(e.notifiedAt ?? e.joinedAt, tz)}`,
        e.phone ? "Texted: your table is ready." : "No phone on file: call their name at the stand.",
      );
      showMockHint(e.phone ? `"Table ready" text to ${e.name}.` : `${e.name} has no phone on file.`);
    } catch (err) {
      toast.error("Not notified", isApiError(err) ? err.message : "Try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function requeue(entry: WaitlistEntry, verb = "is back on the list") {
    try {
      await actions.waitlist.requeue(entry.id);
      toast.success(`${entry.name} ${verb}`);
    } catch (err) {
      toast.error("Not changed", isApiError(err) ? err.message : "Try again.");
    }
  }

  async function remove(entry: WaitlistEntry, reason: WaitlistLeftReason) {
    try {
      await actions.waitlist.leave(entry.id, reason);
      closeAll();
      toast({
        title: `${entry.name} removed · ${REASON_TEXT[reason]}`,
        tone: "info",
        action: { label: "Undo", kind: "undo", onClick: () => void requeue(entry, "is back on the list") },
      });
    } catch (err) {
      toast.error("Not removed", isApiError(err) ? err.message : "Try again.");
    }
  }

  if (!snap || !split) {
    if (error) {
      return (
        <Banner
          tone="error"
          title="Can't reach the server."
          action={
            <Button variant="plain" onClick={() => void refresh()}>
              Try again
            </Button>
          }
        >
          {error.message}
        </Banner>
      );
    }
    return (
      <div className="flex flex-col gap-2 p-3" aria-busy="true">
        <span className="sr-only" role="status">
          Loading waitlist
        </span>
        <Skeleton shape="block" height={64} className="rounded-md" />
        <Skeleton shape="block" height={64} className="rounded-md" />
      </div>
    );
  }

  const { active, positions, done } = split;
  const grace = snap.config.bookingRules.waitlistNotifyGraceMin;
  const findEntry = (id: ID) => snap.waitlist.find((w) => w.id === id) ?? null;
  const sheetEntry = sheet && sheet.kind !== "add" ? findEntry(sheet.id) : null;
  const waitingCount = active.filter((w) => w.status === "waiting").length;
  const notifiedCount = active.length - waitingCount;

  return (
    <section aria-labelledby={headingId} className="flex flex-col" data-waitlist-panel={locationId}>
      <div className="flex min-h-[52px] items-center gap-2 px-3">
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="text-headline">
            Waitlist <span className="tabular text-text-secondary">{active.length}</span>
          </h2>
          <p className="tabular truncate text-footnote text-text-secondary">
            {active.length === 0
              ? "No one waiting"
              : `${waitingCount} waiting${notifiedCount ? ` · ${notifiedCount} notified` : ""}`}
          </p>
        </div>
        <Button
          variant="tinted"
          leading={<Icon name="plus" size={18} />}
          onClick={(e) => open({ kind: "add" }, e.currentTarget)}
          aria-label="Add to waitlist"
        >
          Add
        </Button>
      </div>

      {hint && (
        <div className="mx-3 mb-2 flex items-center gap-2 rounded-[10px] bg-fill px-3 py-1.5 text-footnote text-text-secondary">
          <Icon name="message" size={15} />
          <span className="min-w-0 flex-1">
            {hint.text}{" "}
            <Link href="/ops#outbox" className="font-semibold text-accent underline-offset-2 hover:underline">
              See Demo outbox
            </Link>
          </span>
          <IconButton icon="x" size="sm" aria-label="Dismiss hint" onClick={dismissMockHint} />
        </div>
      )}

      {active.length === 0 ? (
        <EmptyState
          compact
          icon="hourglass"
          titleAs="p"
          title="No one is waiting."
          body="When tables are full, add walk-ins here and we'll quote an honest range."
        />
      ) : (
        <ol aria-label={`Waitlist, ${active.length} ${active.length === 1 ? "party" : "parties"}`} className="hairline-t">
          {active.map((w) => (
            <EntryRow
              key={w.id}
              entry={w}
              position={positions.get(w.id) ?? 0}
              nowMs={nowMs}
              graceMin={grace}
              fit={fits.get(w.id) ?? null}
              busy={busyId === w.id}
              onOpen={(el) => open({ kind: "entry", id: w.id }, el)}
              onNotify={() => void notify(w)}
              onSeat={(el) => open({ kind: "seat", id: w.id }, el)}
              onWalkedAway={() => void remove(w, "walked_away")}
            />
          ))}
        </ol>
      )}

      {done.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            aria-expanded={showDone}
            aria-controls={doneId}
            onClick={() => setShowDone((v) => !v)}
            className="flex min-h-11 w-full items-center gap-2 px-4 text-footnote font-semibold text-text-secondary outline-none hover:text-text-primary focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:-outline-offset-[3px]"
          >
            <Icon name={showDone ? "chevron-down" : "chevron-right"} size={16} />
            Done tonight · <span className="tabular">{done.length}</span>
          </button>
          {showDone && (
            <ul id={doneId} aria-label="Done tonight">
              {done.map((w) => (
                <DoneRow
                  key={w.id}
                  entry={w}
                  snap={snap}
                  tz={tz}
                  onOpen={(el) => open({ kind: "entry", id: w.id }, el)}
                  onReAdd={() => void requeue(w, "is back on the list")}
                />
              ))}
            </ul>
          )}
        </div>
      )}

      {/* ---------------- sheets ---------------- */}
      <Sheet open={sheet?.kind === "add"} onClose={closeAll} size="sm" title="Add to waitlist">
        <WaitlistForm locationId={locationId} timeZone={tz} mode="add" autoFocusName onDone={closeAll} onCancel={closeAll} />
      </Sheet>

      <Sheet
        open={sheet?.kind === "entry" && !!sheetEntry}
        onClose={closeAll}
        size="sm"
        title={sheetEntry?.name ?? "Waitlist"}
        description={
          sheetEntry
            ? `Party of ${sheetEntry.partySize} · joined ${formatTime(sheetEntry.joinedAt, tz)}${
                positions.get(sheetEntry.id) ? ` · #${positions.get(sheetEntry.id)} in line` : ""
              }`
            : undefined
        }
      >
        {sheetEntry && (
          <EntryDetails
            entry={sheetEntry}
            snap={snap}
            tz={tz}
            nowMs={nowMs}
            graceMin={grace}
            fit={fits.get(sheetEntry.id) ?? null}
            onNotify={() => {
              void notify(sheetEntry);
            }}
            onSeat={() => setSheet({ kind: "seat", id: sheetEntry.id })}
            onEdit={() => setSheet({ kind: "edit", id: sheetEntry.id })}
            onRemove={() => setSheet({ kind: "remove", id: sheetEntry.id })}
            onWalkedAway={() => void remove(sheetEntry, "walked_away")}
            onRequeue={() => void requeue(sheetEntry, sheetEntry.status === "notified" ? "is back to waiting" : "is back on the list")}
            onGuest={() => {
              setSheet(null);
              setGuestId(sheetEntry.guestId);
            }}
          />
        )}
      </Sheet>

      <Sheet
        open={sheet?.kind === "remove" && !!sheetEntry}
        onClose={closeAll}
        size="sm"
        title={sheetEntry ? `Remove ${sheetEntry.name}?` : "Remove"}
        description="Choose why. You can undo right after."
      >
        {sheetEntry && (
          <div className="flex flex-col gap-4">
            <GroupedList aria-label="Reason">
              {REMOVE_REASONS.map((r) => (
                <ListRow
                  key={r.reason}
                  title={r.label}
                  subtitle={r.sub}
                  destructive={r.reason === "removed"}
                  onClick={() => void remove(sheetEntry, r.reason)}
                  disabled={sheetEntry.status !== "waiting" && sheetEntry.status !== "notified"}
                />
              ))}
            </GroupedList>
            <Button variant="plain" size="lg" fullWidth onClick={() => setSheet({ kind: "entry", id: sheetEntry.id })}>
              Keep on the list
            </Button>
          </div>
        )}
      </Sheet>

      <Sheet open={sheet?.kind === "edit" && !!sheetEntry} onClose={closeAll} size="sm" title={sheetEntry ? `Edit ${sheetEntry.name}` : "Edit"}>
        {sheetEntry && (
          <WaitlistForm
            key={sheetEntry.id}
            locationId={locationId}
            timeZone={tz}
            mode="edit"
            entry={sheetEntry}
            onDone={closeAll}
            onCancel={() => setSheet({ kind: "entry", id: sheetEntry.id })}
          />
        )}
      </Sheet>

      <Sheet
        open={sheet?.kind === "seat" && !!sheetEntry}
        onClose={closeAll}
        size="sm"
        title={sheetEntry ? `Seat ${sheetEntry.name} · ${sheetEntry.partySize}` : "Seat"}
        description="Best tables free right now."
      >
        {sheetEntry && (
          <SeatOptions
            key={sheetEntry.id}
            locationId={locationId}
            partySize={sheetEntry.partySize}
            timeZone={tz}
            mode="waitlist"
            disabledReason={
              sheetEntry.status === "waiting" || sheetEntry.status === "notified"
                ? null
                : `${sheetEntry.name} is no longer on the list (${sheetEntry.status}).`
            }
            onSeat={async (c, allowShort) => {
              await actions.waitlist.seat(sheetEntry.id, c.tableIds, allowShort ? { allowShort: true } : {});
              closeAll();
              toast.success(`${sheetEntry.name} seated at ${c.label}`);
            }}
          />
        )}
      </Sheet>

      <GuestProfileSheet guestId={guestId} open={!!guestId} onClose={() => setGuestId(null)} />
    </section>
  );
}

// ------------------------------------------------------------------ rows

interface EntryRowProps {
  entry: WaitlistEntry;
  position: number;
  nowMs: number | null;
  graceMin: number;
  fit: TableCandidate | null;
  busy: boolean;
  onOpen: (el: HTMLElement) => void;
  onNotify: () => void;
  onSeat: (el: HTMLElement) => void;
  /** W8: remove a notified party that never came back. */
  onWalkedAway: () => void;
}

function EntryRow({ entry: w, position, nowMs, graceMin, fit, busy, onOpen, onNotify, onSeat, onWalkedAway }: EntryRowProps) {
  const waited = nowMs !== null ? waitedInfo(w, nowMs) : null;
  const g = w.status === "notified" && nowMs !== null ? graceInfo(w.notifiedAt, nowMs, graceMin) : null;
  const notified = w.status === "notified";
  const contact = w.phone ? (w.smsConsent ? "Texts OK" : "Phone, no texts") : "No phone";
  const spoken = [
    `Number ${position}`,
    `${w.name}, party of ${w.partySize}`,
    waited ? `waited ${waited.waitedMin} minutes, quoted ${quoteRangeText(w.quotedMinLow, w.quotedMinHigh)}` : null,
    waited?.overQuote ? "over quote" : null,
    notified ? `notified${g ? ` ${g.sinceMin} minutes ago, ${g.expired ? "grace time over" : `${g.leftMin} minutes left`}` : ""}` : "waiting",
    fit && !notified ? `${fit.label} fits now` : null,
    contact,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <li data-waitlist-row={w.id} data-focus-row={`wait:${w.id}`} className="relative hairline-b hover:bg-fill/60">
      <button
        type="button"
        aria-label={`${spoken}. Open actions`}
        onClick={(e) => onOpen(e.currentTarget)}
        className="flex w-full gap-2.5 py-2 pl-3 pr-2 text-left outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:-outline-offset-[3px]"
      >
        <span className="flex min-h-11 w-8 shrink-0 items-start pt-2.5">
          <span
            aria-hidden="true"
            className="tabular flex size-7 items-center justify-center rounded-full border border-separator-strong text-subhead font-semibold"
          >
            {position}
          </span>
        </span>
        <span className="min-w-0 flex-1" style={{ paddingRight: notified ? 84 : 100 }}>
          <span className="flex min-h-11 min-w-0 items-center gap-1.5">
            <span className="truncate text-callout font-semibold">{w.name}</span>
            <span className="tabular shrink-0 text-callout text-text-secondary">· {w.partySize}</span>
            {w.guestId && <GuestTags guestId={w.guestId} max={1} />}
          </span>
          <span className="-mt-1 block">
            {waited && (
              <span className="tabular block text-footnote text-text-secondary">
                {waited.text}
                {waited.overQuote && <span className="font-semibold text-warning-text"> · Over quote</span>}
              </span>
            )}
            <span className="mt-1 flex flex-wrap items-center gap-1.5 pb-0.5">
              <StatusPill kind={w.status} size="sm" label={notified && g ? `Notified ${g.sinceMin} min` : undefined} />
              {g && (
                <span className={cn("tabular text-caption font-semibold", g.expired ? "text-warning-text" : "text-text-secondary")}>
                  {g.text}
                </span>
              )}
              {fit && (
                <span className="tabular inline-flex h-5 items-center gap-1 rounded-full bg-status-available-bg px-2 text-caption font-semibold text-status-available-text">
                  <Icon name="check" size={12} strokeWidth={2.5} />
                  {fit.label} fits
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-caption text-text-secondary">
                <Icon name={w.phone ? (w.smsConsent ? "message" : "phone") : "user"} size={13} />
                {contact}
              </span>
            </span>
          </span>
        </span>
      </button>
      <div className="absolute right-2 top-2 flex items-center">
        {notified && g?.walkedAway ? (
          <Button variant="tinted" onClick={onWalkedAway} aria-label={`Remove ${w.name}, walked away`} data-row-primary="">
            Remove
          </Button>
        ) : notified ? (
          <Button onClick={(e) => onSeat(e.currentTarget)} aria-label={`Seat ${w.name}`} data-row-primary="">
            Seat
          </Button>
        ) : (
          <Button
            data-row-primary=""
            variant={fit ? "tinted" : "gray"}
            loading={busy}
            onClick={onNotify}
            aria-label={`Notify ${w.name}${fit ? `, ${fit.label} fits` : ""}`}
          >
            Notify
          </Button>
        )}
      </div>
    </li>
  );
}

function DoneRow({
  entry: w,
  snap,
  tz,
  onOpen,
  onReAdd,
}: {
  entry: WaitlistEntry;
  snap: StaffSnapshot;
  tz: string;
  onOpen: (el: HTMLElement) => void;
  onReAdd: () => void;
}) {
  const visit = w.visitId ? snap.visits.find((v) => v.id === w.visitId) : null;
  const sub =
    w.status === "seated"
      ? `Seated${visit ? ` at ${tableLabel(snap, visit.tableIds)}` : ""}${w.seatedAt ? ` · ${formatTime(w.seatedAt, tz)}` : ""}`
      : `Left${w.leftReason ? ` · ${REASON_TEXT[w.leftReason]}` : ""}${w.leftAt ? ` · ${formatTime(w.leftAt, tz)}` : ""}`;
  return (
    <li className="relative hairline-b">
      <button
        type="button"
        onClick={(e) => onOpen(e.currentTarget)}
        aria-label={`${w.name}, party of ${w.partySize}. ${sub}. Open details`}
        className="flex min-h-[52px] w-full items-center gap-2 py-1.5 pl-4 pr-28 text-left outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:-outline-offset-[3px]"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-subhead font-semibold text-text-secondary">
            {w.name} <span className="tabular font-normal">· {w.partySize}</span>
          </span>
          <span className="tabular block truncate text-footnote text-text-secondary">{sub}</span>
        </span>
      </button>
      <div className="absolute right-2 top-1/2 -translate-y-1/2">
        {w.status === "left" ? (
          <Button size="sm" variant="tinted" onClick={onReAdd} aria-label={`Re-add ${w.name} to the waitlist`}>
            Re-add
          </Button>
        ) : (
          <StatusPill kind="seated" size="sm" />
        )}
      </div>
    </li>
  );
}

// ------------------------------------------------------------------ entry details

function EntryDetails({
  entry: w,
  snap,
  tz,
  nowMs,
  graceMin,
  fit,
  onNotify,
  onSeat,
  onEdit,
  onRemove,
  onRequeue,
  onGuest,
  onWalkedAway,
}: {
  entry: WaitlistEntry;
  snap: StaffSnapshot;
  tz: string;
  nowMs: number | null;
  graceMin: number;
  fit: TableCandidate | null;
  onNotify: () => void;
  onSeat: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onRequeue: () => void;
  onGuest: () => void;
  onWalkedAway: () => void;
}) {
  const active = w.status === "waiting" || w.status === "notified";
  const waited = nowMs !== null ? waitedInfo(w, nowMs) : null;
  const g = w.status === "notified" && nowMs !== null ? graceInfo(w.notifiedAt, nowMs, graceMin) : null;
  const visit = w.visitId ? snap.visits.find((v) => v.id === w.visitId) : null;
  const path = `/w/${w.token}`;
  const [copied, setCopied] = useState(false);

  async function copy() {
    const url = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("Copy the guest view link", url);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill kind={w.status} size="md" label={g ? `Notified ${g.sinceMin} min` : undefined} />
          {g && (
            <span className={cn("tabular text-footnote font-semibold", g.expired ? "text-warning-text" : "text-text-secondary")}>
              {g.text}
            </span>
          )}
          {w.status === "seated" && visit && (
            <span className="tabular text-footnote text-text-secondary">
              at {tableLabel(snap, visit.tableIds)}
              {w.seatedAt ? ` · ${formatTime(w.seatedAt, tz)}` : ""}
            </span>
          )}
        </div>
        {waited && active && (
          <p className="tabular text-subhead text-text-secondary">
            {waited.text}
            {waited.overQuote && <span className="font-semibold text-warning-text"> · Over quote</span>}
          </p>
        )}
        {fit && active && (
          <p className="text-subhead text-status-available-text">
            {fit.label} fits now · {fit.reasons.filter((r) => r !== "Assigned table").slice(-1)[0]}
          </p>
        )}
      </div>

      {active && (
        <div className="flex flex-col gap-2">
          {w.status === "waiting" ? (
            <>
              <Button size="lg" fullWidth variant={fit ? "filled" : "tinted"} onClick={onNotify}>
                Notify · table ready
              </Button>
              <Button size="lg" fullWidth variant="gray" onClick={onSeat}>
                Seat now…
              </Button>
            </>
          ) : (
            <>
              {g?.walkedAway ? (
                <Button size="lg" fullWidth onClick={onWalkedAway}>
                  Remove · walked away
                </Button>
              ) : null}
              <Button size="lg" fullWidth variant={g?.walkedAway ? "gray" : "filled"} onClick={onSeat}>
                Seat…
              </Button>
              <Button size="lg" fullWidth variant="gray" onClick={onRequeue}>
                Back to waiting
              </Button>
            </>
          )}
        </div>
      )}

      <GroupedList header="Details">
        <ListRow
          title="Phone"
          trailing={w.phone ? <span className="tabular">{formatPhone(w.phone)}</span> : "None"}
        />
        <ListRow title="Text messages" trailing={w.phone ? (w.smsConsent ? "OK to text" : "Not agreed") : "No phone"} />
        <ListRow title="Quoted" trailing={<span className="tabular">{quoteRangeText(w.quotedMinLow, w.quotedMinHigh)}</span>} />
        {w.notes && <ListRow title="Notes" subtitle={w.notes} />}
      </GroupedList>

      <GroupedList header="Guest view (demo)" footer="The page the guest opens from their text. Times update live.">
        <ListRow
          title={<span className="font-mono text-subhead [overflow-wrap:anywhere]">{path}</span>}
          trailing={
            <span className="flex items-center gap-1">
              <Button size="sm" variant="plain" onClick={() => void copy()} aria-label="Copy guest view link">
                {copied ? "Copied" : "Copy"}
              </Button>
              <Button size="sm" variant="plain" href={path} target="_blank" rel="noopener" aria-label="Open guest view in a new tab">
                Open
              </Button>
            </span>
          }
        />
      </GroupedList>

      {(active || w.guestId || w.status === "left") && (
        <GroupedList aria-label="More actions">
          {active && <ListRow title="Edit details or quote" leading={<Icon name="edit" size={18} />} chevron onClick={onEdit} />}
          {w.guestId && <ListRow title="Guest profile" leading={<Icon name="user" size={18} />} chevron onClick={onGuest} />}
          {w.status === "left" && <ListRow title="Re-add to waitlist" leading={<Icon name="refresh" size={18} />} onClick={onRequeue} />}
          {active && (
            <ListRow title="Remove from waitlist…" leading={<Icon name="trash" size={18} />} destructive onClick={onRemove} />
          )}
        </GroupedList>
      )}
    </div>
  );
}
