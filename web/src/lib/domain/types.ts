/**
 * Domain contract for Phase 1 (mock data, in-memory store).
 * Pure types only. Names follow docs/build/BOSS_PLAN.md section 2.
 */

export type ID = string; // prefixed: loc_, area_, tbl_, combo_, sp_, res_, wl_, vis_, gst_, hold_, msg_, alert_, aud_
export type ISODateTime = string; // UTC instant, e.g. "2026-12-11T23:30:00.000Z"
export type LocalDate = string; // "YYYY-MM-DD" in the location time zone
export type LocalTime = string; // "HH:mm" in the location time zone
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday

export type StaffRole = "owner" | "manager" | "host"; // placeholder only, no auth

export interface Organization {
  id: ID;
  name: string;
  isMock: boolean;
}

export interface Location {
  id: ID;
  organizationId: ID;
  name: string;
  isMock: boolean;
  active: boolean;
  address: string;
  phone: string;
  timeZone: string; // IANA
  currency: "USD";
  squareLocationId: string | null; // placeholder "MOCK-..."
  blurb?: string;
}

export interface Area {
  id: ID;
  locationId: ID;
  name: string;
  sortOrder: number;
}

export interface Table {
  id: ID;
  locationId: ID;
  areaId: ID;
  name: string; // "T1"
  minSeats: number;
  maxSeats: number;
  combinable: boolean;
  onlineBookable: boolean;
  active: boolean;
  priority: number; // lower = preferred
  shape: "square" | "round" | "rect";
  x: number; // floor grid units (100 x 60 canvas)
  y: number;
  w: number;
  h: number;
}

export interface TableCombination {
  id: ID;
  locationId: ID;
  name: string;
  tableIds: ID[];
  minSeats: number;
  maxSeats: number;
  onlineBookable: boolean;
  priority: number;
  active: boolean;
}

export interface ServicePeriod {
  id: ID;
  locationId: ID;
  name: string; // "Dinner"
  weekdays: Weekday[];
  opensAt: LocalTime;
  closesAt: LocalTime;
  firstSeating: LocalTime;
  lastSeating: LocalTime;
  slotIntervalMin: number; // 15
  maxCoversPerSlot: number | null; // pacing (covers starting in one slot)
  maxPartiesPerSlot: number | null;
  active: boolean;
}

export interface TurnTimeRule {
  id: ID;
  locationId: ID;
  minParty: number;
  maxParty: number;
  minutes: number;
}

export interface BookingRules {
  locationId: ID;
  bookingWindowDays: number;
  minPartySize: number;
  maxOnlinePartySize: number;
  sameDayCutoffMin: number; // online slots must start >= now + cutoff
  bufferMin: number; // reset time added after each turn
  holdReleaseMin: number; // release held tables T-X before the hold starts
  lateAlertMin: number;
  noShowGraceMin: number;
  overTurnAlertMin: number;
  conflictLookaheadMin: number;
  waitlistNotifyGraceMin: number;
  /** Arrived but not seated for this long: "Nguyen · 2 · waiting 15 min. T3 is ready." Default 10. */
  arrivedWaitAlertMin: number;
  /** A walk-in within this many minutes of a full turn is offered "Seat at T6 · finish by 8:00". Default 15. */
  nearFitMin: number;
}

export type PaymentKind = "none" | "card_hold" | "deposit";

export interface PaymentRule {
  id: ID;
  locationId: ID;
  name: string;
  kind: PaymentKind;
  minParty: number;
  maxParty: number | null; // first matching ACTIVE rule by sortOrder wins
  weekdays: Weekday[] | null;
  amountPerGuestCents: number; // no-show fee (card_hold) or deposit (deposit)
  cancelWindowHours: number;
  policyVersion: string;
  active: boolean;
  sortOrder: number;
}

/** Shared across locations (no locationId). */
export interface Guest {
  id: ID;
  firstName: string;
  lastName: string;
  /** Normalised: "+15550100142" (see validation.normalizePhone). "" when unknown. */
  phone: string;
  email: string | null;
  tags: string[]; // 'VIP' | 'Regular' | 'Allergy: shellfish' | free text
  notes: string;
  smsConsent: boolean;
  smsConsentAt: ISODateTime | null;
  noShowCount: number;
  visitCount: number;
  createdAt: ISODateTime;
}

export type ReservationStatus =
  | "booked"
  | "confirmed"
  | "arrived"
  | "seated"
  | "finished"
  | "cancelled"
  | "no_show";
export type ReservationSource = "online" | "phone" | "walk_in" | "staff";
export type Occasion =
  | "none"
  | "birthday"
  | "anniversary"
  | "date"
  | "business"
  | "celebration"
  | "other";

export interface PolicyConsent {
  policyVersion: string;
  text: string;
  agreedAt: ISODateTime;
  ip: string | null;
}

export type MockPaymentStatus =
  | "none"
  | "card_saved"
  | "deposit_paid"
  | "released"
  | "refunded"
  | "fee_charged"
  | "forfeited";

/** MOCK payment record. NEVER real card data. */
export interface MockPayment {
  kind: PaymentKind;
  status: MockPaymentStatus;
  /** card_hold: the fee that could be / was charged. deposit: the deposit amount. */
  amountCents: number;
  cardLabel: string | null; // "Test card •••• 1111"
  mockRef: string | null; // "MOCK-SQ-..."
  /** Copied from the payment rule at booking time so later rule edits do not change the deal. */
  amountPerGuestCents: number;
  cancelWindowHours: number;
  /** Guest cancelled inside the window: staff must charge or waive (actions charge_fee / waive_fee). */
  feePending: boolean;
}

export interface Reservation {
  id: ID;
  locationId: ID;
  guestId: ID;
  code: string; // short human code "SHJ-4F7K"
  manageToken: string; // unguessable; used by /r/[token]
  date: LocalDate;
  startsAt: ISODateTime;
  endsAt: ISODateTime;
  durationMin: number;
  partySize: number;
  /** Tables assigned (kept after the lock is released, for history). */
  tableIds: ID[];
  combinationId: ID | null;
  status: ReservationStatus;
  /** Status before the last cancel / no-show / arrive (used by undo). */
  previousStatus: ReservationStatus | null;
  source: ReservationSource;
  occasion: Occasion;
  dietary: string;
  notes: string;
  staffNotes: string;
  smsConsent: boolean;
  policyConsent: PolicyConsent | null;
  payment: MockPayment;
  idempotencyKey: string | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  arrivedAt: ISODateTime | null;
  seatedAt: ISODateTime | null;
  finishedAt: ISODateTime | null;
  cancelledAt: ISODateTime | null;
  cancelledBy: "guest" | "staff" | "system" | null;
}

/** The lock: one row per table. Removed on cancel / no-show / finish. */
export interface ReservationTable {
  id: ID;
  locationId: ID;
  reservationId: ID;
  tableId: ID;
  combinationId: ID | null;
  startsAt: ISODateTime;
  endsAt: ISODateTime;
}

export type WaitlistStatus = "waiting" | "notified" | "seated" | "left";
export type WaitlistLeftReason = "guest_cancelled" | "walked_away" | "no_response" | "removed";

export interface WaitlistEntry {
  id: ID;
  locationId: ID;
  guestId: ID | null;
  token: string; // for /w/[token]
  name: string;
  phone: string | null;
  partySize: number;
  notes: string;
  smsConsent: boolean;
  status: WaitlistStatus;
  leftReason: WaitlistLeftReason | null;
  quotedMinLow: number;
  quotedMinHigh: number;
  quotedAt: ISODateTime;
  joinedAt: ISODateTime;
  notifiedAt: ISODateTime | null;
  seatedAt: ISODateTime | null;
  leftAt: ISODateTime | null;
  visitId: ID | null;
  /** True when the stored quote was capped (see WaitQuote.capped). Optional. */
  quoteCapped?: boolean;
}

export type VisitStatus = "seated" | "finished";

/** A party physically at table(s). */
export interface Visit {
  id: ID;
  locationId: ID;
  tableIds: ID[];
  guestId: ID | null;
  reservationId: ID | null;
  waitlistEntryId: ID | null;
  source: "reservation" | "waitlist" | "walk_in";
  /** Display name for parties without a guest record (walk-ins). */
  name: string;
  partySize: number;
  status: VisitStatus;
  seatedAt: ISODateTime;
  expectedEndAt: ISODateTime;
  finishedAt: ISODateTime | null;
}

export type TableLiveStatus = "open" | "reserved_soon" | "seated" | "over_time" | "held" | "inactive";

/** Derived, never stored: deriveTableStates(cfg, state, now). */
export interface TableState {
  tableId: ID;
  status: TableLiveStatus;
  visitId: ID | null;
  minutesRemaining: number | null; // negative when over time
  nextReservationId: ID | null;
  nextReservationAt: ISODateTime | null;
  /** Start of the next lock / hold on this table after now. null = nothing else today. */
  freeUntil: ISODateTime | null;
  /** What starts at freeUntil: a booking or a hold ("Open until 8:00 · held after"). */
  freeUntilKind?: "reservation" | "hold" | null;
  holdId: ID | null;
}

/** Table kept offline (VIP / large party), auto-released T-X by the rule engine. */
export interface TableHold {
  id: ID;
  locationId: ID;
  tableId: ID;
  reason: string;
  startsAt: ISODateTime;
  endsAt: ISODateTime;
  releasedAt: ISODateTime | null;
  releasedBy: "system" | "staff" | null;
}

export type OutboxChannel = "sms" | "email";
export type OutboxKind =
  | "booking_confirmation"
  | "booking_cancelled"
  | "booking_updated"
  | "reminder"
  | "waitlist_joined"
  | "waitlist_table_ready"
  | "waitlist_cancelled"
  | "running_late_check"
  | "no_show_notice";

/** MOCK: never sent anywhere. */
export interface OutboxMessage {
  id: ID;
  locationId: ID;
  channel: OutboxChannel;
  kind: OutboxKind;
  to: string;
  subject: string | null;
  body: string;
  status: "mock_sent" | "skipped_no_consent";
  createdAt: ISODateTime;
  reservationId: ID | null;
  waitlistEntryId: ID | null;
  guestId: ID | null;
}

export type AlertKind =
  | "late_arrival"
  | "no_show_prompt"
  | "over_turn"
  | "upcoming_conflict"
  | "hold_released"
  | "waitlist_no_response"
  /** Arrived and not seated for arrivedWaitAlertMin. */
  | "guest_waiting"
  /** VIP or allergy arriving within 30 min. */
  | "heads_up"
  /** A table that is free now fits a waiting party for the full turn. */
  | "waitlist_fit";

export interface Alert {
  id: ID;
  locationId: ID;
  key: string; // dedupe key, e.g. "late_arrival:res_123"
  kind: AlertKind;
  severity: "info" | "warning" | "critical";
  title: string;
  body: string;
  reservationId: ID | null;
  visitId: ID | null;
  tableId: ID | null;
  waitlistEntryId: ID | null;
  status: "active" | "resolved" | "dismissed";
  createdAt: ISODateTime;
  resolvedAt: ISODateTime | null;
}

export type RuleEffect =
  | { type: "raise_alert"; alert: Omit<Alert, "id" | "status" | "createdAt" | "resolvedAt"> }
  | { type: "resolve_alert"; key: string }
  | { type: "release_hold"; holdId: ID }
  | { type: "queue_message"; message: Omit<OutboxMessage, "id" | "createdAt" | "status">; key: string };

export interface AuditEntry {
  id: ID;
  locationId: ID | null;
  at: ISODateTime;
  actor: "guest" | "staff" | "system";
  role: StaffRole | null;
  action: string; // "reservation.seat"
  entityType: string;
  entityId: ID | null;
  summary: string;
}

export interface DemoClock {
  offsetMs: number;
  isReal: boolean;
  now: ISODateTime;
}

// ---------------------------------------------------------------- engine I/O

export type SlotReason = null | "past" | "cutoff" | "pacing" | "no_table" | "outside_window" | "closed";

export interface SlotOption {
  startsAt: ISODateTime;
  localTime: LocalTime;
  label: string; // "7:30 PM"
  servicePeriodId: ID;
  /** Name of the service period ("Dinner"). Added at Checkpoint 2 so guest chips can be grouped without guessing. */
  servicePeriodName: string;
  durationMin: number;
  available: boolean;
  reason: SlotReason;
}

export interface AvailabilityResult {
  locationId: ID;
  date: LocalDate;
  partySize: number;
  callUs: boolean; // party > maxOnlinePartySize (online only)
  closed: boolean;
  slots: SlotOption[];
  /** Next days with openings when this date has none (available slots only). */
  alternatives: { date: LocalDate; slots: SlotOption[] }[];
  paymentRule: PaymentRule | null;
  policyText: string | null; // exact consent wording to display + store
}

export interface ScoreBreakdown {
  waste: number;
  combo: number;
  priority: number;
  bigKeep: number;
  fragmentation: number;
  area: number;
}

export interface TableCandidate {
  tableIds: ID[];
  combinationId: ID | null;
  label: string; // "T5" or "T5 + T6"
  minSeats: number;
  maxSeats: number;
  score: number;
  breakdown: ScoreBreakdown;
  /** Start of the next lock / hold / visit on any member table. null = free for the rest of the day. */
  freeUntil: ISODateTime | null;
  fitsFullTurn: boolean;
  minutesAvailable: number | null; // null = unlimited
  reasons: string[]; // human text: "Exact fit", "Free until 8:00 PM"
  /** 0 exact-fit single, 1 exact-fit combination, 2 looser fit. */
  tier: 0 | 1 | 2;
  /** True when these are the tables already assigned to the reservation being seated / moved. */
  assigned: boolean;
}

export interface WaitQuote {
  partySize: number;
  partiesAhead: number;
  minLow: number;
  minHigh: number;
  estimatedSeatAt: ISODateTime | null;
  basis: string;
  canSeatNow: boolean;
  /** No table or combination can ever fit this party size. */
  noFit: boolean;
  /**
   * True when the real estimate was beyond the quote cap (QUOTE_MAX_MIN = 120,
   * or the end of today's service, whichever is sooner). minLow / minHigh /
   * estimatedSeatAt are then clamped to the cap. Absent when not capped.
   */
  capped?: boolean;
  /** Why the quote was capped: "max" (over QUOTE_MAX_MIN) or "end_of_service" (past today's last seating). */
  capReason?: "max" | "end_of_service";
}

export interface LocationConfig {
  location: Location;
  areas: Area[];
  tables: Table[];
  combinations: TableCombination[];
  servicePeriods: ServicePeriod[];
  turnTimeRules: TurnTimeRule[];
  bookingRules: BookingRules;
  paymentRules: PaymentRule[];
}

/** The operational rows the pure engine reads. A StaffSnapshot satisfies this. */
export interface EngineState {
  reservations: Reservation[];
  reservationTables: ReservationTable[];
  visits: Visit[];
  holds: TableHold[];
  waitlist: WaitlistEntry[];
}

/** GET /api/state */
export interface StaffSnapshot extends EngineState {
  version: number;
  clock: DemoClock;
  organization: Organization;
  locations: Location[];
  config: LocationConfig;
  today: LocalDate;
  guests: Guest[];
  tableStates: TableState[];
  alerts: Alert[];
  outbox: OutboxMessage[];
  audit: AuditEntry[];
}

// ------------------------------------------------------------- public views

export interface PublicHours {
  name: string;
  weekdays: Weekday[];
  opensAt: LocalTime;
  closesAt: LocalTime;
  firstSeating: LocalTime;
  lastSeating: LocalTime;
}

export interface PublicLocation {
  id: ID;
  name: string;
  isMock: boolean;
  address: string;
  phone: string;
  timeZone: string;
  blurb: string;
  hours: PublicHours[];
  hoursSummary: string[]; // ["Dinner: Every day 5:00 PM – 11:00 PM", ...]
  minPartySize: number;
  maxOnlinePartySize: number;
  bookingWindowDays: number;
  /** Today's calendar date at the location (demo clock). */
  today: LocalDate;
  /** Last bookable calendar date. */
  lastBookableDate: LocalDate;
}

export interface PublicReservation {
  code: string;
  manageToken: string;
  status: ReservationStatus;
  date: LocalDate;
  startsAt: ISODateTime;
  endsAt: ISODateTime;
  durationMin: number;
  partySize: number;
  occasion: Occasion;
  dietary: string;
  notes: string;
  smsConsent: boolean;
  guest: { firstName: string; lastName: string; phone: string; email: string | null };
  location: { id: ID; name: string; address: string; phone: string; timeZone: string; isMock: boolean };
  payment: MockPayment;
  policyText: string | null;
  policyVersion: string | null;
  /** True when cancelling now costs nothing. */
  canCancelFree: boolean;
  /** Last instant for a free cancellation; null when there is no fee/deposit. */
  freeCancelUntil: ISODateTime | null;
  /** Guest may still change or cancel (status booked/confirmed and not started). */
  canModify: boolean;
  /**
   * The table is held until this instant (startsAt + the location's no-show
   * grace minutes). Optional: older servers omit it.
   */
  holdUntil?: ISODateTime;
  createdAt: ISODateTime;
  cancelledAt: ISODateTime | null;
}

export interface PublicWaitlistStatus {
  status: WaitlistStatus;
  /** Why the entry left the list (status "left"); null otherwise. Added at Checkpoint 1 for the /w copy variants. */
  leftReason: WaitlistLeftReason | null;
  name: string;
  partySize: number;
  partiesAhead: number;
  minLow: number;
  minHigh: number;
  estimatedSeatAt: ISODateTime | null;
  quotedMinLow: number;
  quotedMinHigh: number;
  location: { id: ID; name: string; address: string; phone: string; timeZone: string; isMock: boolean };
  joinedAt: ISODateTime;
  notifiedAt: ISODateTime | null;
  /** Minutes the guest has to come back after "table ready". */
  notifyGraceMin: number;
  /** True when the guest left a mobile number AND agreed to texts (the number itself is never exposed). */
  hasPhone: boolean;
  /** True when the live estimate (minLow / minHigh) is capped (see WaitQuote.capped). Optional. */
  capped?: boolean;
}

export interface CancellationOutcome {
  insideWindow: boolean;
  /** What happened to the mock payment. */
  paymentStatus: MockPaymentStatus;
  /** Money kept / charged (cents). 0 when free. */
  feeCents: number;
  /** Money given back (deposit refund) in cents. */
  refundCents: number;
  /** Inside the window and waiting for staff to charge or waive. */
  feePending: boolean;
  message: string;
}

export interface GuestProfile {
  guest: Guest;
  reservations: (Reservation & { locationName: string; tableLabel: string })[];
  visits: (Visit & { locationName: string })[];
  waitlist: (WaitlistEntry & { locationName: string })[];
}

// ----------------------------------------------------------- request bodies

export interface GuestInput {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string | null;
}

/** POST /api/public/reservations */
export interface PublicCreateReservationBody {
  idempotencyKey: string;
  locationId: ID;
  startsAt: ISODateTime;
  partySize: number;
  guest: GuestInput;
  occasion?: Occasion;
  dietary?: string;
  notes?: string;
  smsConsent: boolean;
  policyAgreed: boolean;
  mockPayment?: { useTestCard: true };
}

/** PATCH /api/public/reservations/[token] */
export interface PublicModifyReservationBody {
  startsAt?: ISODateTime;
  partySize?: number;
  notes?: string;
  dietary?: string;
  occasion?: Occasion;
}

/** POST /api/reservations */
export interface StaffCreateReservationBody {
  idempotencyKey?: string;
  locationId: ID;
  startsAt: ISODateTime;
  partySize: number;
  /** Either an existing guest ... */
  guestId?: ID;
  /** ... or contact details (found or created by phone). */
  guest?: GuestInput;
  source?: "phone" | "staff";
  occasion?: Occasion;
  dietary?: string;
  notes?: string;
  staffNotes?: string;
  smsConsent?: boolean;
  /** Force specific tables (must be free). Default: best-scoring candidate. */
  tableIds?: ID[];
  /** Ignore the per-slot pacing caps (host decision). */
  overridePacing?: boolean;
  role?: StaffRole;
}

export type ReservationAction =
  | "confirm"
  | "arrive"
  | "seat"
  | "move"
  | "finish"
  | "no_show"
  | "cancel"
  | "undo"
  | "update"
  | "charge_fee"
  | "waive_fee"
  /** S7: the host told the kitchen about this party's allergy; recorded in the history only. */
  | "kitchen_told";

export interface ReservationPatch {
  startsAt?: ISODateTime;
  partySize?: number;
  notes?: string;
  staffNotes?: string;
  dietary?: string;
  occasion?: Occasion;
  overridePacing?: boolean;
  /**
   * Staff only (X2): when no table or combination fits the new size / time, save the change
   * anyway with NO table; the host picks one at the stand (seat mode allows any free tables).
   */
  withoutTable?: boolean;
}

/** PATCH /api/reservations/[id] */
export interface ReservationActionBody {
  action: ReservationAction;
  tableIds?: ID[];
  chargeFee?: boolean;
  /** seat: accept a table that is free now but needed before the full turn ends. */
  allowShort?: boolean;
  patch?: ReservationPatch;
  role?: StaffRole;
}

/** POST /api/walkins */
export interface WalkInBody {
  locationId: ID;
  partySize: number;
  tableIds: ID[];
  name?: string;
  guestId?: ID;
  allowShort?: boolean;
  role?: StaffRole;
}

/** PATCH /api/visits/[id] */
export interface VisitActionBody {
  /** unseat: undo a walk-in seat. reopen: undo "Clear table" (within 15 min). */
  action: "finish" | "move" | "extend" | "unseat" | "reopen";
  tableIds?: ID[];
  minutes?: number;
  /** move: accept a table that is needed before this party's expected end. */
  allowShort?: boolean;
  role?: StaffRole;
}

/** POST /api/waitlist */
export interface WaitlistAddBody {
  locationId: ID;
  name: string;
  phone?: string | null;
  partySize: number;
  notes?: string;
  smsConsent: boolean;
  /** Host override of the computed quote. */
  quotedMinLow?: number;
  quotedMinHigh?: number;
  role?: StaffRole;
}

export interface WaitlistPatch {
  name?: string;
  phone?: string | null;
  partySize?: number;
  notes?: string;
  smsConsent?: boolean;
  quotedMinLow?: number;
  quotedMinHigh?: number;
}

/** PATCH /api/waitlist/[id] */
export interface WaitlistActionBody {
  action: "notify" | "seat" | "leave" | "requeue" | "update";
  tableIds?: ID[];
  allowShort?: boolean;
  reason?: WaitlistLeftReason;
  patch?: WaitlistPatch;
  role?: StaffRole;
}

/** PATCH /api/guests/[id] */
export interface GuestPatch {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string | null;
  tags?: string[];
  notes?: string;
  smsConsent?: boolean;
}

/** POST /api/holds */
export interface HoldCreateBody {
  locationId: ID;
  tableId: ID;
  reason: string;
  startsAt: ISODateTime;
  endsAt: ISODateTime;
  role?: StaffRole;
}
export interface HoldActionBody {
  action: "release";
  role?: StaffRole;
}
export interface AlertActionBody {
  action: "dismiss" | "resolve";
  role?: StaffRole;
}

/** POST /api/locations */
export interface LocationCreateBody {
  name: string;
  address?: string;
  phone?: string;
  timeZone?: string;
  blurb?: string;
  role?: StaffRole;
}
/** PATCH /api/locations/[id] */
export interface LocationPatch {
  name?: string;
  address?: string;
  phone?: string;
  timeZone?: string;
  active?: boolean;
  blurb?: string;
  squareLocationId?: string | null;
}

/** New rows may omit `id` (or use an id starting with "new"); the server assigns one. */
export type Draft<T extends { id: ID; locationId: ID }> = Omit<T, "id" | "locationId"> & {
  id?: ID;
  locationId?: ID;
};

/** PUT /api/locations/[id]/config: every key is optional; a present key REPLACES that whole section. */
export interface ConfigUpdateBody {
  areas?: Draft<Area>[];
  tables?: Draft<Table>[];
  combinations?: Draft<TableCombination>[];
  servicePeriods?: Draft<ServicePeriod>[];
  turnTimeRules?: Draft<TurnTimeRule>[];
  bookingRules?: Partial<Omit<BookingRules, "locationId">>;
  paymentRules?: Draft<PaymentRule>[];
  role?: StaffRole;
}

/** POST /api/demo/clock */
export interface DemoClockBody {
  setTo?: ISODateTime;
  advanceMin?: number;
  useRealTime?: true;
}

/** POST /api/ops/apply */
export interface OpsApplyBody {
  locationId: ID;
  effects: RuleEffect[];
}
export interface OpsApplyResult {
  applied: number;
  skipped: number;
  version: number;
}

export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "SLOT_TAKEN"
  | "INVALID_TRANSITION"
  | "TABLE_UNAVAILABLE"
  | "CONFLICT"
  /** 409: the idempotency key was already used with a different request. */
  | "IDEMPOTENCY_CONFLICT"
  /** 405: the route does not support this HTTP method. */
  | "METHOD_NOT_ALLOWED"
  | "INTERNAL";

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string; details?: unknown };
}

/** details of a SLOT_TAKEN error */
export interface SlotTakenDetails {
  reason: SlotReason | "not_a_slot";
  /** Nearest open times on the same date. */
  alternatives: SlotOption[];
  /** Following dates with openings (when the same date has none). */
  otherDates: { date: LocalDate; slots: SlotOption[] }[];
}

/** details of a TABLE_UNAVAILABLE error */
export interface TableUnavailableDetails {
  tableIds: ID[];
  /**
   * "occupied" = someone is there / locked right now; "short" = free now but needed before the turn ends;
   * "party_too_large" = the tables (or every table and combination) seat fewer than the party.
   */
  reason: "occupied" | "short" | "inactive" | "party_too_large";
  /** With "party_too_large": the most seats available (chosen tables, or the largest unit at the location). */
  maxSeats?: number;
  /** With "party_too_large": the party size that did not fit. */
  partySize?: number;
  freeUntil: ISODateTime | null;
  minutesAvailable: number | null;
  /** Pass allowShort: true to seat anyway (only when reason is "short"). */
  canAllowShort: boolean;
}

export type FieldErrors = Record<string, string>;
