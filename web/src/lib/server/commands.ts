/**
 * ALL mutations of the mock store.
 *
 * Every function here is SYNCHRONOUS (no await anywhere): Node runs one of
 * them at a time, so each call is its own critical section. That is what makes
 * "two requests for the last table" give it to exactly one. Rules:
 *   1. validate and decide first, mutate last (a thrown error leaves no trace);
 *   2. every mutation writes an AuditEntry and bumps store.version;
 *   3. notifications are MOCK rows in store.outbox.
 */
import { checkSlot, getAvailability, nearestOpenSlots } from "@/lib/domain/availability";
import { buildBusy, firstConflict } from "@/lib/domain/busy";
import {
  cancellationOutcome,
  initialPayment,
  isInsideCancelWindow,
  matchPaymentRule,
  policyText,
  restorePayment,
  emptyPayment,
} from "@/lib/domain/payment";
import { isFromEarlierBusinessDay } from "@/lib/domain/businessDay";
import {
  checkTables,
  findCandidates,
  fittingUnits,
  largestUnitSeats,
  seatsOfTables,
  tableLabelOf,
  turnMinutes,
} from "@/lib/domain/scoring";
import { canReservationAction, canWaitlistAction, nextReservationStatus } from "@/lib/domain/status";
import {
  MINUTE_MS,
  addMinutes,
  formatDateTime,
  formatTime,
  isIsoDateTime,
  isValidTimeZone,
  localDateOf,
  ms,
} from "@/lib/domain/time";
import type {
  Alert,
  AlertActionBody,
  CancellationOutcome,
  ConfigUpdateBody,
  DemoClock,
  DemoClockBody,
  FieldErrors,
  Guest,
  GuestInput,
  GuestPatch,
  HoldCreateBody,
  ID,
  ISODateTime,
  Location,
  LocationConfig,
  LocationCreateBody,
  LocationPatch,
  OpsApplyResult,
  PublicCreateReservationBody,
  PublicModifyReservationBody,
  Reservation,
  ReservationActionBody,
  ReservationPatch,
  ReservationSource,
  RuleEffect,
  SlotTakenDetails,
  StaffCreateReservationBody,
  StaffRole,
  TableHold,
  TableUnavailableDetails,
  Visit,
  VisitActionBody,
  WaitlistActionBody,
  WaitlistAddBody,
  WaitlistEntry,
  WalkInBody,
} from "@/lib/domain/types";
import {
  MAX_NOTE_LENGTH,
  hasErrors,
  normalizePhone,
  validateConfig,
  validateEmail,
  validateGuestInput,
  validateName,
  validateOccasion,
  validatePartySize,
  validatePhone,
  validateText,
} from "@/lib/domain/validation";
import { quoteWait } from "@/lib/domain/waitlist";
import { DomainError, invalid, notFound, validationError } from "./errors";
import { reservationMessages, waitlistMessage, type DraftMessage } from "./messages";
import { demoClock } from "./queries";
import { buildDefaultConfig, defaultDemoNow, installConfig, makeCode } from "./seed";
import { bump, engineState, findLocation, getConfig, nextId, nowIso, nowMs, resetStore, type Store } from "./store";

// ------------------------------------------------------------------ plumbing

type Actor = "guest" | "staff" | "system";

function audit(
  s: Store,
  e: { locationId: ID | null; actor: Actor; role?: StaffRole | null; action: string; entityType: string; entityId: ID | null; summary: string },
): void {
  s.audit.push({
    id: nextId(s, "aud"),
    locationId: e.locationId,
    at: nowIso(s),
    actor: e.actor,
    role: e.actor === "staff" ? (e.role ?? "host") : null,
    action: e.action,
    entityType: e.entityType,
    entityId: e.entityId,
    summary: e.summary,
  });
  // Keep the mock store bounded.
  if (s.audit.length > 5000) s.audit.splice(0, s.audit.length - 5000);
}

function queue(s: Store, drafts: DraftMessage[]): void {
  const createdAt = nowIso(s);
  for (const d of drafts) s.outbox.push({ ...d, id: nextId(s, "msg"), createdAt });
  if (s.outbox.length > 5000) s.outbox.splice(0, s.outbox.length - 5000);
}

/**
 * The placeholder staff role of a request. Absent -> null (audited as "host").
 * Anything else that is not a known role is a 400, checked BEFORE any write.
 */
export function asRole(role: unknown): StaffRole | null {
  if (role === undefined || role === null) return null;
  if (role === "owner" || role === "manager" || role === "host") return role;
  throw invalid("role", 'Role must be "owner", "manager" or "host".');
}

function guestOf(s: Store, guestId: ID | null): Guest | null {
  return guestId ? (s.guests.find((g) => g.id === guestId) ?? null) : null;
}
function fullName(g: Pick<Guest, "firstName" | "lastName"> | null): string {
  return g ? `${g.firstName} ${g.lastName}`.trim() : "Guest";
}

function findReservation(s: Store, id: ID): Reservation {
  const r = s.reservations.find((x) => x.id === id);
  if (!r) throw notFound("Reservation");
  return r;
}
function findVisit(s: Store, id: ID): Visit {
  const v = s.visits.find((x) => x.id === id);
  if (!v) throw notFound("Visit");
  return v;
}

function releaseLocks(s: Store, reservationId: ID): void {
  s.reservationTables = s.reservationTables.filter((l) => l.reservationId !== reservationId);
}
function writeLocks(s: Store, r: Reservation, tableIds: readonly ID[], combinationId: ID | null, startsAt: ISODateTime, endsAt: ISODateTime): void {
  releaseLocks(s, r.id);
  for (const tableId of tableIds) {
    s.reservationTables.push({
      id: nextId(s, "lock"),
      locationId: r.locationId,
      reservationId: r.id,
      tableId,
      combinationId,
      startsAt,
      endsAt,
    });
  }
  r.tableIds = [...tableIds];
  r.combinationId = combinationId;
}

/** Resolve active alerts that point at an entity which has just been dealt with. */
function resolveAlerts(s: Store, match: (a: Alert) => boolean): void {
  const now = nowIso(s);
  for (const a of s.alerts) {
    if (a.status === "active" && match(a)) {
      a.status = "resolved";
      a.resolvedAt = now;
    }
  }
}

/** How each status reads in a sentence ("This reservation was cancelled"). */
const STATUS_PHRASE: Record<string, { text: string; final: boolean }> = {
  booked: { text: "is not here yet", final: false },
  confirmed: { text: "is not here yet", final: false },
  arrived: { text: "has already arrived", final: false },
  seated: { text: "is already seated", final: false },
  finished: { text: "has already finished", final: true },
  cancelled: { text: "was cancelled", final: true },
  no_show: { text: "was marked as a no-show", final: true },
  waiting: { text: "is still waiting", final: false },
  notified: { text: "has already been told their table is ready", final: false },
  left: { text: "has left the waitlist", final: true },
};
/** How each action reads after "so it cannot be ...". */
const ACTION_PHRASE: Record<string, string> = {
  confirm: "confirmed",
  arrive: "marked as arrived",
  seat: "seated",
  move: "moved",
  finish: "finished",
  reopen: "put back",
  unseat: "undone",
  no_show: "marked as a no-show",
  cancel: "cancelled",
  undo: "undone",
  update: "changed",
  charge_fee: "charged a fee",
  waive_fee: "given a fee waiver",
  kitchen_told: "noted as told to the kitchen",
  extend: "extended",
  notify: "told their table is ready",
  leave: "removed from the list",
  requeue: "put back on the list",
};

/** 409 INVALID_TRANSITION in plain language (no raw status or action names). */
function transitionError(what: string, status: string, action: string): DomainError {
  const s = STATUS_PHRASE[status] ?? { text: `is ${status.replace(/_/g, " ")}`, final: false };
  const a = ACTION_PHRASE[action] ?? "changed";
  const message = s.final
    ? `This ${what} ${s.text}, so it can no longer be ${a}.`
    : `This ${what} ${s.text}, so it cannot be ${a} right now.`;
  return new DomainError("INVALID_TRANSITION", message, { status, action });
}

/** 409 TABLE_UNAVAILABLE, reason party_too_large: the chosen tables seat fewer than the party. */
function tablesTooSmall(cfg: LocationConfig, tableIds: readonly ID[], partySize: number): DomainError | null {
  const seats = seatsOfTables(cfg, tableIds);
  if (partySize <= seats) return null;
  const label = tableLabelOf(cfg, tableIds);
  const details: TableUnavailableDetails = {
    tableIds: [...tableIds],
    reason: "party_too_large",
    freeUntil: null,
    minutesAvailable: null,
    canAllowShort: false,
    maxSeats: seats,
    partySize,
  };
  return new DomainError("TABLE_UNAVAILABLE", `${label} seats ${seats}. This party is ${partySize}.`, details);
}

/** 409 TABLE_UNAVAILABLE, reason party_too_large: no single table or combination seats the party at all. */
function noUnitFits(cfg: LocationConfig, partySize: number): DomainError | null {
  if (fittingUnits(cfg, partySize, "staff").length > 0) return null;
  const largest = largestUnitSeats(cfg);
  const details: TableUnavailableDetails = {
    tableIds: [],
    reason: "party_too_large",
    freeUntil: null,
    minutesAvailable: null,
    canAllowShort: false,
    maxSeats: largest,
    partySize,
  };
  const message =
    partySize > largest
      ? `No table or combination seats a party of ${partySize}. The largest is ${largest}.`
      : `No table or combination is set up for a party of ${partySize}.`;
  return new DomainError("TABLE_UNAVAILABLE", message, details);
}

/** Stable fingerprint of what a booking request asks for (idempotency-key reuse check). */
function bookingFingerprint(body: {
  locationId?: unknown;
  startsAt?: unknown;
  partySize?: unknown;
  guestId?: unknown;
  guest?: { phone?: unknown; email?: unknown } | null;
}): string {
  const startsAt = isIsoDateTime(body.startsAt) ? new Date(ms(body.startsAt)).toISOString() : String(body.startsAt ?? "");
  const phone = typeof body.guest?.phone === "string" ? (normalizePhone(body.guest.phone) ?? body.guest.phone.trim()) : "";
  const email = typeof body.guest?.email === "string" ? body.guest.email.trim().toLowerCase() : "";
  return JSON.stringify([body.locationId ?? null, startsAt, body.partySize ?? null, body.guestId ?? null, phone, email]);
}

/** Replay (same payload) or refuse (different payload) an idempotency key that was used before. */
function replayOrConflict(s: Store, mapKey: string, fingerprint: string): CreateReservationResult | null {
  const hit = s.idempotency.get(mapKey);
  if (!hit) return null;
  if (hit.fingerprint !== fingerprint) {
    throw new DomainError(
      "IDEMPOTENCY_CONFLICT",
      "This request key was already used for a different booking. Please start the booking again.",
      { reservationId: null },
    );
  }
  return { reservation: findReservation(s, hit.id), replayed: true };
}

function uniqueIds(ids: unknown): ID[] | null {
  if (!Array.isArray(ids) || ids.some((x) => typeof x !== "string")) return null;
  return [...new Set(ids as string[])];
}

// ------------------------------------------------------------------- guests

/** Find a guest by normalised phone, or create one. Guests are shared across locations. */
export function findOrCreateGuest(s: Store, input: GuestInput, opts: { smsConsent?: boolean } = {}): Guest {
  const phone = normalizePhone(input.phone) ?? "";
  const email = typeof input.email === "string" && input.email.trim() !== "" ? input.email.trim().toLowerCase() : null;
  const now = nowIso(s);
  let guest = phone ? s.guests.find((g) => g.phone === phone) : undefined;
  if (guest) {
    if (!guest.email && email) guest.email = email;
    if (opts.smsConsent && !guest.smsConsent) {
      guest.smsConsent = true;
      guest.smsConsentAt = now;
    }
    return guest;
  }
  guest = {
    id: nextId(s, "gst"),
    firstName: input.firstName.trim(),
    lastName: (input.lastName ?? "").trim(),
    phone,
    email,
    tags: [],
    notes: "",
    smsConsent: !!opts.smsConsent,
    smsConsentAt: opts.smsConsent ? now : null,
    noShowCount: 0,
    visitCount: 0,
    createdAt: now,
  };
  s.guests.push(guest);
  return guest;
}

export function updateGuest(s: Store, guestId: ID, patch: GuestPatch, roleInput?: StaffRole | null): Guest {
  const role = asRole(roleInput);
  const guest = s.guests.find((g) => g.id === guestId);
  if (!guest) throw notFound("Guest");
  if (!patch || typeof patch !== "object") throw invalid("patch", "Nothing to update.");
  const errors: FieldErrors = {};
  const set = (key: string, message: string | null) => {
    if (message) errors[key] = message;
  };
  if (patch.firstName !== undefined) set("firstName", validateName(patch.firstName, "first name"));
  if (patch.lastName !== undefined) set("lastName", validateName(patch.lastName, "last name", false));
  let phone: string | undefined;
  if (patch.phone !== undefined) {
    if (patch.phone === "") phone = "";
    else {
      set("phone", validatePhone(patch.phone));
      phone = normalizePhone(patch.phone) ?? undefined;
      if (phone && s.guests.some((g) => g.id !== guestId && g.phone === phone)) {
        set("phone", "Another guest already has this phone number.");
      }
    }
  }
  if (patch.email !== undefined) set("email", validateEmail(patch.email));
  if (patch.notes !== undefined) set("notes", validateText(patch.notes, "Notes", 2000));
  let tags: string[] | undefined;
  if (patch.tags !== undefined) {
    if (!Array.isArray(patch.tags) || patch.tags.some((t) => typeof t !== "string")) set("tags", "Tags must be a list of words.");
    else {
      tags = [...new Set(patch.tags.map((t) => t.trim()).filter(Boolean))];
      if (tags.length > 20 || tags.some((t) => t.length > 40)) set("tags", "Use up to 20 tags of 40 characters or fewer.");
    }
  }
  if (patch.smsConsent !== undefined && typeof patch.smsConsent !== "boolean") set("smsConsent", "SMS consent must be on or off.");
  if (hasErrors(errors)) throw validationError(errors);

  if (patch.firstName !== undefined) guest.firstName = patch.firstName.trim();
  if (patch.lastName !== undefined) guest.lastName = patch.lastName.trim();
  if (phone !== undefined) guest.phone = phone;
  if (patch.email !== undefined) guest.email = patch.email && patch.email.trim() ? patch.email.trim().toLowerCase() : null;
  if (patch.notes !== undefined) guest.notes = patch.notes;
  if (tags) guest.tags = tags;
  if (patch.smsConsent !== undefined && patch.smsConsent !== guest.smsConsent) {
    guest.smsConsent = patch.smsConsent;
    guest.smsConsentAt = patch.smsConsent ? nowIso(s) : null;
  }
  audit(s, { locationId: null, actor: "staff", role, action: "guest.update", entityType: "guest", entityId: guest.id, summary: `Updated guest ${fullName(guest)}` });
  bump(s);
  return guest;
}

// ------------------------------------------------------------- reservations

function slotTaken(
  s: Store,
  cfg: LocationConfig,
  q: { startsAt: ISODateTime; partySize: number; source: ReservationSource; ignoreReservationId?: ID | null; reason: SlotTakenDetails["reason"] },
  message?: string,
): DomainError {
  const tz = cfg.location.timeZone;
  const availability = getAvailability(cfg, engineState(s, cfg.location.id), {
    date: localDateOf(q.startsAt, tz),
    partySize: q.partySize,
    source: q.source,
    now: nowIso(s),
    ignoreReservationId: q.ignoreReservationId,
  });
  const details: SlotTakenDetails = {
    reason: q.reason,
    alternatives: nearestOpenSlots(availability, q.startsAt, 5),
    otherDates: availability.alternatives,
  };
  const staff = q.source !== "online";
  const messages: Record<string, string> = {
    pacing: "That time has just filled up. Please choose another time.",
    no_table: staff
      ? `No table or combination that seats ${q.partySize} is free at ${formatTime(q.startsAt, tz)}. Please choose another time.`
      : "That time has just been taken. Please choose another time.",
    cutoff: "That time is too soon to book online. Please choose a later time or call us.",
  };
  return new DomainError("SLOT_TAKEN", message ?? messages[q.reason ?? ""] ?? "That time is no longer available. Please choose another time.", details);
}

interface Placement {
  durationMin: number;
  tableIds: ID[];
  combinationId: ID | null;
}

/**
 * Re-check the slot and pick tables, inside the caller's critical section.
 * Throws VALIDATION (not a bookable time), SLOT_TAKEN (with alternatives) or
 * TABLE_UNAVAILABLE (explicit tables that are not free).
 */
function place(
  s: Store,
  cfg: LocationConfig,
  q: {
    startsAt: ISODateTime;
    partySize: number;
    source: ReservationSource;
    ignoreReservationId?: ID | null;
    overridePacing?: boolean;
    tableIds?: ID[] | null;
    preferTableIds?: readonly ID[];
  },
): Placement {
  const now = nowIso(s);
  const state = engineState(s, cfg.location.id);
  // Capacity first: neither pacing overrides nor "pick another time" can help a party nobody can seat.
  const tooLarge = q.tableIds ? tablesTooSmall(cfg, q.tableIds, q.partySize) : noUnitFits(cfg, q.partySize);
  if (tooLarge) throw tooLarge;
  const online = q.source === "online";
  const cutoffMin = cfg.bookingRules.sameDayCutoffMin;
  const cutoffMessage = `Online booking closes ${cutoffMin} minutes before each time. Please call us.`;
  const insideCutoff = online && ms(q.startsAt) >= ms(now) && ms(q.startsAt) < ms(now) + cutoffMin * MINUTE_MS;
  const check = checkSlot(cfg, state, {
    startsAt: q.startsAt,
    partySize: q.partySize,
    source: q.source,
    now,
    ignoreReservationId: q.ignoreReservationId,
    overridePacing: q.overridePacing,
  });
  if (!check.ok && q.tableIds && check.reason === "no_table") {
    // A host may force tables outside the automatic candidates (checked below).
  } else if (!check.ok) {
    switch (check.reason) {
      case "closed":
        throw invalid("startsAt", `${cfg.location.name} is closed on that day.`);
      case "not_a_slot":
        if (insideCutoff) throw invalid("startsAt", cutoffMessage);
        throw invalid("startsAt", "That is not a bookable time. Please choose one of the offered times.");
      case "past":
        throw invalid("startsAt", "That time has already passed.");
      case "outside_window":
        throw invalid("startsAt", `Bookings open ${cfg.bookingRules.bookingWindowDays} days ahead.`);
      case "cutoff":
        throw slotTaken(s, cfg, { ...q, reason: check.reason }, cutoffMessage);
      default:
        throw slotTaken(s, cfg, { ...q, reason: check.reason });
    }
  }
  if (q.tableIds) {
    const t = checkTables(cfg, state, {
      tableIds: q.tableIds,
      startsAt: q.startsAt,
      durationMin: check.durationMin,
      now,
      ignoreReservationId: q.ignoreReservationId,
    });
    if (!t.ok) throw tableUnavailable(cfg, q.tableIds, t, false);
    return { durationMin: check.durationMin, tableIds: [...q.tableIds], combinationId: t.combinationId };
  }
  const prefer = q.preferTableIds;
  const keep = prefer?.length
    ? check.candidates.find((c) => c.tableIds.length === prefer.length && c.tableIds.every((id) => prefer.includes(id)))
    : undefined;
  const best = keep ?? check.candidates[0];
  return { durationMin: check.durationMin, tableIds: best.tableIds, combinationId: best.combinationId };
}

function tableUnavailable(
  cfg: LocationConfig,
  tableIds: readonly ID[],
  t: { reason: "ok" | "inactive" | "occupied" | "short"; freeUntil: ISODateTime | null; minutesAvailable: number | null },
  canAllowShort: boolean,
): DomainError {
  const label = tableLabelOf(cfg, tableIds);
  const reason = t.reason === "ok" ? "occupied" : t.reason;
  const message =
    reason === "inactive"
      ? "Choose a table that is in service."
      : reason === "short"
        ? `${label} is free now but needed at ${formatTime(t.freeUntil as string, cfg.location.timeZone)} (${t.minutesAvailable} min).`
        : `${label} is not free at that time.`;
  const details: TableUnavailableDetails = {
    tableIds: [...tableIds],
    reason,
    freeUntil: t.freeUntil,
    minutesAvailable: t.minutesAvailable,
    canAllowShort: canAllowShort && reason === "short",
  };
  return new DomainError("TABLE_UNAVAILABLE", message, details);
}

function uniqueCode(s: Store): string {
  for (let i = 0; i < 50; i++) {
    const code = makeCode(Math.random);
    if (!s.reservations.some((r) => r.code === code)) return code;
  }
  return `SHJ-${nextId(s, "c").slice(2)}`;
}

function validateCommonBookingFields(
  body: { partySize?: unknown; startsAt?: unknown; occasion?: unknown; dietary?: unknown; notes?: unknown; staffNotes?: unknown },
  errors: FieldErrors,
  party: { min: number; max: number; maxMessage?: string },
): void {
  const partyError = validatePartySize(body.partySize, party.min, party.max);
  if (partyError) {
    errors.partySize =
      typeof body.partySize === "number" && body.partySize > party.max && party.maxMessage ? party.maxMessage : partyError;
  }
  if (!isIsoDateTime(body.startsAt)) errors.startsAt = "Choose a time.";
  const occ = validateOccasion(body.occasion);
  if (occ) errors.occasion = occ;
  for (const key of ["dietary", "notes", "staffNotes"] as const) {
    const m = validateText(body[key], key === "dietary" ? "Dietary needs" : "Notes", MAX_NOTE_LENGTH);
    if (m) errors[key] = m;
  }
}

export interface CreateReservationResult {
  reservation: Reservation;
  /** True when the idempotency key matched an earlier request (nothing was written). */
  replayed: boolean;
}

/**
 * Guest (online) booking. ATOMIC: availability is re-checked and the lock is
 * written inside this one synchronous call.
 */
export function createPublicReservation(
  s: Store,
  body: PublicCreateReservationBody,
  meta: { ip?: string | null } = {},
): CreateReservationResult {
  if (!body || typeof body !== "object") throw invalid("body", "Missing booking details.");
  const key = body.idempotencyKey;
  if (typeof key !== "string" || key.length < 8 || key.length > 200) {
    throw invalid("idempotencyKey", "idempotencyKey must be a string of 8 to 200 characters.");
  }
  const fingerprint = bookingFingerprint(body);
  const replay = replayOrConflict(s, `public:${key}`, fingerprint);
  if (replay) return replay;

  if (typeof body.locationId !== "string") throw invalid("locationId", "Choose a location.");
  const location = findLocation(s, body.locationId);
  if (!location.active) throw notFound("Location");
  const cfg = getConfig(s, location.id);
  const rules = cfg.bookingRules;

  const errors: FieldErrors = { ...validateGuestInput(body.guest) };
  validateCommonBookingFields(body, errors, {
    min: rules.minPartySize,
    max: rules.maxOnlinePartySize,
    maxMessage: `For parties larger than ${rules.maxOnlinePartySize}, please call us at ${location.phone}.`,
  });
  if (typeof body.smsConsent !== "boolean") errors.smsConsent = "Tell us whether we may text you.";
  if (hasErrors(errors)) throw validationError(errors);

  const startsAt = new Date(ms(body.startsAt)).toISOString();
  const date = localDateOf(startsAt, location.timeZone);
  const rule = matchPaymentRule(cfg.paymentRules, body.partySize, date);
  const needsPayment = !!rule && rule.kind !== "none";
  if (needsPayment) {
    if (body.policyAgreed !== true) errors.policyAgreed = "Please agree to the cancellation and no-show policy.";
    if (body.mockPayment?.useTestCard !== true) errors.mockPayment = "Use the test card to hold your table (mock).";
    if (hasErrors(errors)) throw validationError(errors);
  }

  // ---- critical section: re-check + write (no await anywhere) ----
  const placement = place(s, cfg, { startsAt, partySize: body.partySize, source: "online" });
  const now = nowIso(s);
  const guest = findOrCreateGuest(s, body.guest, { smsConsent: body.smsConsent });
  const id = nextId(s, "res");
  const reservation: Reservation = {
    id,
    locationId: location.id,
    guestId: guest.id,
    code: uniqueCode(s),
    manageToken: s.randomToken(),
    date,
    startsAt,
    endsAt: addMinutes(startsAt, placement.durationMin),
    durationMin: placement.durationMin,
    partySize: body.partySize,
    tableIds: [],
    combinationId: null,
    status: "booked",
    previousStatus: null,
    source: "online",
    occasion: body.occasion ?? "none",
    dietary: (body.dietary ?? "").trim(),
    notes: (body.notes ?? "").trim(),
    staffNotes: "",
    smsConsent: body.smsConsent,
    policyConsent: needsPayment
      ? { policyVersion: rule.policyVersion, text: policyText(rule, location) as string, agreedAt: now, ip: meta.ip ?? null }
      : null,
    payment: needsPayment ? initialPayment(rule, body.partySize, `MOCK-SQ-${id.toUpperCase()}`) : emptyPayment(),
    idempotencyKey: key,
    createdAt: now,
    updatedAt: now,
    arrivedAt: null,
    seatedAt: null,
    finishedAt: null,
    cancelledAt: null,
    cancelledBy: null,
  };
  s.reservations.push(reservation);
  writeLocks(s, reservation, placement.tableIds, placement.combinationId, reservation.startsAt, reservation.endsAt);
  s.idempotency.set(`public:${key}`, { id, fingerprint });
  queue(s, reservationMessages("booking_confirmation", location, reservation, guest));
  audit(s, {
    locationId: location.id,
    actor: "guest",
    action: "reservation.create",
    entityType: "reservation",
    entityId: id,
    summary: `Online booking ${reservation.code}: ${fullName(guest)}, party of ${reservation.partySize}, ${formatDateTime(startsAt, location.timeZone)}, ${tableLabelOf(cfg, placement.tableIds)}`,
  });
  bump(s);
  return { reservation, replayed: false };
}

/** Staff / phone booking: bypasses cutoff, online max and online-bookable flags. Never double-books. */
export function createStaffReservation(s: Store, body: StaffCreateReservationBody): CreateReservationResult {
  if (!body || typeof body !== "object") throw invalid("body", "Missing booking details.");
  const key = body.idempotencyKey;
  if (key !== undefined && (typeof key !== "string" || key.length < 8 || key.length > 200)) {
    throw invalid("idempotencyKey", "idempotencyKey must be a string of 8 to 200 characters.");
  }
  const fingerprint = bookingFingerprint(body);
  if (key) {
    const replay = replayOrConflict(s, `staff:${key}`, fingerprint);
    if (replay) return replay;
  }
  const role = asRole(body.role);
  if (typeof body.locationId !== "string") throw invalid("locationId", "Choose a location.");
  const location = findLocation(s, body.locationId);
  const cfg = getConfig(s, location.id);

  const errors: FieldErrors = {};
  validateCommonBookingFields(body, errors, { min: 1, max: 40 });
  const existing = body.guestId ? guestOf(s, body.guestId) : null;
  if (body.guestId && !existing) errors.guestId = "That guest was not found.";
  if (!body.guestId) Object.assign(errors, validateGuestInput(body.guest, { requireLastName: false }));
  let tableIds: ID[] | null = null;
  if (body.tableIds !== undefined && body.tableIds !== null) {
    tableIds = uniqueIds(body.tableIds);
    if (!tableIds || tableIds.length === 0) errors.tableIds = "Choose at least one table.";
  }
  if (hasErrors(errors)) throw validationError(errors);

  const startsAt = new Date(ms(body.startsAt)).toISOString();
  const source: ReservationSource = body.source === "phone" ? "phone" : "staff";
  const placement = place(s, cfg, {
    startsAt,
    partySize: body.partySize,
    source,
    overridePacing: body.overridePacing === true,
    tableIds,
  });
  const now = nowIso(s);
  const smsConsent = body.smsConsent === true;
  const guest = existing ?? findOrCreateGuest(s, body.guest as GuestInput, { smsConsent });
  const id = nextId(s, "res");
  const reservation: Reservation = {
    id,
    locationId: location.id,
    guestId: guest.id,
    code: uniqueCode(s),
    manageToken: s.randomToken(),
    date: localDateOf(startsAt, location.timeZone),
    startsAt,
    endsAt: addMinutes(startsAt, placement.durationMin),
    durationMin: placement.durationMin,
    partySize: body.partySize,
    tableIds: [],
    combinationId: null,
    status: "booked",
    previousStatus: null,
    source,
    occasion: body.occasion ?? "none",
    dietary: (body.dietary ?? "").trim(),
    notes: (body.notes ?? "").trim(),
    staffNotes: (body.staffNotes ?? "").trim(),
    smsConsent: body.smsConsent === undefined ? guest.smsConsent : smsConsent,
    policyConsent: null,
    payment: emptyPayment(),
    idempotencyKey: key ?? null,
    createdAt: now,
    updatedAt: now,
    arrivedAt: null,
    seatedAt: null,
    finishedAt: null,
    cancelledAt: null,
    cancelledBy: null,
  };
  s.reservations.push(reservation);
  writeLocks(s, reservation, placement.tableIds, placement.combinationId, reservation.startsAt, reservation.endsAt);
  if (key) s.idempotency.set(`staff:${key}`, { id, fingerprint });
  queue(s, reservationMessages("booking_confirmation", location, reservation, guest));
  audit(s, {
    locationId: location.id,
    actor: "staff",
    role,
    action: "reservation.create",
    entityType: "reservation",
    entityId: id,
    summary: `${source === "phone" ? "Phone" : "Staff"} booking ${reservation.code}: ${fullName(guest)}, party of ${reservation.partySize}, ${formatDateTime(startsAt, location.timeZone)}, ${tableLabelOf(cfg, placement.tableIds)}`,
  });
  bump(s);
  return { reservation, replayed: false };
}

/**
 * Change time / party size / text of a reservation. ATOMIC re-assignment that
 * ignores the reservation's own locks; on failure nothing changes.
 */
export function modifyReservation(
  s: Store,
  reservationId: ID,
  patch: ReservationPatch,
  ctx: { actor: "guest" | "staff"; role?: StaffRole | null },
): Reservation {
  const r = findReservation(s, reservationId);
  if (!patch || typeof patch !== "object") throw invalid("patch", "Nothing to change.");
  const cfg = getConfig(s, r.locationId);
  const location = cfg.location;
  const guestActor = ctx.actor === "guest";
  if (guestActor ? !(r.status === "booked" || r.status === "confirmed") : !canReservationAction(r.status, "update")) {
    throw transitionError("reservation", r.status, "update");
  }
  if (guestActor && nowMs(s) >= ms(r.startsAt)) throw alreadyStarted();
  const errors: FieldErrors = {};
  const nextParty = patch.partySize ?? r.partySize;
  if (patch.partySize !== undefined) {
    const max = guestActor ? cfg.bookingRules.maxOnlinePartySize : 40;
    const m = validatePartySize(patch.partySize, guestActor ? cfg.bookingRules.minPartySize : 1, max);
    if (m) {
      errors.partySize =
        guestActor && typeof patch.partySize === "number" && patch.partySize > max
          ? `For parties larger than ${max}, please call us at ${location.phone}.`
          : m;
    }
  }
  if (patch.startsAt !== undefined && !isIsoDateTime(patch.startsAt)) errors.startsAt = "Choose a time.";
  const occ = validateOccasion(patch.occasion);
  if (occ) errors.occasion = occ;
  for (const key of ["dietary", "notes", "staffNotes"] as const) {
    const m = validateText(patch[key], key === "dietary" ? "Dietary needs" : "Notes", MAX_NOTE_LENGTH);
    if (m) errors[key] = m;
  }
  if (hasErrors(errors)) throw validationError(errors);

  const nextStart = patch.startsAt !== undefined ? new Date(ms(patch.startsAt)).toISOString() : r.startsAt;
  const timeChanged = nextStart !== r.startsAt;
  const partyChanged = nextParty !== r.partySize;
  // G1: inside the cancellation window a guest may still fix requests and drop
  // guests online; moving the time or adding guests is a phone call.
  if (guestActor && isInsideCancelWindow(r.payment, r.startsAt, nowIso(s))) {
    const hrs = `${r.payment.cancelWindowHours} ${r.payment.cancelWindowHours === 1 ? "hour" : "hours"}`;
    if (timeChanged) throw invalid("startsAt", `Within ${hrs}, time changes are handled by phone. Please call us at ${location.phone}.`);
    if (nextParty > r.partySize) throw invalid("partySize", `Within ${hrs}, adding guests is handled by phone. Please call us at ${location.phone}.`);
  }
  if (r.status === "seated" && timeChanged) throw invalid("startsAt", "This party is already seated; the time cannot change.");

  let placement: Placement | null = null;
  /** X2: staff saved a size / time that no table fits; the booking waits for the host to pick tables. */
  let unplaced = false;
  if ((timeChanged || partyChanged) && r.status !== "seated") {
    try {
      placement = place(s, cfg, {
        startsAt: nextStart,
        partySize: nextParty,
        source: guestActor ? "online" : r.source === "online" ? "staff" : r.source,
        ignoreReservationId: r.id,
        overridePacing: !guestActor && patch.overridePacing === true,
        preferTableIds: r.tableIds,
      });
    } catch (e) {
      const reason = e instanceof DomainError ? (e.details as { reason?: string } | undefined)?.reason : undefined;
      const tableProblem = e instanceof DomainError && (reason === "no_table" || reason === "party_too_large");
      if (guestActor || patch.withoutTable !== true || !tableProblem) throw e;
      unplaced = true;
    }
  }

  // ---- mutate ----
  const now = nowIso(s);
  if (unplaced) {
    const durationMin = turnMinutes(cfg.turnTimeRules, nextParty);
    r.startsAt = nextStart;
    r.durationMin = durationMin;
    r.endsAt = addMinutes(nextStart, durationMin);
    r.date = localDateOf(nextStart, location.timeZone);
    releaseLocks(s, r.id);
    r.tableIds = [];
    r.combinationId = null;
  }
  if (placement) {
    r.startsAt = nextStart;
    r.durationMin = placement.durationMin;
    r.endsAt = addMinutes(nextStart, placement.durationMin);
    r.date = localDateOf(nextStart, location.timeZone);
    writeLocks(s, r, placement.tableIds, placement.combinationId, r.startsAt, r.endsAt);
  }
  if (partyChanged) {
    r.partySize = nextParty;
    if (r.payment.kind !== "none" && (r.payment.status === "card_saved" || r.payment.status === "deposit_paid")) {
      r.payment = { ...r.payment, amountCents: r.payment.amountPerGuestCents * nextParty };
    }
    const visit = s.visits.find((v) => v.reservationId === r.id && v.status === "seated");
    if (visit) visit.partySize = nextParty;
  }
  if (patch.notes !== undefined) r.notes = patch.notes.trim();
  if (patch.dietary !== undefined) r.dietary = patch.dietary.trim();
  if (patch.occasion !== undefined) r.occasion = patch.occasion;
  if (!guestActor && patch.staffNotes !== undefined) r.staffNotes = patch.staffNotes.trim();
  r.updatedAt = now;
  const guest = guestOf(s, r.guestId);
  if ((placement || unplaced) && guest) queue(s, reservationMessages("booking_updated", location, r, guest));
  audit(s, {
    locationId: r.locationId,
    actor: ctx.actor,
    role: ctx.role,
    action: "reservation.update",
    entityType: "reservation",
    entityId: r.id,
    summary: unplaced
      ? `Changed ${r.code} to party of ${r.partySize}, ${formatDateTime(r.startsAt, location.timeZone)}, no table yet (saved anyway; pick tables at seating)`
      : placement
        ? `Changed ${r.code} to party of ${r.partySize}, ${formatDateTime(r.startsAt, location.timeZone)}, ${tableLabelOf(cfg, r.tableIds)}`
        : `Updated details of ${r.code}`,
  });
  bump(s);
  return r;
}

export function modifyPublicReservation(s: Store, r: Reservation, body: PublicModifyReservationBody): Reservation {
  const patch: ReservationPatch = {};
  if (body?.startsAt !== undefined) patch.startsAt = body.startsAt;
  if (body?.partySize !== undefined) patch.partySize = body.partySize;
  if (body?.notes !== undefined) patch.notes = body.notes;
  if (body?.dietary !== undefined) patch.dietary = body.dietary;
  if (body?.occasion !== undefined) patch.occasion = body.occasion;
  return modifyReservation(s, r.id, patch, { actor: "guest" });
}

export interface CancelResult {
  reservation: Reservation;
  outcome: CancellationOutcome;
}

function alreadyStarted(): DomainError {
  return new DomainError("INVALID_TRANSITION", "This reservation has already started. Please call us.", {
    status: "started",
    action: "cancel",
    reason: "started",
  });
}

/** Cancel (guest or staff). Releases the lock; mock payment outcome per the policy. */
export function cancelReservation(
  s: Store,
  reservationId: ID,
  ctx: { actor: "guest" | "staff" | "system"; chargeFee?: boolean; role?: StaffRole | null },
): CancelResult {
  const r = findReservation(s, reservationId);
  const cfg = getConfig(s, r.locationId);
  const now = nowIso(s);
  if (r.status === "cancelled") {
    // Double tap: report the same outcome again, write nothing.
    return {
      reservation: r,
      outcome: {
        insideWindow: r.payment.feePending || r.payment.status === "fee_charged" || r.payment.status === "forfeited",
        paymentStatus: r.payment.status,
        feeCents: r.payment.status === "fee_charged" || r.payment.status === "forfeited" || r.payment.feePending ? r.payment.amountCents : 0,
        refundCents: r.payment.status === "refunded" ? r.payment.amountCents : 0,
        feePending: r.payment.feePending,
        message: "This booking is already cancelled.",
      },
    };
  }
  const allowed = ctx.actor === "guest" ? r.status === "booked" || r.status === "confirmed" : canReservationAction(r.status, "cancel");
  if (!allowed) throw transitionError("reservation", r.status, "cancel");
  // Once the time has started the guest is late or a no-show: only staff decide (and the fee stays as it is).
  if (ctx.actor === "guest" && ms(now) >= ms(r.startsAt)) throw alreadyStarted();

  const { payment, outcome } = cancellationOutcome(r.payment, r.startsAt, now, { actor: ctx.actor, chargeFee: ctx.chargeFee });
  r.previousStatus = r.status;
  r.status = "cancelled";
  r.cancelledAt = now;
  r.cancelledBy = ctx.actor;
  r.updatedAt = now;
  r.payment = payment;
  releaseLocks(s, r.id);
  resolveAlerts(s, (a) => a.reservationId === r.id);
  const guest = guestOf(s, r.guestId);
  if (guest) queue(s, reservationMessages("booking_cancelled", cfg.location, r, guest, outcome.message));
  audit(s, {
    locationId: r.locationId,
    actor: ctx.actor,
    role: ctx.role,
    action: "reservation.cancel",
    entityType: "reservation",
    entityId: r.id,
    summary: `Cancelled ${r.code} (${fullName(guest)}, party of ${r.partySize}). ${outcome.message}`,
  });
  bump(s);
  return { reservation: r, outcome };
}

/**
 * Put a party at tables right now: checks the tables are free for the turn,
 * creates the Visit. Shared by seat-reservation, walk-in and waitlist-seat.
 */
function openVisit(
  s: Store,
  cfg: LocationConfig,
  q: {
    tableIds: ID[];
    partySize: number;
    allowShort: boolean;
    source: Visit["source"];
    name: string;
    guestId: ID | null;
    reservationId: ID | null;
    waitlistEntryId: ID | null;
  },
): { visit: Visit; combinationId: ID | null } {
  const now = nowIso(s);
  // Capacity is a hard rule: allowShort only ever shortens the stay, never adds seats.
  const tooLarge = tablesTooSmall(cfg, q.tableIds, q.partySize);
  if (tooLarge) throw tooLarge;
  const durationMin = turnMinutes(cfg.turnTimeRules, q.partySize);
  const t = checkTables(cfg, engineState(s, cfg.location.id), {
    tableIds: q.tableIds,
    startsAt: now,
    durationMin,
    now,
    ignoreReservationId: q.reservationId,
  });
  if (!t.ok && !(t.reason === "short" && q.allowShort)) throw tableUnavailable(cfg, q.tableIds, t, true);
  let expectedEndAt = addMinutes(now, durationMin);
  if (!t.ok && t.freeUntil) {
    const cap = ms(t.freeUntil) - Math.max(0, cfg.bookingRules.bufferMin) * MINUTE_MS;
    expectedEndAt = new Date(Math.max(ms(now) + MINUTE_MS, Math.min(ms(expectedEndAt), cap))).toISOString();
  }
  const visit: Visit = {
    id: nextId(s, "vis"),
    locationId: cfg.location.id,
    tableIds: [...q.tableIds],
    guestId: q.guestId,
    reservationId: q.reservationId,
    waitlistEntryId: q.waitlistEntryId,
    source: q.source,
    name: q.name,
    partySize: q.partySize,
    status: "seated",
    seatedAt: now,
    expectedEndAt,
    finishedAt: null,
  };
  s.visits.push(visit);
  return { visit, combinationId: t.combinationId };
}

function requireTableIds(input: unknown, fallback?: readonly ID[]): ID[] {
  if (input === undefined || input === null) {
    if (fallback && fallback.length) return [...fallback];
    throw invalid("tableIds", "Choose a table.");
  }
  const ids = uniqueIds(input);
  if (!ids || ids.length === 0) throw invalid("tableIds", "Choose a table.");
  return ids;
}

export interface ReservationActionResult {
  reservation: Reservation;
  visit?: Visit;
  outcome?: CancellationOutcome;
}

/** PATCH /api/reservations/[id]: every staff action on a reservation. */
export function reservationAction(s: Store, reservationId: ID, body: ReservationActionBody): ReservationActionResult {
  const r = findReservation(s, reservationId);
  if (!body || typeof body !== "object" || typeof body.action !== "string") throw invalid("action", "Missing action.");
  const role = asRole(body.role);
  const action = body.action;
  const cfg = getConfig(s, r.locationId);
  const tz = cfg.location.timeZone;
  const guest = guestOf(s, r.guestId);
  const who = `${r.code} (${fullName(guest)}, party of ${r.partySize})`;
  const log = (name: string, summary: string) =>
    audit(s, { locationId: r.locationId, actor: "staff", role, action: `reservation.${name}`, entityType: "reservation", entityId: r.id, summary });
  // A6 / PRODUCT principle 3: fees need a manager. The role is a placeholder (no auth),
  // but a host-labelled request never charges.
  if (role === "host" && (action === "charge_fee" || body.chargeFee === true)) {
    throw invalid("chargeFee", "A manager can charge the fee later.");
  }

  switch (action) {
    case "update":
      return { reservation: modifyReservation(s, r.id, body.patch ?? {}, { actor: "staff", role }) };
    case "cancel": {
      const res = cancelReservation(s, r.id, { actor: "staff", chargeFee: body.chargeFee === true, role });
      return { reservation: res.reservation, outcome: res.outcome };
    }
    case "kitchen_told": {
      if (!canReservationAction(r.status, action)) throw transitionError("reservation", r.status, action);
      const what = (r.dietary || "").trim() || guest?.tags.find((t) => /^allergy/i.test(t)) || "dietary needs";
      log("kitchen_told", `Kitchen told: ${what}`);
      bump(s);
      return { reservation: r };
    }
  }
  if (!(action in { confirm: 1, arrive: 1, seat: 1, move: 1, finish: 1, no_show: 1, undo: 1, charge_fee: 1, waive_fee: 1 })) {
    throw invalid("action", `Unknown action "${action}".`);
  }
  if (!canReservationAction(r.status, action)) throw transitionError("reservation", r.status, action);
  const now = nowIso(s);

  switch (action) {
    case "confirm": {
      r.previousStatus = r.status;
      r.status = "confirmed";
      r.updatedAt = now;
      log("confirm", `Confirmed ${who}`);
      bump(s);
      return { reservation: r };
    }
    case "arrive": {
      r.previousStatus = r.status;
      r.status = "arrived";
      r.arrivedAt = now;
      r.updatedAt = now;
      resolveAlerts(s, (a) => a.reservationId === r.id && (a.kind === "late_arrival" || a.kind === "no_show_prompt"));
      log("arrive", `${who} arrived`);
      bump(s);
      return { reservation: r };
    }
    case "seat": {
      const tableIds = requireTableIds(body.tableIds, r.tableIds);
      const before = {
        reservationId: r.id,
        status: r.status,
        previousStatus: r.previousStatus,
        locks: s.reservationTables.filter((l) => l.reservationId === r.id).map((l) => ({ ...l })),
        tableIds: [...r.tableIds],
        combinationId: r.combinationId,
      };
      const { visit, combinationId } = openVisit(s, cfg, {
        tableIds,
        partySize: r.partySize,
        allowShort: body.allowShort === true,
        source: "reservation",
        name: fullName(guest),
        guestId: r.guestId,
        reservationId: r.id,
        waitlistEntryId: null,
      });
      writeLocks(s, r, tableIds, combinationId, visit.seatedAt, visit.expectedEndAt);
      s.seatUndo.set(visit.id, before);
      r.previousStatus = r.status;
      r.status = "seated";
      r.arrivedAt = r.arrivedAt ?? now;
      r.seatedAt = now;
      r.updatedAt = now;
      resolveAlerts(s, (a) => a.reservationId === r.id);
      log("seat", `Seated ${who} at ${tableLabelOf(cfg, tableIds)}`);
      bump(s);
      return { reservation: r, visit };
    }
    case "move": {
      const tableIds = requireTableIds(body.tableIds);
      if (r.status === "seated") {
        const visit = s.visits.find((v) => v.reservationId === r.id && v.status === "seated");
        if (!visit) throw notFound("Visit");
        moveVisitTables(s, cfg, visit, tableIds, body.allowShort === true);
        log("move", `Moved ${who} to ${tableLabelOf(cfg, tableIds)}`);
        bump(s);
        return { reservation: r, visit };
      }
      const tooLarge = tablesTooSmall(cfg, tableIds, r.partySize);
      if (tooLarge) throw tooLarge;
      const t = checkTables(cfg, engineState(s, r.locationId), {
        tableIds,
        startsAt: r.startsAt,
        durationMin: r.durationMin,
        now,
        ignoreReservationId: r.id,
      });
      if (!t.ok) throw tableUnavailable(cfg, tableIds, t, false);
      writeLocks(s, r, tableIds, t.combinationId, r.startsAt, r.endsAt);
      r.updatedAt = now;
      resolveAlerts(s, (a) => a.reservationId === r.id && a.kind === "upcoming_conflict");
      log("move", `Moved ${who} to ${tableLabelOf(cfg, tableIds)}`);
      bump(s);
      return { reservation: r };
    }
    case "finish": {
      const visit = s.visits.find((v) => v.reservationId === r.id && v.status === "seated");
      if (visit) closeVisit(s, visit);
      else {
        r.status = "finished";
        r.finishedAt = now;
        r.updatedAt = now;
        releaseLocks(s, r.id);
      }
      log("finish", `Finished ${who}`);
      bump(s);
      return { reservation: r, visit };
    }
    case "no_show": {
      const { payment, outcome } = cancellationOutcome(r.payment, r.startsAt, now, {
        actor: "staff",
        chargeFee: body.chargeFee === true,
        noShow: true,
      });
      r.previousStatus = r.status;
      r.status = "no_show";
      r.updatedAt = now;
      r.payment = payment;
      releaseLocks(s, r.id);
      if (guest) {
        guest.noShowCount += 1;
        queue(s, reservationMessages("no_show_notice", cfg.location, r, guest, outcome.feeCents > 0 ? outcome.message : ""));
      }
      resolveAlerts(s, (a) => a.reservationId === r.id);
      log("no_show", `Marked ${who} as a no-show. ${outcome.message}`);
      bump(s);
      return { reservation: r, outcome };
    }
    case "undo": {
      if (r.status === "seated") {
        // Undo a seat (a mis-tapped table): only while the visit is still open.
        const visit = s.visits.find((v) => v.reservationId === r.id && v.status === "seated");
        if (!visit) {
          throw new DomainError("INVALID_TRANSITION", "This party has already left the table, so the seating can no longer be undone.", {
            status: r.status,
            action,
          });
        }
        const before = s.seatUndo.get(visit.id);
        s.visits = s.visits.filter((v) => v.id !== visit.id);
        s.seatUndo.delete(visit.id);
        releaseLocks(s, r.id);
        // Put the booking's own table lock back when those tables are still free; otherwise no table yet.
        let restoredLabel = "no table assigned";
        if (before && before.locks.length) {
          const lockIds = [...new Set(before.locks.map((l) => l.tableId))];
          const busy = buildBusy(cfg, engineState(s, r.locationId), now, { ignoreReservationId: r.id });
          const from = Math.max(ms(now), Math.min(...before.locks.map((l) => ms(l.startsAt))));
          const to = Math.max(...before.locks.map((l) => ms(l.endsAt)));
          if (to <= from || !firstConflict(busy, lockIds, from, to)) {
            s.reservationTables.push(...before.locks);
            r.tableIds = before.tableIds;
            r.combinationId = before.combinationId;
            restoredLabel = tableLabelOf(cfg, before.tableIds);
          } else {
            r.tableIds = [];
            r.combinationId = null;
          }
        } else {
          r.tableIds = [];
          r.combinationId = null;
        }
        r.status = "arrived";
        r.previousStatus = before ? (before.status === "arrived" ? before.previousStatus : before.status) : r.previousStatus;
        r.arrivedAt = r.arrivedAt ?? now;
        r.seatedAt = null;
        r.updatedAt = now;
        resolveAlerts(s, (a) => a.visitId === visit.id);
        log("undo", `Undid seating of ${who} at ${tableLabelOf(cfg, visit.tableIds)} (back to arrived, ${restoredLabel})`);
        bump(s);
        return { reservation: r };
      }
      if (r.status === "arrived") {
        r.status = nextReservationStatus(r, "undo");
        r.previousStatus = null;
        r.arrivedAt = null;
        r.updatedAt = now;
        log("undo", `Undid arrival of ${who}`);
        bump(s);
        return { reservation: r };
      }
      // cancelled / no_show -> back to booked or confirmed, only if a table is still free.
      const state = engineState(s, r.locationId);
      let tableIds = r.tableIds;
      let combinationId = r.combinationId;
      const same = tableIds.length
        ? checkTables(cfg, state, { tableIds, startsAt: r.startsAt, durationMin: r.durationMin, now })
        : null;
      if (!same?.ok) {
        const other = findCandidates(cfg, state, {
          partySize: r.partySize,
          startsAt: r.startsAt,
          durationMin: r.durationMin,
          source: "staff",
          now,
        })[0];
        if (!other) {
          throw new DomainError(
            "TABLE_UNAVAILABLE",
            `No table is free any more for ${formatDateTime(r.startsAt, tz)}. The booking cannot be restored.`,
            { tableIds: [...r.tableIds], reason: "occupied", freeUntil: null, minutesAvailable: 0, canAllowShort: false } satisfies TableUnavailableDetails,
          );
        }
        tableIds = other.tableIds;
        combinationId = other.combinationId;
      } else {
        combinationId = same.combinationId;
      }
      const wasNoShow = r.status === "no_show";
      r.status = nextReservationStatus(r, "undo");
      r.previousStatus = null;
      r.cancelledAt = null;
      r.cancelledBy = null;
      r.updatedAt = now;
      r.payment = restorePayment(r.payment);
      writeLocks(s, r, tableIds, combinationId, r.startsAt, r.endsAt);
      if (wasNoShow && guest && guest.noShowCount > 0) guest.noShowCount -= 1;
      log("undo", `Restored ${who} at ${tableLabelOf(cfg, tableIds)}`);
      bump(s);
      return { reservation: r };
    }
    case "charge_fee":
    case "waive_fee": {
      const p = r.payment;
      if (p.kind === "none" || !(p.status === "card_saved" || p.status === "deposit_paid")) {
        throw new DomainError("INVALID_TRANSITION", "There is no pending fee on this booking.", { status: p.status, action });
      }
      const charge = action === "charge_fee";
      r.payment = {
        ...p,
        feePending: false,
        status: p.kind === "deposit" ? (charge ? "forfeited" : "refunded") : charge ? "fee_charged" : "released",
      };
      r.updatedAt = now;
      log(action, charge ? `Charged the fee for ${who} (mock)` : `Waived the fee for ${who} (mock)`);
      bump(s);
      return { reservation: r };
    }
  }
  throw invalid("action", `Unknown action "${action}".`);
}

// ------------------------------------------------------------------- visits

function closeVisit(s: Store, visit: Visit): void {
  const now = nowIso(s);
  s.seatUndo.delete(visit.id);
  visit.status = "finished";
  visit.finishedAt = now;
  if (visit.reservationId) {
    const r = s.reservations.find((x) => x.id === visit.reservationId);
    if (r) {
      r.previousStatus = r.status;
      r.status = "finished";
      r.finishedAt = now;
      r.updatedAt = now;
      releaseLocks(s, r.id);
    }
  }
  const guest = guestOf(s, visit.guestId);
  if (guest) guest.visitCount += 1;
  resolveAlerts(s, (a) => a.visitId === visit.id || (!!visit.reservationId && a.reservationId === visit.reservationId));
}

function moveVisitTables(s: Store, cfg: LocationConfig, visit: Visit, tableIds: ID[], allowShort: boolean): void {
  const now = nowIso(s);
  const tooLarge = tablesTooSmall(cfg, tableIds, visit.partySize);
  if (tooLarge) throw tooLarge;
  const remaining = Math.max(1, Math.ceil((ms(visit.expectedEndAt) - ms(now)) / MINUTE_MS));
  const t = checkTables(cfg, engineState(s, visit.locationId), {
    tableIds,
    startsAt: now,
    durationMin: remaining,
    now,
    ignoreVisitId: visit.id,
    ignoreReservationId: visit.reservationId,
  });
  if (!t.ok && !(t.reason === "short" && allowShort)) throw tableUnavailable(cfg, tableIds, t, true);
  visit.tableIds = [...tableIds];
  if (!t.ok && t.freeUntil) visit.expectedEndAt = t.freeUntil;
  if (visit.reservationId) {
    const r = s.reservations.find((x) => x.id === visit.reservationId);
    if (r) {
      writeLocks(s, r, tableIds, t.combinationId, visit.seatedAt, visit.expectedEndAt);
      r.updatedAt = now;
    }
  }
  resolveAlerts(s, (a) => a.kind === "upcoming_conflict" && (a.visitId === visit.id || (!!visit.reservationId && a.reservationId === visit.reservationId)));
}

/** POST /api/walkins: seat a party with no reservation. */
export function seatWalkIn(s: Store, body: WalkInBody): Visit {
  if (!body || typeof body !== "object") throw invalid("body", "Missing walk-in details.");
  const role = asRole(body.role);
  if (typeof body.locationId !== "string") throw invalid("locationId", "Choose a location.");
  const cfg = getConfig(s, body.locationId);
  const errors: FieldErrors = {};
  const p = validatePartySize(body.partySize);
  if (p) errors.partySize = p;
  const n = validateName(body.name, "name", false);
  if (n) errors.name = n;
  const guest = body.guestId ? guestOf(s, body.guestId) : null;
  if (body.guestId && !guest) errors.guestId = "That guest was not found.";
  if (hasErrors(errors)) throw validationError(errors);
  const tableIds = requireTableIds(body.tableIds);
  const name = (body.name ?? "").trim() || (guest ? fullName(guest) : "Walk-in");
  const { visit } = openVisit(s, cfg, {
    tableIds,
    partySize: body.partySize,
    allowShort: body.allowShort === true,
    source: "walk_in",
    name,
    guestId: guest?.id ?? null,
    reservationId: null,
    waitlistEntryId: null,
  });
  audit(s, {
    locationId: cfg.location.id,
    actor: "staff",
    role,
    action: "walkin.seat",
    entityType: "visit",
    entityId: visit.id,
    summary: `Seated walk-in ${name}, party of ${visit.partySize}, at ${tableLabelOf(cfg, tableIds)}`,
  });
  bump(s);
  return visit;
}

/** "Clear table" can be undone for this long. */
export const VISIT_UNDO_WINDOW_MIN = 15;

/** PATCH /api/visits/[id] */
export function visitAction(s: Store, visitId: ID, body: VisitActionBody): Visit {
  const visit = findVisit(s, visitId);
  if (!body || typeof body !== "object" || typeof body.action !== "string") throw invalid("action", "Missing action.");
  if (!["finish", "move", "extend", "unseat", "reopen"].includes(body.action)) throw invalid("action", `Unknown action "${body.action}".`);
  const cfg = getConfig(s, visit.locationId);
  const role = asRole(body.role);
  const label = `${visit.name || "party"} (party of ${visit.partySize})`;
  const log = (name: string, summary: string) =>
    audit(s, { locationId: visit.locationId, actor: "staff", role, action: `visit.${name}`, entityType: "visit", entityId: visit.id, summary });

  if (body.action === "reopen") {
    // Undo "Clear table" (W4): back to seated, within the undo window, if the tables are still free.
    if (visit.status !== "finished" || !visit.finishedAt) throw transitionError("visit", visit.status, body.action);
    const now = nowMs(s);
    if (now - ms(visit.finishedAt) > VISIT_UNDO_WINDOW_MIN * MINUTE_MS) {
      throw new DomainError("INVALID_TRANSITION", "Too late to undo. Seat the party again from the floor.", { status: visit.status, action: body.action });
    }
    const remaining = Math.max(1, Math.ceil((ms(visit.expectedEndAt) - now) / MINUTE_MS));
    const t = checkTables(cfg, engineState(s, visit.locationId), {
      tableIds: visit.tableIds,
      startsAt: new Date(now).toISOString(),
      durationMin: remaining,
      now: new Date(now).toISOString(),
      ignoreVisitId: visit.id,
      ignoreReservationId: visit.reservationId,
    });
    if (!t.ok && t.reason !== "short") throw tableUnavailable(cfg, visit.tableIds, t, false);
    visit.status = "seated";
    visit.finishedAt = null;
    const guest = guestOf(s, visit.guestId);
    if (guest && guest.visitCount > 0) guest.visitCount -= 1;
    const r = visit.reservationId ? s.reservations.find((x) => x.id === visit.reservationId) : null;
    if (r && r.status === "finished") {
      r.status = "seated";
      r.previousStatus = "arrived";
      r.finishedAt = null;
      r.updatedAt = new Date(now).toISOString();
      writeLocks(s, r, visit.tableIds, r.combinationId, visit.seatedAt, visit.expectedEndAt);
    }
    log("reopen", `Undid clearing ${label} at ${tableLabelOf(cfg, visit.tableIds)}`);
    bump(s);
    return visit;
  }
  if (visit.status !== "seated") throw transitionError("visit", visit.status, body.action);

  if (body.action === "unseat") {
    // Undo a walk-in seat (W4): the party never sat, so the visit is removed.
    if (visit.source !== "walk_in") throw invalid("action", "Only a walk-in seat can be undone this way.");
    s.visits = s.visits.filter((v) => v.id !== visit.id);
    resolveAlerts(s, (a) => a.visitId === visit.id);
    log("unseat", `Undid seating walk-in ${label} at ${tableLabelOf(cfg, visit.tableIds)}`);
    bump(s);
    return visit;
  }

  if (body.action === "finish") {
    closeVisit(s, visit);
    log("finish", `Finished ${label} at ${tableLabelOf(cfg, visit.tableIds)}`);
  } else if (body.action === "move") {
    const tableIds = requireTableIds(body.tableIds);
    moveVisitTables(s, cfg, visit, tableIds, body.allowShort === true);
    log("move", `Moved ${label} to ${tableLabelOf(cfg, tableIds)}`);
  } else {
    const minutes = body.minutes;
    if (typeof minutes !== "number" || !Number.isInteger(minutes) || minutes < 1 || minutes > 480) {
      throw invalid("minutes", "Extend by 1 to 480 minutes.");
    }
    const now = nowMs(s);
    const newEnd = Math.max(ms(visit.expectedEndAt), now) + minutes * MINUTE_MS;
    visit.expectedEndAt = new Date(newEnd).toISOString();
    if (visit.reservationId) {
      // Keep the lock invariant: never stretch a lock over the next booking.
      const busy = buildBusy(cfg, engineState(s, visit.locationId), now, {
        ignoreVisitId: visit.id,
        ignoreReservationId: visit.reservationId,
      });
      for (const lock of s.reservationTables) {
        if (lock.reservationId !== visit.reservationId) continue;
        const conflict = firstConflict(busy, [lock.tableId], ms(lock.startsAt), newEnd);
        lock.endsAt = new Date(conflict && conflict.kind === "lock" ? Math.max(conflict.start, ms(lock.startsAt)) : newEnd).toISOString();
      }
    }
    // Let the over-turn alert fire again if the new time is passed too.
    s.alerts = s.alerts.filter((a) => !(a.kind === "over_turn" && a.visitId === visit.id));
    log("extend", `Extended ${label} by ${minutes} min (until ${formatTime(visit.expectedEndAt, cfg.location.timeZone)})`);
  }
  bump(s);
  return visit;
}

// ----------------------------------------------------------------- waitlist

function validateWaitlistFields(
  body: { name?: unknown; phone?: unknown; partySize?: unknown; notes?: unknown; smsConsent?: unknown; quotedMinLow?: unknown; quotedMinHigh?: unknown },
  partial: boolean,
): { errors: FieldErrors; phone: string | null | undefined } {
  const errors: FieldErrors = {};
  if (!partial || body.name !== undefined) {
    const m = validateName(body.name, "name");
    if (m) errors.name = m;
  }
  if (!partial || body.partySize !== undefined) {
    const m = validatePartySize(body.partySize);
    if (m) errors.partySize = m;
  }
  let phone: string | null | undefined = undefined;
  if (body.phone !== undefined) {
    if (body.phone === null || body.phone === "") phone = null;
    else {
      const m = validatePhone(body.phone);
      if (m) errors.phone = m;
      else phone = normalizePhone(body.phone);
    }
  } else if (!partial) phone = null;
  const n = validateText(body.notes, "Notes", MAX_NOTE_LENGTH);
  if (n) errors.notes = n;
  if (body.smsConsent !== undefined && typeof body.smsConsent !== "boolean") errors.smsConsent = "SMS consent must be on or off.";
  else if (body.smsConsent === true && phone === null && !errors.phone) {
    errors.smsConsent = "Add a mobile number to send texts.";
  }
  for (const key of ["quotedMinLow", "quotedMinHigh"] as const) {
    const v = body[key];
    if (v !== undefined && (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 600)) {
      errors[key] = "Quote must be 0 to 600 minutes.";
    }
  }
  if (
    typeof body.quotedMinLow === "number" &&
    typeof body.quotedMinHigh === "number" &&
    body.quotedMinHigh < body.quotedMinLow
  ) {
    errors.quotedMinHigh = "The high end of the quote cannot be below the low end.";
  }
  return { errors, phone };
}

/** POST /api/waitlist: add a party; stores the quote; queues a mock SMS with the /w/<token> link. */
export function addToWaitlist(s: Store, body: WaitlistAddBody): WaitlistEntry {
  if (!body || typeof body !== "object") throw invalid("body", "Missing waitlist details.");
  const role = asRole(body.role);
  if (typeof body.locationId !== "string") throw invalid("locationId", "Choose a location.");
  const cfg = getConfig(s, body.locationId);
  const { errors, phone } = validateWaitlistFields(body, false);
  if (hasErrors(errors)) throw validationError(errors);
  const now = nowIso(s);
  const quote = quoteWait(cfg, engineState(s, cfg.location.id), { partySize: body.partySize, now });
  const smsConsent = body.smsConsent === true && !!phone;
  const guest = phone ? s.guests.find((g) => g.phone === phone) ?? null : null;
  const low = body.quotedMinLow ?? quote.minLow;
  const entry: WaitlistEntry = {
    id: nextId(s, "wl"),
    locationId: cfg.location.id,
    guestId: guest?.id ?? null,
    token: s.randomToken(),
    name: body.name.trim(),
    phone: phone ?? null,
    partySize: body.partySize,
    notes: (body.notes ?? "").trim(),
    smsConsent,
    status: "waiting",
    leftReason: null,
    quotedMinLow: low,
    quotedMinHigh: Math.max(low, body.quotedMinHigh ?? (body.quotedMinLow !== undefined ? low + 15 : quote.minHigh)),
    quotedAt: now,
    joinedAt: now,
    notifiedAt: null,
    seatedAt: null,
    leftAt: null,
    visitId: null,
  };
  // The stored quote came from the engine and hit the cap (not a host-typed quote).
  if (quote.capped && body.quotedMinLow === undefined && body.quotedMinHigh === undefined) entry.quoteCapped = true;
  s.waitlist.push(entry);
  queue(s, waitlistMessage("waitlist_joined", cfg.location, entry));
  audit(s, {
    locationId: cfg.location.id,
    actor: "staff",
    role,
    action: "waitlist.add",
    entityType: "waitlist",
    entityId: entry.id,
    summary: `Added ${entry.name}, party of ${entry.partySize}, to the waitlist (quoted ${entry.quotedMinLow}-${entry.quotedMinHigh} min)`,
  });
  bump(s);
  return entry;
}

export interface WaitlistActionResult {
  entry: WaitlistEntry;
  visit?: Visit;
}

/** PATCH /api/waitlist/[id] and the public "leave" (actor guest). */
export function waitlistAction(
  s: Store,
  entryId: ID,
  body: WaitlistActionBody,
  ctx: { actor: "guest" | "staff" | "system" } = { actor: "staff" },
): WaitlistActionResult {
  const entry = s.waitlist.find((w) => w.id === entryId);
  if (!entry) throw notFound("Waitlist entry");
  if (!body || typeof body !== "object" || typeof body.action !== "string") throw invalid("action", "Missing action.");
  const action = body.action;
  if (!["notify", "seat", "leave", "requeue", "update"].includes(action)) throw invalid("action", `Unknown action "${action}".`);
  if (ctx.actor === "guest" && action === "leave" && entry.status === "left") return { entry }; // double tap
  if (!canWaitlistAction(entry.status, action)) throw transitionError("waitlist entry", entry.status, action);
  const cfg = getConfig(s, entry.locationId);
  const role = asRole(body.role);
  const now = nowIso(s);
  const who = `${entry.name} (party of ${entry.partySize})`;
  const log = (name: string, summary: string) =>
    audit(s, { locationId: entry.locationId, actor: ctx.actor, role, action: `waitlist.${name}`, entityType: "waitlist", entityId: entry.id, summary });
  let visit: Visit | undefined;

  switch (action) {
    case "notify":
      entry.status = "notified";
      entry.notifiedAt = now;
      queue(s, waitlistMessage("waitlist_table_ready", cfg.location, entry, cfg.bookingRules.waitlistNotifyGraceMin));
      log("notify", `Told ${who} their table is ready${entry.phone ? " (mock SMS)" : " (no phone on file)"}`);
      break;
    case "seat": {
      const tableIds = requireTableIds(body.tableIds);
      visit = openVisit(s, cfg, {
        tableIds,
        partySize: entry.partySize,
        allowShort: body.allowShort === true,
        source: "waitlist",
        name: entry.name,
        guestId: entry.guestId,
        reservationId: null,
        waitlistEntryId: entry.id,
      }).visit;
      entry.status = "seated";
      entry.seatedAt = now;
      entry.visitId = visit.id;
      resolveAlerts(s, (a) => a.waitlistEntryId === entry.id);
      log("seat", `Seated ${who} from the waitlist at ${tableLabelOf(cfg, tableIds)}`);
      break;
    }
    case "leave": {
      const reasons = ["guest_cancelled", "walked_away", "no_response", "removed"] as const;
      const reason = reasons.includes(body.reason as (typeof reasons)[number])
        ? (body.reason as (typeof reasons)[number])
        : ctx.actor === "guest"
          ? "guest_cancelled"
          : "removed";
      entry.status = "left";
      entry.leftReason = reason;
      entry.leftAt = now;
      if (ctx.actor !== "guest") queue(s, waitlistMessage("waitlist_cancelled", cfg.location, entry));
      resolveAlerts(s, (a) => a.waitlistEntryId === entry.id);
      log("leave", `${who} left the waitlist (${reason.replace("_", " ")})`);
      break;
    }
    case "requeue":
      entry.status = "waiting";
      entry.leftReason = null;
      entry.leftAt = null;
      entry.notifiedAt = null;
      // A notified entry may have a "no response" alert: let it fire again later.
      s.alerts = s.alerts.filter((a) => !(a.waitlistEntryId === entry.id && a.kind === "waitlist_no_response"));
      log("requeue", `Put ${who} back on the waitlist`);
      break;
    case "update": {
      const patch = body.patch ?? {};
      const { errors, phone } = validateWaitlistFields(patch, true);
      if (patch.smsConsent === true && !errors.smsConsent && (phone === null || (phone === undefined && !entry.phone))) {
        errors.smsConsent = "Add a mobile number to send texts.";
      }
      if (hasErrors(errors)) throw validationError(errors);
      if (patch.name !== undefined) entry.name = patch.name.trim();
      if (patch.partySize !== undefined) entry.partySize = patch.partySize;
      if (phone !== undefined) entry.phone = phone;
      if (patch.notes !== undefined) entry.notes = patch.notes.trim();
      if (patch.smsConsent !== undefined) entry.smsConsent = patch.smsConsent && !!entry.phone;
      if (!entry.phone) entry.smsConsent = false;
      if (patch.quotedMinLow !== undefined) {
        entry.quotedMinLow = patch.quotedMinLow;
        entry.quotedAt = now;
        delete entry.quoteCapped; // the host typed a quote
      }
      if (patch.quotedMinHigh !== undefined) {
        entry.quotedMinHigh = patch.quotedMinHigh;
        entry.quotedAt = now;
      }
      if (entry.quotedMinHigh < entry.quotedMinLow) entry.quotedMinHigh = entry.quotedMinLow;
      log("update", `Updated waitlist entry ${who}`);
      break;
    }
  }
  bump(s);
  return { entry, visit };
}

// -------------------------------------------------------------------- holds

export function createHold(s: Store, body: HoldCreateBody): TableHold {
  if (!body || typeof body !== "object") throw invalid("body", "Missing hold details.");
  const role = asRole(body.role);
  if (typeof body.locationId !== "string") throw invalid("locationId", "Choose a location.");
  const cfg = getConfig(s, body.locationId);
  const errors: FieldErrors = {};
  const table = cfg.tables.find((t) => t.id === body.tableId);
  if (!table) errors.tableId = "Choose a table.";
  if (typeof body.reason !== "string" || body.reason.trim() === "") errors.reason = "Say why the table is held.";
  else if (body.reason.length > 120) errors.reason = "Keep the reason under 120 characters.";
  if (!isIsoDateTime(body.startsAt)) errors.startsAt = "Choose a start time.";
  if (!isIsoDateTime(body.endsAt)) errors.endsAt = "Choose an end time.";
  if (!errors.startsAt && !errors.endsAt) {
    if (ms(body.endsAt) <= ms(body.startsAt)) errors.endsAt = "The end must be after the start.";
    else if (ms(body.endsAt) <= nowMs(s)) errors.endsAt = "The hold must end in the future.";
  }
  if (hasErrors(errors)) throw validationError(errors);
  const busy = buildBusy(cfg, engineState(s, cfg.location.id), nowIso(s));
  const conflict = firstConflict(busy, [body.tableId], ms(body.startsAt), ms(body.endsAt));
  if (conflict) {
    const r = conflict.reservationId ? s.reservations.find((x) => x.id === conflict.reservationId) : null;
    throw new DomainError(
      "CONFLICT",
      `${table?.name} is already ${conflict.kind === "hold" ? "held" : conflict.kind === "visit" ? "occupied" : "booked"} in that window${r ? ` (${r.code})` : ""}.`,
      { tableId: body.tableId, kind: conflict.kind, reservationId: conflict.reservationId, holdId: conflict.holdId, visitId: conflict.visitId },
    );
  }
  const hold: TableHold = {
    id: nextId(s, "hold"),
    locationId: cfg.location.id,
    tableId: body.tableId,
    reason: body.reason.trim(),
    startsAt: new Date(ms(body.startsAt)).toISOString(),
    endsAt: new Date(ms(body.endsAt)).toISOString(),
    releasedAt: null,
    releasedBy: null,
  };
  s.holds.push(hold);
  audit(s, {
    locationId: cfg.location.id,
    actor: "staff",
    role,
    action: "hold.create",
    entityType: "hold",
    entityId: hold.id,
    summary: `Held ${table?.name} ${formatTime(hold.startsAt, cfg.location.timeZone)} - ${formatTime(hold.endsAt, cfg.location.timeZone)}: ${hold.reason}`,
  });
  bump(s);
  return hold;
}

export function releaseHold(s: Store, holdId: ID, ctx: { by: "staff" | "system"; role?: StaffRole | null } = { by: "staff" }): TableHold {
  const role = asRole(ctx.role);
  const hold = s.holds.find((h) => h.id === holdId);
  if (!hold) throw notFound("Hold");
  if (hold.releasedAt) return hold; // idempotent
  hold.releasedAt = nowIso(s);
  hold.releasedBy = ctx.by;
  const table = s.tables.find((t) => t.id === hold.tableId);
  audit(s, {
    locationId: hold.locationId,
    actor: ctx.by,
    role,
    action: "hold.release",
    entityType: "hold",
    entityId: hold.id,
    summary: `Released the hold on ${table?.name ?? "table"} (${hold.reason})`,
  });
  bump(s);
  return hold;
}

// ------------------------------------------------------------------- alerts

export function alertAction(s: Store, alertId: ID, body: AlertActionBody): Alert {
  const alert = s.alerts.find((a) => a.id === alertId);
  if (!alert) throw notFound("Alert");
  if (!body || (body.action !== "dismiss" && body.action !== "resolve")) throw invalid("action", 'Action must be "dismiss" or "resolve".');
  const role = asRole(body.role);
  if (alert.status !== "active") return alert; // idempotent
  alert.status = body.action === "dismiss" ? "dismissed" : "resolved";
  alert.resolvedAt = nowIso(s);
  audit(s, {
    locationId: alert.locationId,
    actor: "staff",
    role,
    action: `alert.${body.action}`,
    entityType: "alert",
    entityId: alert.id,
    summary: `${body.action === "dismiss" ? "Dismissed" : "Resolved"} alert: ${alert.title}`,
  });
  bump(s);
  return alert;
}

/**
 * Apply rule-engine effects (feat-ops). IDEMPOTENT:
 *   raise_alert    skipped when an alert with the same key exists (any status)
 *   resolve_alert  only touches an ACTIVE alert with that key
 *   release_hold   skipped when already released
 *   queue_message  skipped when its key was applied before
 */
export function applyRuleEffects(s: Store, locationId: ID, effects: RuleEffect[]): OpsApplyResult {
  findLocation(s, locationId);
  if (!Array.isArray(effects)) throw invalid("effects", "effects must be a list.");
  if (effects.length > 500) throw invalid("effects", "Too many effects in one call (max 500).");
  let applied = 0;
  let skipped = 0;
  const now = nowIso(s);
  for (const e of effects) {
    if (!e || typeof e !== "object") throw invalid("effects", "Each effect must be an object.");
    switch (e.type) {
      case "raise_alert": {
        const a = e.alert;
        if (!a || typeof a.key !== "string" || !a.key || typeof a.title !== "string") throw invalid("effects", "raise_alert needs alert.key and alert.title.");
        if (s.alerts.some((x) => x.locationId === locationId && x.key === a.key)) {
          skipped += 1;
          break;
        }
        s.alerts.push({
          id: nextId(s, "alert"),
          locationId,
          key: a.key,
          kind: a.kind,
          severity: a.severity ?? "info",
          title: a.title,
          body: a.body ?? "",
          reservationId: a.reservationId ?? null,
          visitId: a.visitId ?? null,
          tableId: a.tableId ?? null,
          waitlistEntryId: a.waitlistEntryId ?? null,
          status: "active",
          createdAt: now,
          resolvedAt: null,
        });
        audit(s, { locationId, actor: "system", action: "alert.raise", entityType: "alert", entityId: null, summary: `Alert: ${a.title}` });
        applied += 1;
        break;
      }
      case "resolve_alert": {
        const hit = s.alerts.find((x) => x.locationId === locationId && x.key === e.key && x.status === "active");
        if (!hit) {
          skipped += 1;
          break;
        }
        hit.status = "resolved";
        hit.resolvedAt = now;
        applied += 1;
        break;
      }
      case "release_hold": {
        const hold = s.holds.find((h) => h.id === e.holdId && h.locationId === locationId);
        if (!hold || hold.releasedAt) {
          skipped += 1;
          break;
        }
        hold.releasedAt = now;
        hold.releasedBy = "system";
        const table = s.tables.find((t) => t.id === hold.tableId);
        audit(s, {
          locationId,
          actor: "system",
          action: "hold.release",
          entityType: "hold",
          entityId: hold.id,
          summary: `Time rule released the hold on ${table?.name ?? "table"} (${hold.reason})`,
        });
        applied += 1;
        break;
      }
      case "queue_message": {
        const m = e.message;
        if (typeof e.key !== "string" || !e.key || !m || typeof m.body !== "string" || typeof m.to !== "string") {
          throw invalid("effects", "queue_message needs key, message.to and message.body.");
        }
        const key = `${locationId}:${e.key}`;
        if (s.appliedKeys.has(key)) {
          skipped += 1;
          break;
        }
        s.appliedKeys.add(key);
        // Consent is decided here, not by the caller.
        let status: "mock_sent" | "skipped_no_consent" = "mock_sent";
        if (m.channel === "sms") {
          const r = m.reservationId ? s.reservations.find((x) => x.id === m.reservationId) : null;
          const w = m.waitlistEntryId ? s.waitlist.find((x) => x.id === m.waitlistEntryId) : null;
          const g = m.guestId ? guestOf(s, m.guestId) : null;
          const consent = r ? r.smsConsent : w ? w.smsConsent : g ? g.smsConsent : false;
          if (!consent) status = "skipped_no_consent";
        }
        s.outbox.push({
          id: nextId(s, "msg"),
          locationId,
          channel: m.channel === "email" ? "email" : "sms",
          kind: m.kind,
          to: m.to,
          subject: m.subject ?? null,
          body: m.body,
          status,
          createdAt: now,
          reservationId: m.reservationId ?? null,
          waitlistEntryId: m.waitlistEntryId ?? null,
          guestId: m.guestId ?? null,
        });
        applied += 1;
        break;
      }
      default:
        throw invalid("effects", "Unknown effect type.");
    }
  }
  if (applied > 0) bump(s);
  return { applied, skipped, version: s.version };
}

// ------------------------------------------------------------- end of day

export interface CloseOutResult {
  /** Booked / confirmed reservations from an earlier business day marked no-show. */
  noShows: number;
  /** Arrived-but-never-seated reservations from an earlier business day closed. */
  arrivedClosed: number;
  /** Seated visits from an earlier business day finished. */
  visitsFinished: number;
  /** Waiting / notified waitlist entries from an earlier business day expired. */
  waitlistExpired: number;
  total: number;
}

/**
 * Business-day rollover for one location (run by POST /api/ops/tick before the
 * rule engine). Everything that belongs to a business day that is already
 * over (see lib/domain/businessDay) and is still "live" gets closed, with a
 * system audit line "auto-closed at end of day" and its table locks released:
 *   - booked / confirmed  -> no_show. NO fee is charged automatically: a card
 *     hold or deposit is left in place with feePending = true for staff to
 *     charge or waive (charge_fee / waive_fee). Staff can still "undo".
 *   - arrived (never seated) -> finished.
 *   - seated visits        -> finished (the reservation too).
 *   - waiting / notified waitlist entries -> left (no_response).
 * Idempotent: a second call finds nothing to do and does not bump the version.
 */
export function closeOutPastDays(s: Store, locationId: ID): CloseOutResult {
  const cfg = getConfig(s, locationId);
  const now = nowIso(s);
  const stale = (t: ISODateTime) => isFromEarlierBusinessDay(cfg, t, now);
  const result: CloseOutResult = { noShows: 0, arrivedClosed: 0, visitsFinished: 0, waitlistExpired: 0, total: 0 };
  const sys = (action: string, entityType: string, entityId: ID, summary: string) =>
    audit(s, { locationId, actor: "system", action, entityType, entityId, summary });

  for (const v of s.visits) {
    if (v.locationId !== locationId || v.status !== "seated" || !stale(v.seatedAt)) continue;
    closeVisit(s, v);
    sys("visit.auto_finish", "visit", v.id, `Finished ${v.name || "party"} (party of ${v.partySize}) at ${tableLabelOf(cfg, v.tableIds)}: auto-closed at end of day.`);
    result.visitsFinished += 1;
  }
  for (const r of s.reservations) {
    if (r.locationId !== locationId || !stale(r.startsAt)) continue;
    const guest = guestOf(s, r.guestId);
    const who = `${r.code} (${fullName(guest)}, party of ${r.partySize})`;
    if (r.status === "booked" || r.status === "confirmed") {
      r.previousStatus = r.status;
      r.status = "no_show";
      r.updatedAt = now;
      const p = r.payment;
      if (p.kind !== "none" && (p.status === "card_saved" || p.status === "deposit_paid")) r.payment = { ...p, feePending: true };
      if (guest) guest.noShowCount += 1;
      releaseLocks(s, r.id);
      resolveAlerts(s, (a) => a.reservationId === r.id);
      sys(
        "reservation.auto_no_show",
        "reservation",
        r.id,
        `Marked ${who} as a no-show: auto-closed at end of day. No fee was charged${r.payment.feePending ? "; the fee is left for staff to review" : ""}.`,
      );
      result.noShows += 1;
    } else if (r.status === "arrived" || r.status === "seated") {
      // arrived and never seated, or "seated" without an open visit (closed above or missing).
      r.previousStatus = r.status;
      r.status = "finished";
      r.finishedAt = now;
      r.updatedAt = now;
      releaseLocks(s, r.id);
      resolveAlerts(s, (a) => a.reservationId === r.id);
      sys("reservation.auto_finish", "reservation", r.id, `Closed ${who}: auto-closed at end of day.`);
      result.arrivedClosed += 1;
    }
  }
  for (const w of s.waitlist) {
    if (w.locationId !== locationId || !(w.status === "waiting" || w.status === "notified") || !stale(w.joinedAt)) continue;
    w.status = "left";
    w.leftReason = "no_response";
    w.leftAt = now;
    resolveAlerts(s, (a) => a.waitlistEntryId === w.id);
    sys("waitlist.auto_expire", "waitlist", w.id, `${w.name} (party of ${w.partySize}) left the waitlist: auto-closed at end of day.`);
    result.waitlistExpired += 1;
  }
  result.total = result.noShows + result.arrivedClosed + result.visitsFinished + result.waitlistExpired;
  if (result.total > 0) bump(s);
  return result;
}

// ---------------------------------------------------------- locations + config

function slug(n: number): string {
  return String(n);
}

/** POST /api/locations: a new MOCK location with the default layout and rules. */
export function createLocation(s: Store, body: LocationCreateBody): Location {
  if (!body || typeof body !== "object") throw invalid("body", "Missing location details.");
  const role = asRole(body.role);
  const errors: FieldErrors = {};
  const n = validateName(body.name, "location name");
  if (n) errors.name = n;
  else if (s.locations.some((l) => l.name.trim().toLowerCase() === body.name.trim().toLowerCase())) {
    errors.name = "A location with this name already exists.";
  }
  const timeZone = body.timeZone ?? s.locations[0]?.timeZone ?? "America/New_York";
  if (!isValidTimeZone(timeZone)) errors.timeZone = "Choose a valid time zone.";
  for (const key of ["address", "phone", "blurb"] as const) {
    const m = validateText(body[key], key, 300);
    if (m) errors[key] = m;
  }
  if (hasErrors(errors)) throw validationError(errors);
  const id = nextId(s, "loc");
  const suffix = slug(s.seq);
  const location: Location = {
    id,
    organizationId: s.organization.id,
    name: body.name.trim(),
    isMock: true,
    active: true,
    address: (body.address ?? "").trim() || "Mock address",
    phone: (body.phone ?? "").trim() || "(555) 010-0100",
    timeZone,
    currency: "USD",
    squareLocationId: `MOCK-SQ-LOC-${suffix}`,
    blurb: (body.blurb ?? "").trim() || "A mock location added in Admin.",
  };
  s.locations.push(location);
  installConfig(s, buildDefaultConfig(location, suffix));
  audit(s, { locationId: id, actor: "staff", role, action: "location.create", entityType: "location", entityId: id, summary: `Added mock location "${location.name}" with the default layout` });
  bump(s);
  return location;
}

export function updateLocation(s: Store, locationId: ID, patch: LocationPatch, roleInput?: StaffRole | null): Location {
  const role = asRole(roleInput);
  const location = findLocation(s, locationId);
  if (!patch || typeof patch !== "object") throw invalid("patch", "Nothing to update.");
  const errors: FieldErrors = {};
  if (patch.name !== undefined) {
    const n = validateName(patch.name, "location name");
    if (n) errors.name = n;
    else if (s.locations.some((l) => l.id !== locationId && l.name.trim().toLowerCase() === patch.name!.trim().toLowerCase())) {
      errors.name = "A location with this name already exists.";
    }
  }
  if (patch.timeZone !== undefined && !isValidTimeZone(patch.timeZone)) errors.timeZone = "Choose a valid time zone.";
  for (const key of ["address", "phone", "blurb"] as const) {
    const m = validateText(patch[key], key, 300);
    if (m) errors[key] = m;
  }
  if (patch.active !== undefined && typeof patch.active !== "boolean") errors.active = "Active must be on or off.";
  if (patch.active === false && !s.locations.some((l) => l.id !== locationId && l.active)) {
    errors.active = "At least one location must stay active.";
  }
  if (hasErrors(errors)) throw validationError(errors);
  if (patch.name !== undefined) location.name = patch.name.trim();
  if (patch.address !== undefined) location.address = patch.address.trim();
  if (patch.phone !== undefined) location.phone = patch.phone.trim();
  if (patch.blurb !== undefined) location.blurb = patch.blurb.trim();
  if (patch.timeZone !== undefined) location.timeZone = patch.timeZone;
  if (patch.active !== undefined) location.active = patch.active;
  if (patch.squareLocationId !== undefined) location.squareLocationId = patch.squareLocationId;
  audit(s, { locationId, actor: "staff", role, action: "location.update", entityType: "location", entityId: locationId, summary: `Updated location "${location.name}"` });
  bump(s);
  return location;
}

function isNewId(id: unknown): boolean {
  return typeof id !== "string" || id === "" || id.startsWith("new");
}

/**
 * PUT /api/locations/[id]/config: each present section REPLACES that section.
 * Validates the merged config; refuses to remove (or switch off) tables and
 * combinations that still have future locks -> CONFLICT listing them.
 * Takes effect immediately for availability.
 */
export function saveConfig(s: Store, locationId: ID, body: ConfigUpdateBody): LocationConfig {
  const current = getConfig(s, locationId);
  if (!body || typeof body !== "object") throw invalid("body", "Missing settings.");
  const role = asRole(body.role);
  const now = nowIso(s);
  const idMap = new Map<string, ID>();
  const section = <T extends { id: ID; locationId: ID }>(
    rows: unknown,
    prefix: string,
    name: string,
  ): T[] | null => {
    if (rows === undefined) return null;
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== "object")) throw invalid(name, `${name} must be a list.`);
    return rows.map((row) => {
      const draft = row as Partial<T>;
      let id = draft.id as ID | undefined;
      if (isNewId(id)) {
        const fresh = nextId(s, prefix);
        if (typeof id === "string" && id) idMap.set(id, fresh);
        id = fresh;
      }
      return { ...(draft as T), id: id as ID, locationId };
    });
  };

  const areas = section<LocationConfig["areas"][number]>(body.areas, "area", "areas");
  const tables = section<LocationConfig["tables"][number]>(body.tables, "tbl", "tables");
  const combinations = section<LocationConfig["combinations"][number]>(body.combinations, "combo", "combinations");
  const servicePeriods = section<LocationConfig["servicePeriods"][number]>(body.servicePeriods, "sp", "servicePeriods");
  const turnTimeRules = section<LocationConfig["turnTimeRules"][number]>(body.turnTimeRules, "turn", "turnTimeRules");
  const paymentRules = section<LocationConfig["paymentRules"][number]>(body.paymentRules, "pay", "paymentRules");
  // Guest wording changed but the client kept the old policy version: bump it here,
  // so a stored consent always points at the exact text the guest agreed to.
  if (paymentRules) {
    for (const rule of paymentRules) {
      const before = current.paymentRules.find((p) => p.id === rule.id);
      if (
        before &&
        rule.policyVersion === before.policyVersion &&
        (rule.kind !== before.kind ||
          rule.amountPerGuestCents !== before.amountPerGuestCents ||
          rule.cancelWindowHours !== before.cancelWindowHours)
      ) {
        const m = /^(.*-v)(\d+)$/.exec(before.policyVersion);
        rule.policyVersion = m ? `${m[1]}${Number.parseInt(m[2], 10) + 1}` : `${before.policyVersion || "policy"}-v2`;
      }
    }
  }
  // Rows created in the same request may reference each other by their "new..." ids.
  const mapId = (id: ID) => idMap.get(id) ?? id;
  if (tables) for (const t of tables) t.areaId = mapId(t.areaId);
  if (combinations) for (const c of combinations) c.tableIds = Array.isArray(c.tableIds) ? c.tableIds.map(mapId) : c.tableIds;
  if (body.bookingRules !== undefined && (body.bookingRules === null || typeof body.bookingRules !== "object")) {
    throw invalid("bookingRules", "bookingRules must be an object.");
  }

  const next: LocationConfig = {
    location: current.location,
    areas: areas ?? current.areas,
    tables: tables ?? current.tables,
    combinations: combinations ?? current.combinations,
    servicePeriods: servicePeriods ?? current.servicePeriods,
    turnTimeRules: turnTimeRules ?? current.turnTimeRules,
    bookingRules: { ...current.bookingRules, ...(body.bookingRules ?? {}), locationId },
    paymentRules: paymentRules ?? current.paymentRules,
  };
  const errors = validateConfig(next);
  if (hasErrors(errors)) throw validationError(errors, `Please fix: ${Object.values(errors)[0]}`);

  // Tables / combinations that are going away must not carry future locks, visits or holds.
  const activeTableIds = new Set(next.tables.filter((t) => t.active).map((t) => t.id));
  const activeComboIds = new Set(next.combinations.filter((c) => c.active).map((c) => c.id));
  const nowMsValue = ms(now);
  const blocked: { type: "table" | "combination"; id: ID; name: string; reservations: { id: ID; code: string; startsAt: ISODateTime }[]; reason: string }[] = [];
  const resRef = (id: ID) => {
    const r = s.reservations.find((x) => x.id === id);
    return { id, code: r?.code ?? id, startsAt: r?.startsAt ?? now };
  };
  for (const t of current.tables) {
    if (activeTableIds.has(t.id) || !t.active) continue;
    const locks = s.reservationTables.filter((l) => l.tableId === t.id && ms(l.endsAt) > nowMsValue);
    const seated = s.visits.some((v) => v.status === "seated" && v.tableIds.includes(t.id));
    const held = s.holds.some((h) => h.tableId === t.id && !h.releasedAt && ms(h.endsAt) > nowMsValue);
    if (locks.length || seated || held) {
      blocked.push({
        type: "table",
        id: t.id,
        name: t.name,
        reservations: [...new Set(locks.map((l) => l.reservationId))].map(resRef),
        reason: locks.length ? "has upcoming reservations" : seated ? "has a party seated" : "has an active hold",
      });
    }
  }
  for (const c of current.combinations) {
    if (activeComboIds.has(c.id) || !c.active) continue;
    const locks = s.reservationTables.filter((l) => l.combinationId === c.id && ms(l.endsAt) > nowMsValue);
    if (locks.length) {
      blocked.push({
        type: "combination",
        id: c.id,
        name: c.name,
        reservations: [...new Set(locks.map((l) => l.reservationId))].map(resRef),
        reason: "has upcoming reservations",
      });
    }
  }
  if (blocked.length) {
    const first = blocked[0];
    throw new DomainError(
      "CONFLICT",
      `${first.type === "table" ? "Table" : "Combination"} ${first.name} ${first.reason}${first.reservations.length ? ` (${first.reservations.map((r) => r.code).join(", ")})` : ""}. Move or cancel them first.`,
      { blocked },
    );
  }

  // ---- write ----
  const replace = <T extends { locationId: ID }>(all: T[], rows: T[] | null): T[] =>
    rows ? [...all.filter((r) => r.locationId !== locationId), ...rows] : all;
  s.areas = replace(s.areas, areas);
  s.tables = replace(s.tables, tables);
  s.combinations = replace(s.combinations, combinations);
  s.servicePeriods = replace(s.servicePeriods, servicePeriods);
  s.turnTimeRules = replace(s.turnTimeRules, turnTimeRules);
  s.paymentRules = replace(s.paymentRules, paymentRules);
  if (body.bookingRules) s.bookingRules = [...s.bookingRules.filter((b) => b.locationId !== locationId), next.bookingRules];
  const changed = (["areas", "tables", "combinations", "servicePeriods", "turnTimeRules", "bookingRules", "paymentRules"] as const).filter(
    (k) => body[k] !== undefined,
  );
  audit(s, {
    locationId,
    actor: "staff",
    role,
    action: "config.save",
    entityType: "location",
    entityId: locationId,
    summary: `Saved settings for ${current.location.name}: ${changed.join(", ") || "no changes"}`,
  });
  bump(s);
  return getConfig(s, locationId);
}

// --------------------------------------------------------------------- demo

/** POST /api/demo/clock */
export function setDemoClock(s: Store, body: DemoClockBody): DemoClock {
  if (!body || typeof body !== "object") throw invalid("body", "Send setTo, advanceMin or useRealTime.");
  let summary: string;
  if (body.useRealTime === true) {
    s.clock = { offsetMs: 0, isReal: true };
    summary = "Demo clock: using real time";
  } else if (body.setTo !== undefined) {
    if (!isIsoDateTime(body.setTo)) throw invalid("setTo", "setTo must be an ISO date-time.");
    s.clock = { offsetMs: ms(body.setTo) - s.realNow(), isReal: false };
    const zone = s.locations[0]?.timeZone;
    summary = `Demo clock set to ${zone ? formatDateTime(body.setTo, zone) : body.setTo}`;
  } else if (body.advanceMin !== undefined) {
    const m = body.advanceMin;
    if (typeof m !== "number" || !Number.isFinite(m) || m === 0 || Math.abs(m) > 60 * 24 * 60) {
      throw invalid("advanceMin", "advanceMin must be a number of minutes (not 0, at most 60 days).");
    }
    s.clock = { offsetMs: s.clock.offsetMs + m * MINUTE_MS, isReal: false };
    summary = `Demo clock ${m > 0 ? "advanced" : "moved back"} ${Math.abs(m)} min`;
  } else {
    throw invalid("body", "Send setTo, advanceMin or useRealTime.");
  }
  audit(s, { locationId: null, actor: "staff", action: "demo.clock", entityType: "clock", entityId: null, summary });
  bump(s);
  return demoClock(s);
}

/** POST /api/demo/reset: restore the seed and the default demo clock. */
export function resetDemo(s: Store): { version: number; clock: DemoClock } {
  resetStore(s);
  return { version: s.version, clock: demoClock(s) };
}

export { defaultDemoNow };
