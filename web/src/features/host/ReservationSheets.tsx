"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { Banner, Button, Select, Sheet, Stepper, TextArea, TextField, useToast } from "@/components/ui";
import { MINUTE_MS, formatLocalTime, ms, periodRunsOn, timeToMinutes, minutesToTime, zonedToUtc } from "@/lib/domain/time";
import { buildBusy, findCandidates, turnMinutes } from "@/lib/domain";
import type { EngineState, ID, LocalDate, LocationConfig, Reservation, ServicePeriod, SlotOption, SlotTakenDetails } from "@/lib/domain/types";
import {
  actions,
  formatLocalDate,
  formatTime,
  guestById,
  guestName,
  isApiError,
  newIdempotencyKey,
  tableLabel,
  useAvailability,
} from "@/lib/client";
import { useHost } from "./HostContext";

export interface StaffTimeOption {
  value: string; // ISO instant
  label: string;
}

/**
 * Staff may book any 15-minute step (the period's slot interval) from opening to last seating;
 * online slots are a subset. Past times are left out for today.
 */
export function staffTimes(periods: readonly ServicePeriod[], date: LocalDate, tz: string, nowMs: number | null): StaffTimeOption[] {
  const out: StaffTimeOption[] = [];
  const seen = new Set<string>();
  for (const p of [...periods].sort((a, b) => timeToMinutes(a.opensAt) - timeToMinutes(b.opensAt))) {
    if (!periodRunsOn(p, date)) continue;
    const step = Math.max(5, p.slotIntervalMin || 15);
    for (let m = timeToMinutes(p.opensAt); m <= timeToMinutes(p.lastSeating); m += step) {
      const iso = zonedToUtc(date, minutesToTime(m), tz);
      if (seen.has(iso)) continue;
      if (nowMs !== null && ms(iso) < nowMs - 5 * MINUTE_MS) continue;
      seen.add(iso);
      out.push({ value: iso, label: formatLocalTime(minutesToTime(m)) });
    }
  }
  return out;
}

/**
 * Each staff time, labelled for THIS party size (X2): "no table for 6" when no table or
 * combination is free for the whole turn (checked on the live floor, ignoring the booking being
 * edited), "kitchen full" when the slot's pacing cap is reached. Online-only limits
 * (cutoff, booking window) never apply to staff.
 */
export function annotateStaff(
  times: StaffTimeOption[],
  q: {
    cfg: LocationConfig;
    state: EngineState;
    now: string;
    partySize: number;
    ignoreReservationId?: ID | null;
    slots?: SlotOption[];
  },
): { value: string; label: string; fits: boolean }[] {
  const byIso = new Map((q.slots ?? []).map((s) => [s.startsAt, s] as const));
  const busy = buildBusy(q.cfg, q.state, q.now, { ignoreReservationId: q.ignoreReservationId });
  const durationMin = turnMinutes(q.cfg.turnTimeRules, q.partySize);
  return times.map((t) => {
    const fits =
      findCandidates(q.cfg, q.state, {
        partySize: q.partySize,
        startsAt: t.value,
        durationMin,
        source: "staff",
        now: q.now,
        allowShort: false,
        ignoreReservationId: q.ignoreReservationId,
        busy,
      }).length > 0;
    const slot = byIso.get(t.value);
    const note = !fits ? `no table for ${q.partySize}` : slot && !slot.available && slot.reason === "pacing" ? "kitchen full" : "";
    return { value: t.value, label: note ? `${t.label} · ${note}` : t.label, fits };
  });
}

/** Largest party any single active table or active combination can seat. */
export function largestSeating(cfg: Pick<LocationConfig, "tables" | "combinations">): number {
  let max = 0;
  for (const t of cfg.tables) if (t.active) max = Math.max(max, t.maxSeats);
  for (const c of cfg.combinations) if (c.active) max = Math.max(max, c.maxSeats);
  return max;
}

interface EditProblem extends SlotProblem {
  /** X2: the size / time fits no table: the host may save it and pick tables at seating. */
  canSaveWithoutTable?: boolean;
}

export interface SlotProblem {
  text: string;
  /** "Book anyway" / "Save anyway" only for a true kitchen-pacing refusal. */
  canOverride: boolean;
}

/**
 * Honest copy for a SLOT_TAKEN refusal. A party no table or combination can seat is said so
 * plainly (whatever reason the server gives first), and only `pacing` may be overridden.
 * Unknown reasons get a generic line, never "just been taken".
 */
export function slotProblem(d: { reason?: string | null; alternatives?: SlotOption[] } | undefined, partySize: number, largest: number, tz: string): SlotProblem {
  const reason = d?.reason ?? null;
  if (reason === "party_too_large" || (largest > 0 && partySize > largest)) {
    return { text: `No table or combination seats a party of ${partySize}.${largest > 0 ? ` The largest is ${largest}.` : ""}`, canOverride: false };
  }
  const base =
    reason === "pacing"
      ? "That time already has as many guests starting as the kitchen pacing allows."
      : reason === "no_table"
        ? `No table or combination for ${partySize} is free for the whole turn at that time.`
        : reason === "past"
          ? "That time has passed."
          : reason === "closed"
            ? "The restaurant is closed then."
            : "That time is not available.";
  const alts = (d?.alternatives ?? []).filter((a) => a.available).slice(0, 3).map((a) => formatTime(a.startsAt, tz));
  return { text: alts.length ? `${base} Nearby: ${alts.join(", ")}.` : base, canOverride: reason === "pacing" };
}

// ------------------------------------------------------------------ new reservation

export function NewReservationSheet({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: ID) => void }) {
  return open ? <NewReservationForm onClose={onClose} onCreated={onCreated} /> : null;
}

function NewReservationForm({ onClose, onCreated }: { onClose: () => void; onCreated: (id: ID) => void }) {
  const { snap, locationId, tz, date: viewDate, nowMs, clockReady } = useHost();
  const toast = useToast();
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState<LocalDate>(viewDate < snap.today ? snap.today : viewDate);
  const [party, setParty] = useState(2);
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<{ text: string; canOverride: boolean } | null>(null);
  const [pending, setPending] = useState(false);
  const key = useRef(newIdempotencyKey());

  const avail = useAvailability(locationId, date, party);
  const times = useMemo(
    () =>
      annotateStaff(staffTimes(snap.config.servicePeriods, date, tz, date === snap.today && clockReady ? nowMs : null), {
        cfg: snap.config,
        state: snap,
        now: snap.clock.now,
        partySize: party,
        slots: avail.data?.slots,
      }),
    [snap, date, tz, nowMs, clockReady, avail.data?.slots, party],
  );
  const timeValue = times.some((t) => t.value === time) ? time : "";

  async function submit(e: FormEvent | null, overridePacing = false) {
    e?.preventDefault();
    const errs: Record<string, string> = {};
    if (!first.trim()) errs["guest.firstName"] = "Enter a first name.";
    if (!phone.trim()) errs["guest.phone"] = "Enter a phone number.";
    if (!timeValue) errs.startsAt = "Choose a time.";
    setFields(errs);
    if (Object.keys(errs).length) return;
    setPending(true);
    setProblem(null);
    try {
      const r = await actions.reservation.create({
        idempotencyKey: key.current,
        locationId,
        startsAt: timeValue,
        partySize: party,
        guest: { firstName: first.trim(), lastName: last.trim(), phone: phone.trim() },
        source: "phone",
        notes: notes.trim(),
        overridePacing: overridePacing || undefined,
      });
      toast.success(`${guestName({ firstName: first, lastName: last })} booked.`, `${formatLocalDate(r.date)} · ${formatTime(r.startsAt, tz)} · ${r.partySize} · ${r.tableIds.length ? tableLabel(snap, r.tableIds) : "table to assign"}`);
      onCreated(r.id);
      onClose();
    } catch (err) {
      key.current = newIdempotencyKey(); // a refused attempt may be retried with changes
      if (isApiError(err, "SLOT_TAKEN")) {
        const d = err.details as SlotTakenDetails | undefined;
        setProblem(slotProblem(d, party, largestSeating(snap.config), tz));
      } else if (isApiError(err) && (err.details as { reason?: string } | undefined)?.reason === "party_too_large") {
        setProblem(slotProblem({ reason: "party_too_large" }, party, largestSeating(snap.config), tz));
      } else if (isApiError(err, "VALIDATION")) {
        setFields(err.fields);
        setProblem({ text: err.message, canOverride: false });
      } else {
        setProblem({ text: isApiError(err) ? err.message : "That didn't save. Try again.", canOverride: false });
      }
    } finally {
      setPending(false);
    }
  }

  const minDate = snap.today;
  return (
    <Sheet
      open
      onClose={onClose}
      title="New reservation"
      description="Phone or in-person booking. No card is taken."
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="gray" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="host-new-res" loading={pending}>
            Book
          </Button>
        </div>
      }
    >
      <form id="host-new-res" onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
        {problem && (
          <Banner
            tone="warning"
            title="Not booked yet"
            action={
              problem.canOverride ? (
                <Button size="sm" variant="tinted" loading={pending} onClick={() => void submit(null, true)}>
                  Book anyway
                </Button>
              ) : undefined
            }
          >
            {problem.text}
          </Banner>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="First name" autoComplete="off" value={first} onChange={(e) => setFirst(e.target.value)} error={fields["guest.firstName"]} data-autofocus />
          <TextField label="Last name" optional autoComplete="off" value={last} onChange={(e) => setLast(e.target.value)} error={fields["guest.lastName"]} />
        </div>
        <TextField label="Phone" type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} error={fields["guest.phone"]} placeholder="(555) 010-0142" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            label="Date"
            type="date"
            min={minDate}
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            error={fields.date}
          />
          <div>
            <p className="mb-1.5 text-footnote font-semibold text-text-secondary" id="host-new-party">
              Party size
            </p>
            <Stepper label="Party size" value={party} min={1} max={20} onChange={setParty} />
          </div>
        </div>
        <Select
          label="Time"
          value={timeValue}
          onChange={(e) => setTime(e.target.value)}
          placeholder={times.length ? "Choose a time" : "No times on this day"}
          options={times}
          error={fields.startsAt}
          hint={`${formatLocalDate(date)}. Any time from opening to last seating; online-only limits do not apply.`}
        />
        <TextArea label="Notes" optional rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Allergies, occasion, seating wishes" error={fields.notes} />
      </form>
    </Sheet>
  );
}

// ------------------------------------------------------------------ edit

export function EditReservationSheet({ reservation, onClose }: { reservation: Reservation | null; onClose: () => void }) {
  return reservation ? <EditForm key={reservation.id} r={reservation} onClose={onClose} /> : null;
}

function EditForm({ r, onClose }: { r: Reservation; onClose: () => void }) {
  const { snap, locationId, tz, nowMs, clockReady } = useHost();
  const toast = useToast();
  const [party, setParty] = useState(r.partySize);
  const [time, setTime] = useState(r.startsAt);
  const [problem, setProblem] = useState<EditProblem | null>(null);
  const [pending, setPending] = useState(false);
  const avail = useAvailability(locationId, r.date, party);
  // Re-checked for the size on screen (X2): the list is honest for 6 the moment the stepper says 6.
  const times = useMemo(() => {
    const base = staffTimes(snap.config.servicePeriods, r.date, tz, r.date === snap.today && clockReady ? nowMs : null);
    if (!base.some((t) => t.value === r.startsAt)) base.unshift({ value: r.startsAt, label: formatTime(r.startsAt, tz) });
    return annotateStaff(base, {
      cfg: snap.config,
      state: snap,
      now: snap.clock.now,
      partySize: party,
      ignoreReservationId: r.id,
      slots: avail.data?.slots,
    });
  }, [snap, r.date, r.startsAt, r.id, tz, nowMs, clockReady, avail.data?.slots, party]);
  const chosen = times.find((t) => t.value === time);
  const name = guestName(guestById(snap, r.guestId));

  async function submit(e: FormEvent | null, overridePacing = false, withoutTable = false) {
    e?.preventDefault();
    const patch: { startsAt?: string; partySize?: number; overridePacing?: boolean; withoutTable?: boolean } = {};
    if (time !== r.startsAt) patch.startsAt = time;
    if (party !== r.partySize) patch.partySize = party;
    if (!patch.startsAt && !patch.partySize) {
      onClose();
      return;
    }
    if (overridePacing) patch.overridePacing = true;
    if (withoutTable) patch.withoutTable = true;
    setPending(true);
    setProblem(null);
    try {
      const updated = await actions.reservation.update(r.id, patch);
      toast.success(
        `${name} updated.`,
        `${formatTime(updated.startsAt, tz)} · party of ${updated.partySize} · ${updated.tableIds.length ? tableLabel(snap, updated.tableIds) : "pick a table when they arrive"}`,
      );
      onClose();
    } catch (err) {
      const reason = isApiError(err) ? (err.details as { reason?: string } | undefined)?.reason : undefined;
      if (isApiError(err) && (err.code === "SLOT_TAKEN" || reason === "party_too_large")) {
        const d = err.details as SlotTakenDetails | undefined;
        const p = slotProblem(reason === "party_too_large" ? { reason } : d, party, largestSeating(snap.config), tz);
        const tableProblem = reason === "no_table" || reason === "party_too_large";
        setProblem({ ...p, canSaveWithoutTable: tableProblem });
      } else if (isApiError(err)) setProblem({ text: err.message, canOverride: false });
      else setProblem({ text: "That didn't save. Try again.", canOverride: false });
    } finally {
      setPending(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Edit ${name}`}
      description={`${formatLocalDate(r.date)} · code ${r.code}`}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="gray" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="host-edit-res" loading={pending}>
            Save
          </Button>
        </div>
      }
    >
      <form id="host-edit-res" onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
        {problem && (
          <Banner
            tone="warning"
            title={problem.canSaveWithoutTable ? `No table for ${party} at ${formatTime(time, tz)}` : "Not saved yet"}
            action={
              problem.canSaveWithoutTable ? (
                <Button size="sm" variant="tinted" loading={pending} onClick={() => void submit(null, false, true)}>
                  Save anyway and pick a table
                </Button>
              ) : problem.canOverride ? (
                <Button size="sm" variant="tinted" loading={pending} onClick={() => void submit(null, true)}>
                  Save anyway
                </Button>
              ) : undefined
            }
          >
            {problem.text}
            {problem.canSaveWithoutTable && " If you save anyway, the booking has no table until you seat them: pick or push tables together then."}
          </Banner>
        )}
        <div>
          <p className="mb-1.5 text-footnote font-semibold text-text-secondary">Party size</p>
          <Stepper
            label="Party size"
            value={party}
            min={1}
            max={20}
            onChange={(n) => {
              setParty(n);
              setProblem(null);
            }}
          />
        </div>
        <Select
          label="Time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          options={times}
          hint={chosen && !chosen.fits ? `No table or combination is free for ${party} for the whole turn at this time.` : undefined}
        />
      </form>
    </Sheet>
  );
}

