"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Banner, Button, Checkbox, ConfirmDialog, SegmentedControl, Skeleton, useToast } from "@/components/ui";
import { GuestProfileSheet } from "@/features/waitlist";
import { cn, useMediaQuery } from "@/lib/ui";
import { cancellationOutcome, isInsideCancelWindow } from "@/lib/domain/payment";
import type { ID, LocalDate, Reservation, StaffSnapshot, TableUnavailableDetails, Visit } from "@/lib/domain/types";
import {
  actions,
  formatMoney,
  formatTime,
  guestById,
  guestName,
  isApiError,
  tableLabel,
  tableStateFor,
  useClockReady,
  useCurrentLocation,
  useNowMinute,
  useStaffSnapshot,
  useTableSuggestions,
  visitName,
  useStaffRole,
} from "@/lib/client";
import { ReservationDetail, TableDetail } from "./Detail";
import { FloorView, type FloorSeatDecor } from "./FloorView";
import { WalkInPanel } from "@/features/waitlist";
import { HostHeader } from "./HostHeader";
import { HostProvider, type Detail, type HostContextValue, type SeatRequest } from "./HostContext";
import { Legend, LegendKeyButton } from "./Legend";
import { Rail, type RailTab } from "./Rail";
import { EditReservationSheet, NewReservationSheet } from "./ReservationSheets";
import { SeatBar } from "./SeatBar";
import { Timeline } from "./Timeline";
import { floorLayout } from "./floorLayout";
import { surname } from "./format";
import { candidatesForTable, findCandidate, seatBarState, type SeatBarState } from "./seatModel";
import { allergyText } from "./tileModel";
import type { TimelineBlock } from "./timelineModel";
import { useActionRunner } from "./useActionRunner";

const VIEW_KEY = "shijiri:host:view";

/** Floor box inside the size container (cq units = the main panel). See the comment at the call site. */
const FLOOR_MIN_H = "380px";
const FLOOR_H = `max(${FLOOR_MIN_H}, min(calc(100cqh - 12px), calc((100cqw - 12px) * 0.6)))`;
const FLOOR_BOX: CSSProperties = {
  height: FLOOR_H,
  width: `min(calc(100cqw - 12px), calc(${FLOOR_H} * 2.5))`,
};
type MainView = "floor" | "timeline";

interface SeatSession extends SeatRequest {
  /** Chosen tables; null = the top suggestion. */
  pick: ID[] | null;
  /** Server said "short": offer Seat anyway for these tables. */
  shortOffer: { tableIds: ID[]; minutesAvailable: number | null; freeUntil: string | null; message: string } | null;
  error: string | null;
}

export function HostDashboard() {
  const { locationId } = useCurrentLocation();
  const res = useStaffSnapshot(locationId);
  const snap = res.data && res.data.config.location.id === locationId ? res.data : undefined;

  if (!snap) {
    if (res.error && !res.isLoading) {
      return (
        <div className="p-4">
          <h1 className="sr-only">Host stand</h1>
          <Banner
            tone="error"
            title="Can't reach the server"
            action={
              <Button size="sm" variant="tinted" onClick={() => void res.refresh()}>
                Try again
              </Button>
            }
          >
            {res.error.message}
          </Banner>
        </div>
      );
    }
    return <HostSkeleton />;
  }
  return <HostLoaded key={locationId} snap={snap} locationId={locationId} reconnecting={!!res.error} />;
}

function HostSkeleton() {
  return (
    <div className="flex flex-col min-[1000px]:h-[calc(100dvh-136px)] xl:h-[calc(100dvh-84px)]" aria-busy="true">
      <h1 className="sr-only">Host stand</h1>
      <p role="status" className="sr-only">
        Loading the floor…
      </p>
      <div className="hairline-b flex min-h-[56px] items-center gap-3 px-4">
        <Skeleton width={220} height={22} />
        <div className="flex-1" />
        <Skeleton width={160} height={36} />
        <Skeleton width={120} height={36} />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 min-[1000px]:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-3 p-4">
          <Skeleton width={180} height={36} />
          <div className="grid flex-1 grid-cols-4 gap-3">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} shape="block" height={96} />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2 p-3 min-[1000px]:hairline-l">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} shape="block" height={60} />
          ))}
        </div>
      </div>
    </div>
  );
}

function HostLoaded({ snap, locationId, reconnecting }: { snap: StaffSnapshot; locationId: ID; reconnecting: boolean }) {
  const toast = useToast();
  const runner = useActionRunner();
  const nowDate = useNowMinute();
  const clockReady = useClockReady();
  const nowMs = clockReady ? nowDate.getTime() : Date.parse(snap.clock.now);
  const tz = snap.config.location.timeZone;

  const wide = useMediaQuery("(min-width: 1440px)");
  const stacked = useMediaQuery("(max-width: 999px)");

  // ---------------------------------------------------------------- view state
  const [viewDate, setViewDate] = useState<LocalDate | null>(null);
  const date = viewDate ?? snap.today;
  const isToday = date === snap.today;
  const [view, setViewState] = useState<MainView>(() => {
    if (typeof window === "undefined") return "floor";
    return window.localStorage.getItem(VIEW_KEY) === "timeline" ? "timeline" : "floor";
  });
  const setView = useCallback((v: MainView) => {
    setViewState(v);
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* private mode */
    }
  }, []);
  const [pane, setPane] = useState<"floor" | "list">("floor");
  const [railTab, setRailTab] = useState<RailTab>("upcoming");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [seat, setSeat] = useState<SeatSession | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "no_show" | "cancel"; id: ID } | null>(null);
  const [chargeFee, setChargeFee] = useState(false);
  // A6: fees need a manager. Hosts see who can charge instead of a checkbox.
  const { role } = useStaffRole();
  const canChargeRole = role !== "host";
  const [editId, setEditId] = useState<ID | null>(null);
  const [guestId, setGuestId] = useState<ID | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  // Walk-in (host-admin.md 1.9): rail push on iPad, popover by the button on laptop; never a modal.
  const [walkIn, setWalkIn] = useState(false);
  const [walkInSize, setWalkInSize] = useState<number | null>(null);
  const [walkInPick, setWalkInPick] = useState<string | null>(null);
  const detailOrigin = useRef<HTMLElement | null>(null);
  const detailOriginSel = useRef<string | null>(null);
  const seatOrigin = useRef<HTMLElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const layout = useMemo(() => floorLayout(snap.config.tables, snap.config.areas), [snap.config.tables, snap.config.areas]);

  // ---------------------------------------------------------------- detail
  const openDetail = useCallback(
    (d: Detail, origin?: HTMLElement | null) => {
      const el = origin ?? (document.activeElement as HTMLElement | null);
      // Remember a selector too: in push mode the row unmounts while the detail is open.
      const row = el?.closest<HTMLElement>("[data-row-id]")?.dataset.rowId;
      const table = el?.closest<HTMLElement>("[data-table]")?.dataset.table;
      detailOrigin.current = el;
      detailOriginSel.current = row
        ? `[data-row-id="${CSS.escape(row)}"] button`
        : table
          ? `[data-table="${CSS.escape(table)}"]`
          : null;
      setDetail(d);
      if (stacked) setPane("list");
    },
    [stacked, setDetail, setPane],
  );
  const closeDetail = useCallback(() => {
    setDetail(null);
    const el = detailOrigin.current;
    const sel = detailOriginSel.current;
    requestAnimationFrame(() => {
      const again = sel ? document.querySelector<HTMLElement>(sel) : null;
      if (el && el.isConnected) el.focus();
      else if (again) again.focus();
      else document.getElementById("main")?.focus();
    });
  }, [setDetail]);

  // ---------------------------------------------------------------- actions
  const nameOf = useCallback((r: Reservation) => guestName(guestById(snap, r.guestId)), [snap]);

  const undo = useCallback(
    async (r: Reservation) => {
      const name = nameOf(r);
      const out = await runner.run(`undo:${r.id}`, () => actions.reservation.undo(r.id));
      if (out) toast.info(`Undone. ${name} is ${out.status === "confirmed" ? "confirmed" : "booked"} again.`);
    },
    [runner, toast, nameOf],
  );

  /** Undo a seat from the toast: the server ends the visit, frees the tables and puts the party back to "arrived". */
  const undoSeat = useCallback(
    async (id: ID, who: string, label: string) => {
      const out = await runner.run(`undo:${id}`, () => actions.reservation.undo(id), {
        onError: () => {
          toast.error(`Couldn't undo. ${who} is still at ${label}.`, "Use Move or Clear table instead.");
          return true;
        },
      });
      if (out) toast.info(`Undone. ${who} is waiting to be seated again.`, `${label} is free.`);
    },
    [runner, toast],
  );

  const arrive = useCallback(
    async (r: Reservation) => {
      const name = nameOf(r);
      const out = await runner.run(`arrive:${r.id}`, () => actions.reservation.arrive(r.id));
      if (out)
        toast({
          title: `${name} is here.`,
          description: "Seat them when the table is ready.",
          tone: "success",
          action: { label: "Undo", kind: "undo", onClick: () => void undo(out) },
        });
    },
    [runner, toast, nameOf, undo],
  );

  const clearVisit = useCallback(
    async (v: Visit) => {
      const label = tableLabel(snap, v.tableIds);
      const out = await runner.run(`clear:${v.id}`, () => actions.visit.finish(v.id));
      if (out) {
        toast({
          title: `${label} is clear.`,
          description: `${visitName(snap, v)} finished.`,
          tone: "success",
          duration: 8000,
          action: {
            label: "Undo",
            kind: "undo",
            onClick: () =>
              void runner.run(`reopen:${v.id}`, async () => {
                await actions.visit.reopen(v.id);
                toast.info(`${visitName(snap, v)} is back at ${label}.`);
              }),
          },
        });
      }
    },
    [runner, toast, snap],
  );

  const extendVisit = useCallback(
    async (v: Visit) => {
      const out = await runner.run(`extend:${v.id}`, () => actions.visit.extend(v.id, 15));
      if (out) toast.success(`${surname(visitName(snap, v))}: 15 more minutes.`, `Expected to leave ${formatTime(out.expectedEndAt, tz)}.`);
    },
    [runner, toast, snap, tz],
  );

  // ---------------------------------------------------------------- walk-in
  const openWalkIn = useCallback(() => {
    setSeat(null);
    setWalkIn(true);
    setWalkInSize(null);
    setWalkInPick(null);
    setView("floor");
    if (stacked) setPane("list");
  }, [stacked, setView]);
  const closeWalkIn = useCallback(() => {
    setWalkIn(false);
    setWalkInSize(null);
    setWalkInPick(null);
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-walkin-button]")?.focus());
  }, []);

  // ---------------------------------------------------------------- seat mode
  const startSeat = useCallback(
    (req: SeatRequest, origin?: HTMLElement | null) => {
      seatOrigin.current = origin ?? (document.activeElement as HTMLElement | null);
      setSeat({ ...req, pick: null, shortOffer: null, error: null });
      setView("floor");
      if (stacked) setPane("floor");
    },
    [setView, stacked, setSeat, setPane],
  );
  const endSeat = useCallback((restoreFocus: boolean) => {
    setSeat(null);
    if (!restoreFocus) return;
    const el = seatOrigin.current;
    requestAnimationFrame(() => {
      if (el && el.isConnected) el.focus();
    });
  }, []);

  const sugg = useTableSuggestions(locationId, seat?.partySize ?? null, {
    reservationId: seat?.reservationId ?? undefined,
    at: seat?.at,
    enabled: !!seat,
  });
  const top = useMemo(() => sugg.data?.candidates ?? [], [sugg.data]);
  const all = useMemo(() => sugg.data?.all ?? [], [sugg.data]);
  const picked = seat ? (seat.pick ? findCandidate(all, seat.pick) : (top[0] ?? null)) : null;
  const tappedId = seat?.pick && !picked ? seat.pick[0] : null;

  const barState: SeatBarState | null = useMemo(() => {
    if (!seat || !sugg.data) return null;
    if (seat.shortOffer) {
      return {
        tone: "tight",
        targetLabel: tableLabel(snap, seat.shortOffer.tableIds),
        tableIds: seat.shortOffer.tableIds,
        reason: `Tight: ${seat.shortOffer.message}`,
        buttonLabel: seat.intent === "seat" ? "Seat anyway" : "Move anyway",
        allowShort: true,
        disabled: false,
      };
    }
    const t = tappedId ? snap.config.tables.find((x) => x.id === tappedId) : null;
    const st = t ? tableStateFor(snap, t.id) : null;
    const occupant = st?.visitId ? snap.visits.find((v) => v.id === st.visitId) : null;
    const hold = st?.holdId ? snap.holds.find((h) => h.id === st.holdId) : null;
    return seatBarState({
      intent: seat.intent,
      partySize: seat.partySize,
      durationMin: sugg.data.durationMin,
      candidate: picked,
      tapped: t
        ? {
            id: t.id,
            name: t.name,
            minSeats: t.minSeats,
            maxSeats: t.maxSeats,
            status: st?.status ?? "open",
            occupant: occupant ? surname(visitName(snap, occupant)) : null,
            minutesRemaining: st?.minutesRemaining ?? null,
            holdReason: hold?.reason ?? null,
            freeUntilLabel: st?.freeUntil ? formatTime(st.freeUntil, tz) : null,
          }
        : null,
      formatClock: (iso) => formatTime(iso, tz),
      finishLabel:
        seat.intent === "move-booking" ? null : formatTime(new Date(nowMs + sugg.data.durationMin * 60_000).toISOString(), tz),
    });
  }, [seat, sugg.data, picked, tappedId, snap, tz, nowMs]);

  // S7: the party's allergy goes on the seat bar, at seat time.
  const seatAllergy = useMemo(() => {
    if (!seat) return null;
    const r = seat.reservationId ? (snap.reservations.find((x) => x.id === seat.reservationId) ?? null) : null;
    const v = seat.visitId ? (snap.visits.find((x) => x.id === seat.visitId) ?? null) : null;
    const resv = r ?? (v?.reservationId ? (snap.reservations.find((x) => x.id === v.reservationId) ?? null) : null);
    const guestId = resv?.guestId ?? v?.guestId ?? null;
    const allergy = allergyText(guestById(snap, guestId), resv);
    if (!allergy) return null;
    const told = !!resv && snap.audit.some((a) => a.entityId === resv.id && a.action === "reservation.kitchen_told");
    return { text: allergy, told };
  }, [seat, snap]);

  const walkSugg = useTableSuggestions(locationId, walkIn && !seat ? walkInSize : null, { enabled: walkIn && !seat && !!walkInSize });
  const seatDecor: FloorSeatDecor | null = useMemo(() => {
    if (!seat && walkIn && walkSugg.data) {
      // Walk-in: the floor shows the same rank rings as seat mode.
      const badges = new Map<ID, number>();
      const ringed = new Set<ID>();
      const ranked = walkSugg.data.candidates.length ? walkSugg.data.candidates : walkSugg.data.all.slice(0, 3);
      ranked.forEach((c, i) => {
        if (!badges.has(c.tableIds[0])) badges.set(c.tableIds[0], i + 1);
        c.tableIds.forEach((id) => ringed.add(id));
      });
      const pickedC = walkInPick ? walkSugg.data.all.find((c) => [...c.tableIds].sort().join("+") === walkInPick) : ranked[0];
      return { badges, ringed, picked: new Set<ID>(pickedC?.tableIds ?? []) };
    }
    if (!seat) return null;
    const badges = new Map<ID, number>();
    const ringed = new Set<ID>();
    top.forEach((c, i) => {
      if (!badges.has(c.tableIds[0])) badges.set(c.tableIds[0], i + 1);
      c.tableIds.forEach((id) => ringed.add(id));
    });
    const pickedIds = new Set<ID>(barState?.tableIds ?? []);
    return { badges, ringed, picked: pickedIds };
  }, [seat, top, barState, walkIn, walkSugg.data, walkInPick]);

  const alternatives = useMemo(() => {
    if (!seat || !barState) return [];
    if (barState.disabled && top[0] && !top.some((c) => barState.tableIds.every((id) => c.tableIds.includes(id)))) return [top[0]];
    const anchor = seat.pick?.[0];
    if (!anchor) return [];
    return candidatesForTable(all, anchor).filter((c) => !c.tableIds.every((id) => barState.tableIds.includes(id)) || c.tableIds.length !== barState.tableIds.length);
  }, [seat, barState, top, all]);

  const pickTables = useCallback((tableIds: ID[]) => {
    setSeat((s) => (s ? { ...s, pick: tableIds, shortOffer: null, error: null } : s));
  }, []);

  const onSeatTableClick = useCallback(
    (tableId: ID) => {
      if (!seat) return;
      const entries = candidatesForTable(all, tableId);
      if (entries.length === 0) {
        pickTables([tableId]);
        return;
      }
      // Tapping the same table again cycles through its predefined combinations.
      const currentIdx = barState ? entries.findIndex((c) => c.tableIds.length === barState.tableIds.length && c.tableIds.every((id) => barState.tableIds.includes(id))) : -1;
      const next = currentIdx >= 0 ? entries[(currentIdx + 1) % entries.length] : entries[0];
      pickTables(next.tableIds);
    },
    [seat, all, barState, pickTables],
  );

  const confirmSeat = useCallback(async () => {
    if (!seat || !barState || barState.disabled) return;
    const s = seat;
    const tableIds = barState.tableIds;
    const allowShort = barState.allowShort;
    const label = tableLabel(snap, tableIds);
    const out = await runner.run(
      "seat",
      async () => {
        if (s.intent === "seat") return actions.reservation.seat(s.reservationId as ID, { tableIds, allowShort: allowShort || undefined });
        if (s.intent === "move-visit") return actions.visit.move(s.visitId as ID, tableIds, { allowShort: allowShort || undefined });
        return actions.reservation.move(s.reservationId as ID, tableIds);
      },
      {
        onError: (e) => {
          if (isApiError(e, "TABLE_UNAVAILABLE")) {
            const d = e.details as TableUnavailableDetails | undefined;
            if (d?.canAllowShort && s.intent !== "move-booking") {
              const until = d.freeUntil ? formatTime(d.freeUntil, tz) : "later";
              setSeat((cur) =>
                cur
                  ? {
                      ...cur,
                      pick: tableIds,
                      error: null,
                      shortOffer: {
                        tableIds,
                        minutesAvailable: d.minutesAvailable,
                        freeUntil: d.freeUntil,
                        message: `${label} is free for ${d.minutesAvailable ?? 0} min; it is needed at ${until}.`,
                      },
                    }
                  : cur,
              );
              return true;
            }
            toast.error(e.message, "Pick another table.");
            setSeat((cur) => (cur ? { ...cur, pick: null, shortOffer: null, error: `${e.message} Pick another table.` } : cur));
            void sugg.refresh();
            return true;
          }
          if (isApiError(e, "INVALID_TRANSITION") || isApiError(e, "NOT_FOUND")) {
            toast.error(staleSeatText(s, snap) ?? `${surname(s.name)} changed on another device. Nothing was ${s.intent === "seat" ? "seated" : "moved"}.`);
            endSeat(true);
            return true;
          }
          return false;
        },
      },
    );
    if (out) {
      const who = surname(s.name);
      if (s.intent === "seat" && s.reservationId) {
        const id = s.reservationId;
        toast({
          title: `${who} seated at ${label}.`,
          tone: "success",
          action: { label: "Undo", kind: "undo", onClick: () => void undoSeat(id, who, label) },
        });
      } else toast.success(`${who} moved to ${label}.`);
      endSeat(false);
    }
  }, [seat, barState, snap, runner, tz, toast, sugg, endSeat, undoSeat]);

  // Seat mode follows the live data: if its target was cancelled, seated elsewhere or removed
  // on another device (seen on a poll), leave seat mode with a plain message.
  const [staleNotice, setStaleNotice] = useState<{ text: string; n: number } | null>(null);
  const staleText = seat ? staleSeatText(seat, snap) : null;
  if (seat && staleText && !runner.isPending("seat")) {
    // Adjusting state while rendering (not in an effect): leave seat mode at once.
    setSeat(null);
    setStaleNotice((p) => ({ text: staleText, n: (p?.n ?? 0) + 1 }));
  }
  useEffect(() => {
    if (!staleNotice) return;
    toast.info(staleNotice.text);
    const el = seatOrigin.current;
    const id = requestAnimationFrame(() => {
      if (el && el.isConnected) el.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [staleNotice, toast]);

  // Focus the confirm button when seat mode opens (keyboard: Enter seats at the top suggestion).
  // Once per session, as soon as the bar has an answer; if the top pick is blocked, focus the bar's Cancel instead.
  const seatKey = seat ? `${seat.intent}:${seat.reservationId}:${seat.visitId}` : null;
  const focusedFor = useRef<string | null>(null);
  const barReady = !!barState;
  useEffect(() => {
    if (!seatKey) {
      focusedFor.current = null;
      return;
    }
    if (!barReady || focusedFor.current === seatKey) return;
    focusedFor.current = seatKey;
    const id = requestAnimationFrame(() => {
      const btn = confirmRef.current;
      if (btn && !btn.disabled) btn.focus();
      else document.querySelector<HTMLButtonElement>("[data-seat-bar] button")?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [seatKey, barReady]);

  // Esc: cancel seat mode, else close a docked / pushed detail (not while typing, not under a dialog).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("[role=dialog],[role=alertdialog],[role=menu]")) return;
      if (document.querySelector("[role=dialog],[role=alertdialog]")) return;
      if (seat) {
        e.preventDefault();
        endSeat(true);
        return;
      }
      if (walkIn) {
        e.preventDefault();
        closeWalkIn();
        return;
      }
      if (detail && !(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT"))) {
        e.preventDefault();
        closeDetail();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [seat, detail, endSeat, closeDetail, walkIn, closeWalkIn]);

  // "W" opens the walk-in (spec 5.4), not while typing or under a dialog.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "w" || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=alertdialog], [role=menu]")) return;
      if (!isToday || walkIn) return;
      e.preventDefault();
      openWalkIn();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isToday, walkIn, openWalkIn]);

  // ---------------------------------------------------------------- selection links
  const { selectedTableIds, highlightIds } = useMemo(() => {
    const tables = new Set<ID>();
    const ids = new Set<ID>();
    if (detail?.kind === "reservation") {
      const r = snap.reservations.find((x) => x.id === detail.id);
      const v = snap.visits.find((x) => x.reservationId === detail.id && x.status === "seated");
      ids.add(detail.id);
      if (v) {
        ids.add(v.id);
        v.tableIds.forEach((t) => tables.add(t));
      } else r?.tableIds.forEach((t) => tables.add(t));
    } else if (detail?.kind === "table") {
      tables.add(detail.id);
      const st = tableStateFor(snap, detail.id);
      if (isToday && st?.visitId) {
        ids.add(st.visitId);
        const v = snap.visits.find((x) => x.id === st.visitId);
        if (v?.reservationId) ids.add(v.reservationId);
      } else if (isToday && st?.nextReservationId) ids.add(st.nextReservationId);
    }
    return { selectedTableIds: tables as ReadonlySet<ID>, highlightIds: ids as ReadonlySet<ID> };
  }, [detail, snap, isToday]);

  // Floor -> list: bring the linked row into view (laptop, where rail and detail are both visible).
  useEffect(() => {
    if (detail?.kind !== "table" || !wide) return;
    for (const id of highlightIds) {
      const row = document.querySelector(`[data-row-id="${CSS.escape(id)}"]`);
      if (row) {
        row.scrollIntoView({ block: "nearest" });
        break;
      }
    }
  }, [detail, wide, highlightIds]);

  // ---------------------------------------------------------------- confirm dialogs
  const confirmRes = confirm ? (snap.reservations.find((r) => r.id === confirm.id) ?? null) : null;
  const askNoShow = useCallback((r: Reservation) => {
    setChargeFee(false);
    setConfirm({ kind: "no_show", id: r.id });
  }, []);
  const askCancel = useCallback((r: Reservation) => {
    setChargeFee(false);
    setConfirm({ kind: "cancel", id: r.id });
  }, []);

  async function doConfirm() {
    if (!confirm || !confirmRes) return;
    const r = confirmRes;
    const name = nameOf(r);
    const kind = confirm.kind;
    const out = await runner.run(`${kind}:${r.id}`, () =>
      kind === "no_show"
        ? actions.reservation.noShow(r.id, { chargeFee: (canChargeRole && chargeFee) || undefined })
        : actions.reservation.cancel(r.id, { chargeFee: (canChargeRole && chargeFee) || undefined }),
    );
    setConfirm(null);
    if (out)
      toast({
        title: kind === "no_show" ? `${name} marked as a no-show.` : `${name}'s reservation cancelled.`,
        description: out.outcome.message,
        tone: "success",
        action: { label: "Undo", kind: "undo", onClick: () => void undo(out.reservation) },
      });
  }

  // ---------------------------------------------------------------- context
  const ctx: HostContextValue = {
    snap,
    locationId,
    tz,
    date,
    isToday,
    nowMs,
    clockReady,
    runner,
    detail,
    openDetail,
    closeDetail,
    seatActive: !!seat,
    startSeat,
    arrive: (r) => void arrive(r),
    undo: (r) => void undo(r),
    clearVisit: (v) => void clearVisit(v),
    extendVisit: (v) => void extendVisit(v),
    confirmNoShow: askNoShow,
    confirmCancel: askCancel,
    openEdit: (r) => setEditId(r.id),
    openGuest: (id) => setGuestId(id),
    highlightIds,
  };

  const onFloorTable = (tableId: ID, el: HTMLElement) => {
    if (seat) onSeatTableClick(tableId);
    else if (walkIn && walkSugg.data) {
      // Walk-in open: a tap on a suggested table picks it in the walk-in panel.
      const c = candidatesForTable(walkSugg.data.all, tableId)[0];
      if (c) setWalkInPick([...c.tableIds].sort().join("+"));
      else toast.info(`${tableLabel(snap, [tableId])} can't take this party now.`);
    } else openDetail({ kind: "table", id: tableId }, el);
  };
  const onBlock = (b: TimelineBlock, el: HTMLElement) => {
    if (b.reservationId) openDetail({ kind: "reservation", id: b.reservationId }, el);
    else openDetail({ kind: "table", id: b.tableId }, el);
  };

  const walkInNode = walkIn ? (
    <WalkInPanel
      locationId={locationId}
      onClose={closeWalkIn}
      onPartySize={(n) => {
        setWalkInSize(n);
        setWalkInPick(null);
      }}
      pickedKey={walkInPick}
      onPickedKey={setWalkInPick}
    />
  ) : null;
  const docked = wide && !!detail && !stacked;
  const detailNode = detail ? (
    detail.kind === "reservation" ? (
      <ReservationDetail key={`r:${detail.id}`} id={detail.id} docked={docked} onClose={closeDetail} />
    ) : (
      <TableDetail key={`t:${detail.id}`} id={detail.id} docked={docked} onClose={closeDetail} />
    )
  ) : null;

  const announce = seat && barState ? `${seat.intent === "seat" ? "Seat" : "Move"} mode for ${seat.name}. ${barState.targetLabel ? `${barState.buttonLabel}.` : ""} Press Escape to cancel.` : "";
  const editRes = editId ? (snap.reservations.find((r) => r.id === editId) ?? null) : null;

  // Payment outcome text for the confirm dialogs (default: no charge).
  let outcomeNoCharge = "";
  let outcomeCharge = "";
  let canCharge = false;
  if (confirmRes) {
    const noShow = confirm?.kind === "no_show";
    const nowIso = new Date(nowMs).toISOString();
    const inside = noShow || isInsideCancelWindow(confirmRes.payment, confirmRes.startsAt, nowIso);
    canCharge = inside && (confirmRes.payment.status === "card_saved" || confirmRes.payment.status === "deposit_paid");
    outcomeNoCharge = cancellationOutcome(confirmRes.payment, confirmRes.startsAt, nowIso, { actor: "staff", chargeFee: false, noShow }).outcome.message;
    outcomeCharge = cancellationOutcome(confirmRes.payment, confirmRes.startsAt, nowIso, { actor: "staff", chargeFee: true, noShow }).outcome.message;
  }

  const showMain = !stacked || pane === "floor";
  const showRail = !stacked || pane === "list";

  return (
    <HostProvider value={ctx}>
      <div
        className={cn(
          "flex flex-col",
          "min-[1000px]:-mb-4 min-[1000px]:h-[calc(100dvh-136px)] xl:-mb-8 xl:h-[calc(100dvh-84px)]",
        )}
        data-host-root=""
      >
        <HostHeader
          snap={snap}
          locationId={locationId}
          date={date}
          isToday={isToday}
          nowMs={clockReady ? nowMs : null}
          onDate={(d) => {
            setViewDate(d === snap.today ? null : d);
            setSeat(null);
          }}
          query={query}
          onQuery={setQuery}
          onNewReservation={() => setNewOpen(true)}
          live={reconnecting ? "reconnecting" : "live"}
          walkInOpen={walkIn}
          onWalkIn={() => (walkIn ? closeWalkIn() : openWalkIn())}
          walkInPopover={walkIn && wide ? walkInNode : null}
        />

        {stacked && (
          <div className="px-3 pt-3">
            {/* One view switch on narrow screens (Floor / Timeline / List), not two stacked controls. */}
            <SegmentedControl
              fullWidth
              aria-label="Show"
              value={pane === "list" ? "list" : view}
              onChange={(v: MainView | "list") => {
                if (v === "list") {
                  setPane("list");
                  return;
                }
                if (seat && v === "timeline") endSeat(false);
                setView(v);
                setPane("floor");
              }}
              options={[
                { value: "floor", label: "Floor" },
                { value: "timeline", label: "Timeline" },
                { value: "list", label: "List" },
              ]}
            />
          </div>
        )}

        <div
          className={cn(
            "grid min-h-0 flex-1 grid-cols-1",
            "min-[1000px]:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]",
            docked && "2xl:grid-cols-[minmax(0,1fr)_380px_360px]",
          )}
        >
          {/* ------------------------------------------------ main pane */}
          {showMain && (
            <section aria-label={view === "floor" ? "Floor" : "Timeline"} className="flex min-h-0 min-w-0 flex-col gap-3 px-3 py-3 xl:px-4">
              <div className="flex min-h-11 shrink-0 items-center gap-3">
                {!stacked && (
                  <SegmentedControl
                    aria-label="Main view"
                    value={view}
                    onChange={(v) => {
                      if (seat && v === "timeline") endSeat(false);
                      setView(v);
                    }}
                    options={[
                      { value: "floor", label: "Floor" },
                      { value: "timeline", label: "Timeline" },
                    ]}
                  />
                )}
                <div className="flex-1" />
                {!isToday && <span className="text-footnote text-text-secondary">Read-only: live actions are for today.</span>}
                {view === "floor" && (
                  <span className="xl:hidden">
                    <LegendKeyButton />
                  </span>
                )}
              </div>

              <div data-toast-anchor="" className="relative min-h-0 flex-1 min-[1000px]:[container-type:size]">
                {view === "floor" ? (
                  stacked ? (
                    // Phone / narrow: keep tiles readable (min 600px wide floor) and scroll sideways inside the panel.
                    <div className="w-full overflow-x-auto overscroll-x-contain rounded-[16px] bg-bg-elevated p-1.5 shadow-elev-1" data-floor-scroll="">
                      <div className="w-full min-w-[600px]">
                        <FloorView layout={layout} selectedTableIds={selectedTableIds} seat={seatDecor} onTableClick={onFloorTable} />
                      </div>
                    </div>
                  ) : (
                    // Tablet / laptop: fill the panel's width and height (no narrow centred block). The floor never
                    // gets shorter than FLOOR_MIN_H (tiles keep name + status + key fact) nor wider than 1.5x its
                    // natural 5:3 shape; when the panel is shorter than the minimum it scrolls inside itself.
                    <div className="flex h-full w-full overflow-auto overscroll-contain rounded-[16px] bg-bg-elevated p-1.5 shadow-elev-1" data-floor-scroll="">
                      <div className="m-auto shrink-0" style={FLOOR_BOX}>
                        <FloorView fill layout={layout} selectedTableIds={selectedTableIds} seat={seatDecor} onTableClick={onFloorTable} />
                      </div>
                    </div>
                  )
                ) : (
                  <div className="h-full min-h-[360px] min-[1000px]:min-h-0">
                    <Timeline
                      layout={layout}
                      selectedTableIds={selectedTableIds}
                      highlightIds={highlightIds}
                      onSelectBlock={onBlock}
                      onSelectTable={(id, el) => openDetail({ kind: "table", id }, el)}
                    />
                  </div>
                )}
              </div>

              <div className="flex min-h-[68px] shrink-0 items-center">
                {seat ? (
                  <SeatBar
                    intent={seat.intent}
                    name={surname(seat.name)}
                    partySize={seat.partySize}
                    state={barState}
                    loading={sugg.isLoading}
                    pending={runner.isPending("seat")}
                    alternatives={alternatives}
                    error={seat.error}
                    allergy={seatAllergy?.text ?? null}
                    kitchenTold={seatAllergy?.told ?? false}
                    onPick={pickTables}
                    onCancel={() => endSeat(true)}
                    onConfirm={() => void confirmSeat()}
                    confirmRef={confirmRef}
                  />
                ) : view === "floor" ? (
                  <>
                    <span className="hidden w-full xl:block">
                      <Legend />
                    </span>
                    <p className="text-footnote text-text-secondary xl:hidden">Tap a table for details. Seat from a reservation in the list.</p>
                  </>
                ) : (
                  <p className="text-footnote text-text-secondary">Tap a block for details. Scroll sideways for later times.</p>
                )}
              </div>
            </section>
          )}

          {/* ------------------------------------------------ rail (detail pushes in below 1440) */}
          {showRail && (
            <aside
              aria-label={detail && !docked ? "Details" : "Reservations and waitlist"}
              className="flex min-h-[480px] min-w-0 flex-col bg-bg-elevated min-[1000px]:min-h-0 min-[1000px]:shadow-[inset_1px_0_0_var(--separator)]"
            >
              {walkIn && !wide ? walkInNode : detail && !docked ? detailNode : <Rail tab={railTab} onTab={setRailTab} query={query} />}
            </aside>
          )}

          {docked && (
            <aside aria-label="Details" className="hidden min-h-0 min-w-0 flex-col bg-bg-elevated shadow-[inset_1px_0_0_var(--separator)] 2xl:flex">
              {detailNode}
            </aside>
          )}
        </div>
      </div>

      <div aria-live="polite" className="sr-only">
        {announce}
      </div>

      <ConfirmDialog
        open={!!confirm && !!confirmRes}
        onClose={() => setConfirm(null)}
        onConfirm={() => void doConfirm()}
        destructive
        loading={!!confirm && runner.isPending(`${confirm.kind}:${confirm.id}`)}
        title={
          confirm?.kind === "no_show"
            ? `Mark ${confirmRes ? nameOf(confirmRes) : ""} as a no-show?`
            : `Cancel ${confirmRes ? nameOf(confirmRes) : ""}'s reservation?`
        }
        description={canChargeRole && chargeFee ? outcomeCharge : outcomeNoCharge}
        confirmLabel={confirm?.kind === "no_show" ? "Mark no-show" : "Cancel reservation"}
        cancelLabel="Keep"
      >
        {canCharge && confirmRes && canChargeRole && (
          <Checkbox
            label={`Charge the fee (${formatMoney(confirmRes.payment.amountCents)})`}
            description="Off by default."
            checked={chargeFee}
            onChange={(e) => setChargeFee(e.target.checked)}
          />
        )}
        {canCharge && confirmRes && !canChargeRole && (
          <p className="text-subhead text-text-secondary">A manager can charge the fee later.</p>
        )}
      </ConfirmDialog>

      <NewReservationSheet
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onCreated={(id) => {
          setDetail({ kind: "reservation", id });
          if (stacked) setPane("list");
        }}
      />
      <EditReservationSheet reservation={editRes} onClose={() => setEditId(null)} />
      <GuestProfileSheet guestId={guestId} open={!!guestId} onClose={() => setGuestId(null)} />
    </HostProvider>
  );
}

/** Plain copy when seat / move mode's target is no longer actionable; null while it still is. */
function staleSeatText(s: SeatRequest, snap: StaffSnapshot): string | null {
  const first = s.name.split(" ")[0] || s.name;
  if (s.intent === "move-visit") {
    const v = s.visitId ? snap.visits.find((x) => x.id === s.visitId) : null;
    if (!v) return `${first}'s table is no longer on the floor. Seat mode closed.`;
    if (v.status !== "seated") return `${first}'s party has left the table. Move closed.`;
    return null;
  }
  const r = s.reservationId ? snap.reservations.find((x) => x.id === s.reservationId) : null;
  if (!r) return `${first}'s reservation is no longer on the book. Seat mode closed.`;
  const ok = s.intent === "seat" ? ["booked", "confirmed", "arrived"] : ["booked", "confirmed"];
  if (ok.includes(r.status)) return null;
  const why: Record<string, string> = {
    cancelled: "was cancelled",
    no_show: "was marked a no-show",
    seated: "was seated elsewhere",
    finished: "has already finished",
    arrived: "has arrived (seat them instead)",
  };
  return `${first}'s reservation ${why[r.status] ?? "changed on another device"}. ${s.intent === "seat" ? "Seat" : "Move"} mode closed.`;
}
