# BOSS PLAN — Phase 1 (clickable app, mock data, one mock location)

Owner of this file: **Boss**. Source of truth for the build: `docs/PLAN.md` (what) + this file (how).
If this file and a task spec disagree, this file wins; if the real code in `web/src/lib/**` and this
file disagree after the core agents finish, **the code wins** and the difference goes in the report.

## 0. Scope and non-goals

Phase 1 of PLAN.md §5, adjusted by the owner's latest instruction:

- A **usable, clickable** app: guest booking, host dashboard, waitlist/walk-ins, admin settings, demo/ops tools.
- **One mock location first** ("Shijiri Demo", clearly labelled mock). The location picker (guest) and
  location switcher (staff) are still present, every operational record carries `locationId`, and
  Admin can add a second location to prove the model.
- **Nothing permanent**: no database, no Supabase, no Square, no Twilio/Postmark, no auth. State is an
  in-memory server store (singleton on `globalThis`), reset from seed on demand and lost on restart.
- Payments = clearly labelled **MOCK "Square card hold"** (button "Use test card •••• 1111"; never a
  card-number input). Notifications = **mock outbox** rows visible in the UI.
- Design: Apple-like simplicity (HIG spirit, no Apple branding). WCAG 2.1 AA.
- Deviation from PLAN §2: no shadcn/ui in Phase 1; we hand-roll a small primitive set (§5) so the look is consistent and dependency-free.

Not in Phase 1: real locks in Postgres, re-optimiser/shuffling, learned turn times, experiences, "notify me",
overbooking, reports, real staff login (roles are a placeholder switch).

## 1. Architecture

```
web/                              Next.js (App Router) + TypeScript + Tailwind, src/ dir
  next.config.ts                  distDir = process.env.NEXT_DIST_DIR || '.next'
  vitest.config.ts                unit tests (node env for lib, jsdom for components), alias @ -> src
  e2e/                            Playwright smoke (feat-ops)
  README.md                       how to run (feat-ops)
  src/
    app/
      layout.tsx  globals.css  page.tsx (home: three big entry cards + demo link)  not-found.tsx  error.tsx
      design/page.tsx             primitive gallery (core-ui) — used by testers
      book/**                     guest booking flow (feat-guest)            GuestShell
      r/[token]/**                manage / cancel a reservation (feat-guest) GuestShell
      w/[token]/**                live waitlist status page (feat-waitlist)  GuestShell
      host/**                     host dashboard (feat-host)                 StaffShell
      admin/**                    settings (feat-admin)                      StaffShell
      ops/**                      demo controls, outbox, alerts log (feat-ops) StaffShell
      api/**                      route handlers (core-domain), except api/ops/** (feat-ops)
    components/
      ui/**                       design-system primitives (core-ui)
      shell/**                    StaffShell, GuestShell, MockRibbon, nav (core-ui)
                                  shell/LocationSwitcherConnected.tsx (stub by core-ui, then core-domain)
    lib/
      ui/**                       cn(), useMediaQuery, focus helpers (core-ui)
      domain/**                   PURE, framework-free TS: types, time, availability, scoring, waitlist quote,
                                  payment policy, status derivation, validation (core-domain) + vitest tests
      server/**                   in-memory store, seed, commands (mutations), http helpers (core-domain)
      client/**                   typed fetch client, polling hooks, actions, location selection (core-domain)
    features/
      booking/**                  feat-guest
      host/**                     feat-host
      waitlist/**  guests/**      feat-waitlist
      admin/**                    feat-admin
      ops/**                      feat-ops (pure rule engine in features/ops/engine/**)
```

Data flow: `page (client component) -> lib/client hook -> /api route handler -> lib/server/commands ->
store (globalThis) -> lib/domain pure functions`. Clients poll every ~3 s (`version` counter; unchanged = 304)
and refetch immediately after their own mutation. Host tablet and laptop therefore see the same data.

**Time**: instants are ISO-8601 UTC strings; calendar days are `YYYY-MM-DD` in the location's IANA zone;
service-period clock times are `HH:mm` local. All "now" reads go through the **demo clock**
(`store.clock.offsetMs`; `now = Date.now() + offsetMs`), never `Date.now()` directly in domain/server code.
Pure functions take `now` as a parameter. Time-zone math uses `Intl.DateTimeFormat` only (no date library).

**Atomic booking**: `commands.createReservation()` is one synchronous function (no `await` between the
availability re-check and the write), so Node's single thread is the critical section. It checks the
`idempotencyKey` map first (same key => same reservation returned, no second write), re-runs candidate
search + pacing, writes `Reservation` + `ReservationTable` locks, outbox row, audit row, bumps `version`.
If the slot is gone: HTTP 409 `{ error: { code: 'SLOT_TAKEN', alternatives } }`.

**Table assignment** (research 10 §1–2): tables are assigned concretely at booking time (the lock). Candidates =
single tables ∪ predefined combinations that satisfy the hard constraints; lowest score wins; top 3 returned
to the host UI. No lazy assignment / re-optimiser in Phase 1.

### Integration slots (how parallel agents fit together without touching each other's files)

core-ui creates **stub** files at these paths with the exact export names and prop types; the owning
agent later replaces the body. Consumers import from the barrel only.

| Import | Exports (props) | Owner | Rendered by |
|---|---|---|---|
| `@/components/shell/LocationSwitcherConnected` | `LocationSwitcherConnected()` | core-domain | StaffShell nav bar |
| `@/features/waitlist` | `WaitlistPanel({ locationId })`, `WalkInButton({ locationId })`, `GuestProfileSheet({ guestId, open, onClose })`, `GuestTags({ guestId, max? })` | feat-waitlist | feat-host dashboard / detail sheet |
| `@/features/ops` | `AlertsCenter({ locationId })`, `DemoClockChip()`, `OpsTicker()` | feat-ops | `AlertsCenter` in host header (feat-host); `DemoClockChip` + `OpsTicker` in StaffShell (core-ui) |

Initial `layout.tsx` + placeholder `page.tsx` for `book`, `r/[token]`, `w/[token]`, `host`, `admin`, `ops` are
created by core-ui, then owned by the feature agent of that path.

## 2. Domain contract (`web/src/lib/domain/types.ts`)

core-domain implements these names exactly (may add fields; must not rename/remove without telling Boss).

```ts
export type ID = string;            // prefixed: loc_, area_, tbl_, combo_, sp_, res_, wl_, vis_, gst_, hold_, msg_, alert_, aud_
export type ISODateTime = string;   // UTC instant, e.g. "2026-12-11T23:30:00.000Z"
export type LocalDate = string;     // "YYYY-MM-DD" in location time zone
export type LocalTime = string;     // "HH:mm" in location time zone
export type Weekday = 0|1|2|3|4|5|6; // 0 = Sunday

export type StaffRole = 'owner' | 'manager' | 'host';      // placeholder only, no auth

export interface Organization { id: ID; name: string; isMock: boolean; }

export interface Location {
  id: ID; organizationId: ID; name: string; isMock: boolean; active: boolean;
  address: string; phone: string; timeZone: string;        // IANA
  currency: 'USD'; squareLocationId: string | null;        // placeholder "MOCK-…"
  blurb?: string;
}
export interface Area { id: ID; locationId: ID; name: string; sortOrder: number; }
export interface Table {
  id: ID; locationId: ID; areaId: ID; name: string;        // "T1"
  minSeats: number; maxSeats: number;
  combinable: boolean; onlineBookable: boolean; active: boolean;
  priority: number;                                         // lower = preferred
  shape: 'square' | 'round' | 'rect';
  x: number; y: number; w: number; h: number;              // floor grid units (100 x 60 canvas)
}
export interface TableCombination {
  id: ID; locationId: ID; name: string; tableIds: ID[];
  minSeats: number; maxSeats: number; onlineBookable: boolean; priority: number; active: boolean;
}
export interface ServicePeriod {
  id: ID; locationId: ID; name: string;                    // "Dinner"
  weekdays: Weekday[]; opensAt: LocalTime; closesAt: LocalTime;
  firstSeating: LocalTime; lastSeating: LocalTime;
  slotIntervalMin: number;                                 // 15
  maxCoversPerSlot: number | null;                         // pacing (covers starting in one slot)
  maxPartiesPerSlot: number | null;
  active: boolean;
}
export interface TurnTimeRule { id: ID; locationId: ID; minParty: number; maxParty: number; minutes: number; }
export interface BookingRules {
  locationId: ID; bookingWindowDays: number; minPartySize: number; maxOnlinePartySize: number;
  sameDayCutoffMin: number;                                // online slots must start >= now + cutoff
  bufferMin: number;                                       // reset time added after each turn
  holdReleaseMin: number;                                  // release held tables T-X before the hold starts
  lateAlertMin: number; noShowGraceMin: number; overTurnAlertMin: number; conflictLookaheadMin: number;
  waitlistNotifyGraceMin: number;
}
export type PaymentKind = 'none' | 'card_hold' | 'deposit';
export interface PaymentRule {
  id: ID; locationId: ID; name: string; kind: PaymentKind;
  minParty: number; maxParty: number | null;               // first matching ACTIVE rule by sortOrder wins
  weekdays: Weekday[] | null;
  amountPerGuestCents: number;                             // no-show fee (card_hold) or deposit (deposit)
  cancelWindowHours: number; policyVersion: string; active: boolean; sortOrder: number;
}

export interface Guest {                                    // shared across locations (no locationId)
  id: ID; firstName: string; lastName: string; phone: string; email: string | null;
  tags: string[];                                           // 'VIP' | 'Regular' | 'Allergy' | free text
  notes: string; smsConsent: boolean; smsConsentAt: ISODateTime | null;
  noShowCount: number; visitCount: number; createdAt: ISODateTime;
}

export type ReservationStatus = 'booked' | 'confirmed' | 'arrived' | 'seated' | 'finished' | 'cancelled' | 'no_show';
export type ReservationSource = 'online' | 'phone' | 'walk_in' | 'staff';
export type Occasion = 'none' | 'birthday' | 'anniversary' | 'date' | 'business' | 'celebration' | 'other';
export interface PolicyConsent { policyVersion: string; text: string; agreedAt: ISODateTime; ip: string | null; }
export interface MockPayment {                              // NEVER real card data
  kind: PaymentKind; status: 'none' | 'card_saved' | 'deposit_paid' | 'released' | 'refunded' | 'fee_charged' | 'forfeited';
  amountCents: number; cardLabel: string | null;            // "Test card •••• 1111"
  mockRef: string | null;                                   // "MOCK-SQ-…"
}
export interface Reservation {
  id: ID; locationId: ID; guestId: ID; code: string;        // short human code "SHJ-4F7K"
  manageToken: string;                                      // unguessable; used by /r/[token]
  date: LocalDate; startsAt: ISODateTime; endsAt: ISODateTime; durationMin: number;
  partySize: number; status: ReservationStatus; source: ReservationSource;
  occasion: Occasion; dietary: string; notes: string; staffNotes: string;
  smsConsent: boolean; policyConsent: PolicyConsent | null; payment: MockPayment;
  idempotencyKey: string | null;
  createdAt: ISODateTime; updatedAt: ISODateTime;
  arrivedAt: ISODateTime | null; seatedAt: ISODateTime | null; finishedAt: ISODateTime | null;
  cancelledAt: ISODateTime | null; cancelledBy: 'guest' | 'staff' | 'system' | null;
}
export interface ReservationTable {                         // the lock: one row per table
  id: ID; locationId: ID; reservationId: ID; tableId: ID; combinationId: ID | null;
  startsAt: ISODateTime; endsAt: ISODateTime;               // released (row removed) on cancel / no-show / finish
}

export type WaitlistStatus = 'waiting' | 'notified' | 'seated' | 'left';
export interface WaitlistEntry {
  id: ID; locationId: ID; guestId: ID | null; token: string;         // for /w/[token]
  name: string; phone: string | null; partySize: number; notes: string; smsConsent: boolean;
  status: WaitlistStatus; leftReason: 'guest_cancelled' | 'walked_away' | 'no_response' | 'removed' | null;
  quotedMinLow: number; quotedMinHigh: number; quotedAt: ISODateTime;
  joinedAt: ISODateTime; notifiedAt: ISODateTime | null; seatedAt: ISODateTime | null; leftAt: ISODateTime | null;
  visitId: ID | null;
}

export type VisitStatus = 'seated' | 'finished';
export interface Visit {                                    // a party physically at table(s)
  id: ID; locationId: ID; tableIds: ID[]; guestId: ID | null;
  reservationId: ID | null; waitlistEntryId: ID | null; source: 'reservation' | 'waitlist' | 'walk_in';
  partySize: number; status: VisitStatus;
  seatedAt: ISODateTime; expectedEndAt: ISODateTime; finishedAt: ISODateTime | null;
}
export type TableLiveStatus = 'open' | 'reserved_soon' | 'seated' | 'over_time' | 'held' | 'inactive';
export interface TableState {                               // derived, never stored: deriveTableStates(snapshot, now)
  tableId: ID; status: TableLiveStatus; visitId: ID | null;
  minutesRemaining: number | null;                          // negative when over time
  nextReservationId: ID | null; nextReservationAt: ISODateTime | null; freeUntil: ISODateTime | null;
  holdId: ID | null;
}
export interface TableHold {                                // table kept offline (VIP / large party), auto-released T-X
  id: ID; locationId: ID; tableId: ID; reason: string;
  startsAt: ISODateTime; endsAt: ISODateTime; releasedAt: ISODateTime | null; releasedBy: 'system' | 'staff' | null;
}

export type OutboxChannel = 'sms' | 'email';
export type OutboxKind = 'booking_confirmation' | 'booking_cancelled' | 'booking_updated' | 'reminder'
  | 'waitlist_joined' | 'waitlist_table_ready' | 'waitlist_cancelled' | 'running_late_check' | 'no_show_notice';
export interface OutboxMessage {                            // MOCK: never sent anywhere
  id: ID; locationId: ID; channel: OutboxChannel; kind: OutboxKind; to: string; subject: string | null; body: string;
  status: 'mock_sent' | 'skipped_no_consent'; createdAt: ISODateTime;
  reservationId: ID | null; waitlistEntryId: ID | null; guestId: ID | null;
}
export type AlertKind = 'late_arrival' | 'no_show_prompt' | 'over_turn' | 'upcoming_conflict' | 'hold_released' | 'waitlist_no_response';
export interface Alert {
  id: ID; locationId: ID; key: string;                      // dedupe key, e.g. "late_arrival:res_123" (RuleFiring)
  kind: AlertKind; severity: 'info' | 'warning' | 'critical'; title: string; body: string;
  reservationId: ID | null; visitId: ID | null; tableId: ID | null; waitlistEntryId: ID | null;
  status: 'active' | 'resolved' | 'dismissed'; createdAt: ISODateTime; resolvedAt: ISODateTime | null;
}
export type RuleEffect =
  | { type: 'raise_alert'; alert: Omit<Alert, 'id' | 'status' | 'createdAt' | 'resolvedAt'> }
  | { type: 'resolve_alert'; key: string }
  | { type: 'release_hold'; holdId: ID }
  | { type: 'queue_message'; message: Omit<OutboxMessage, 'id' | 'createdAt' | 'status'>; key: string };
export interface AuditEntry {
  id: ID; locationId: ID | null; at: ISODateTime; actor: 'guest' | 'staff' | 'system'; role: StaffRole | null;
  action: string;                                           // "reservation.seat"
  entityType: string; entityId: ID | null; summary: string;
}
export interface DemoClock { offsetMs: number; isReal: boolean; now: ISODateTime; }

// ---- engine I/O ----
export interface SlotOption {
  startsAt: ISODateTime; localTime: LocalTime; label: string;        // "7:30 PM"
  servicePeriodId: ID; durationMin: number; available: boolean;
  reason: null | 'past' | 'cutoff' | 'pacing' | 'no_table' | 'outside_window' | 'closed';
}
export interface AvailabilityResult {
  locationId: ID; date: LocalDate; partySize: number;
  callUs: boolean;                                                   // party > maxOnlinePartySize
  closed: boolean; slots: SlotOption[];
  alternatives: { date: LocalDate; slots: SlotOption[] }[];          // next days with openings when this date is full
  paymentRule: PaymentRule | null; policyText: string | null;        // exact consent wording to display + store
}
export interface TableCandidate {
  tableIds: ID[]; combinationId: ID | null; label: string;           // "T5" or "T5 + T6"
  minSeats: number; maxSeats: number; score: number;
  breakdown: { waste: number; combo: number; priority: number; bigKeep: number; fragmentation: number; area: number };
  freeUntil: ISODateTime | null; fitsFullTurn: boolean; minutesAvailable: number | null;
  reasons: string[];                                                  // human text: "Exact fit", "Free until 8:00 PM"
}
export interface WaitQuote { partySize: number; partiesAhead: number; minLow: number; minHigh: number;
  estimatedSeatAt: ISODateTime | null; basis: string; canSeatNow: boolean; }
export interface LocationConfig { location: Location; areas: Area[]; tables: Table[]; combinations: TableCombination[];
  servicePeriods: ServicePeriod[]; turnTimeRules: TurnTimeRule[]; bookingRules: BookingRules; paymentRules: PaymentRule[]; }
export interface StaffSnapshot {                                      // GET /api/state
  version: number; clock: DemoClock; organization: Organization; locations: Location[];
  config: LocationConfig; today: LocalDate;
  guests: Guest[]; reservations: Reservation[]; reservationTables: ReservationTable[];
  waitlist: WaitlistEntry[]; visits: Visit[]; holds: TableHold[]; tableStates: TableState[];
  alerts: Alert[]; outbox: OutboxMessage[]; audit: AuditEntry[];
}
```

Status rules (enforced in `lib/server/commands`, invalid transition => 409 `INVALID_TRANSITION`):
- Reservation: `booked -> confirmed -> arrived -> seated -> finished`; `booked|confirmed|arrived -> seated` allowed;
  `booked|confirmed|arrived -> cancelled`; `booked|confirmed -> no_show`; `no_show|cancelled -> booked` (undo, only if tables still free).
  Seating creates a `Visit` (expectedEndAt = now + turn time) and re-points the lock to the actual tables.
  Finishing ends the visit and releases the lock. Cancel/no-show release the lock and update `payment.status`
  (mock: inside cancel window or no-show => `fee_charged`/`forfeited` only after a staff confirm flag; otherwise `released`/`refunded`).
- Waitlist: `waiting -> notified -> seated`; `waiting -> seated`; `waiting|notified -> left`; `left -> waiting` (re-queue).
- "Late" is not a status; it is an active `late_arrival` alert.

Key pure functions (`lib/domain`): `getAvailability(cfg, state, {date, partySize, source, now})`,
`findCandidates(cfg, state, {partySize, startsAt, durationMin, source, ignoreReservationId?, allowShort?})`,
`scoreCandidate(...)`, `turnMinutes(rules, partySize)`, `quoteWait(cfg, state, {partySize, now})`,
`deriveTableStates(cfg, state, now)`, `matchPaymentRule(rules, partySize, date)`, `policyText(rule, location)`,
time helpers `zonedToUtc(date, time, tz)`, `utcToLocal(iso, tz)`, `localDateOf(iso, tz)`, `formatTime(iso, tz)`,
`addMinutes`, `weekdayOf`, `overlaps(aStart, aEnd, bStart, bEnd)`.

Scorer weights v1 (lower is better): `waste 10/seat`, `combo 25 per extra table`, `priority 1/rank`,
`bigKeep 8 per seat of oversize when table max >= 6 and party <= 4`, `fragmentation 1 per dead minute`
(gap before/after shorter than the shortest turn that fits the table, capped 120), `area 15` if preferred area mismatch.
Tiering per Tock: exact-fit single > exact-fit combo > looser fits falls out of the weights; add a test that proves it.

## 3. Mock-store API

All responses JSON. Errors: `{ error: { code, message, details? } }` with 400 (VALIDATION), 404 (NOT_FOUND),
409 (SLOT_TAKEN | INVALID_TRANSITION | TABLE_UNAVAILABLE | CONFLICT). Mutations bump `version`.
Staff endpoints are unauthenticated in Phase 1 (documented). **Public endpoints never return other guests' data,
staff notes, or the full guest list.**

Public (guest):
| Method + path | Purpose |
|---|---|
| GET `/api/public/locations` | active locations + hours summary + maxOnlinePartySize + bookingWindowDays |
| GET `/api/public/availability?locationId&date&partySize` | `AvailabilityResult` |
| POST `/api/public/reservations` | body `{ idempotencyKey, locationId, startsAt, partySize, guest:{firstName,lastName,phone,email}, occasion, dietary, notes, smsConsent, policyAgreed, mockPayment:{useTestCard:true} }` -> 201 `{ reservation: PublicReservation }`; 409 SLOT_TAKEN with alternatives |
| GET `/api/public/reservations/[token]` | `PublicReservation` (reservation + location name/address/phone/tz + table label hidden + policy text + canCancelFree) |
| PATCH `/api/public/reservations/[token]` | change `{ startsAt?, partySize?, notes?, dietary?, occasion? }` (re-runs availability atomically) |
| POST `/api/public/reservations/[token]/cancel` | guest cancel; returns payment outcome (mock) |
| GET `/api/public/waitlist/[token]` | `PublicWaitlistStatus { status, name, partySize, partiesAhead, minLow, minHigh, estimatedSeatAt, location, joinedAt }` |
| POST `/api/public/waitlist/[token]/leave` | guest leaves the list |

Staff:
| Method + path | Purpose |
|---|---|
| GET `/api/state?locationId[&v=<version>]` | `StaffSnapshot`; 304 if `v` equals current version and clock unchanged |
| POST `/api/reservations` | staff/phone booking (bypasses cutoff + online max + online-bookable; still no double booking) |
| PATCH `/api/reservations/[id]` | `{ action: 'confirm'|'arrive'|'seat'|'move'|'finish'|'no_show'|'cancel'|'undo'|'update', tableIds?, chargeFee?, patch? }` |
| GET `/api/tables/suggest?locationId&partySize[&at][&reservationId]` | `{ candidates: TableCandidate[] }` (top 3 + all valid) |
| POST `/api/walkins` | `{ locationId, partySize, tableIds, name? }` -> Visit (TABLE_UNAVAILABLE if occupied / locked within turn unless `allowShort`) |
| PATCH `/api/visits/[id]` | `{ action: 'finish' | 'move' | 'extend', tableIds?, minutes? }` |
| GET `/api/waitlist/quote?locationId&partySize` | `WaitQuote` |
| POST `/api/waitlist` | `{ locationId, name, phone?, partySize, notes?, smsConsent }` -> entry (+ mock SMS with /w/[token] link) |
| PATCH `/api/waitlist/[id]` | `{ action: 'notify' | 'seat' | 'leave' | 'requeue' | 'update', tableIds?, reason?, patch? }` |
| GET `/api/guests/[id]` · PATCH `/api/guests/[id]` | profile (guest + reservations + visits across locations) · edit tags/notes/contact |
| POST `/api/holds` · PATCH `/api/holds/[id]` | create hold · `{ action: 'release' }` |
| PATCH `/api/alerts/[id]` | `{ action: 'dismiss' | 'resolve' }` |
| POST `/api/locations` · PATCH `/api/locations/[id]` | add (with sensible default config) · edit name/address/phone/timeZone/active |
| PUT `/api/locations/[id]/config` | replace any of `{ areas, tables, combinations, servicePeriods, turnTimeRules, bookingRules, paymentRules }`; validates (no deleting a table with future locks -> 409 CONFLICT with list) |
| GET/POST `/api/demo/clock` | read · `{ setTo?: ISODateTime, advanceMin?: number, useRealTime?: true }` |
| POST `/api/demo/reset` | restore seed (and default demo clock) |
| POST `/api/ops/apply` | (core-domain) `{ locationId, effects: RuleEffect[] }` idempotent by alert/message key |
| POST `/api/ops/tick` | (feat-ops) run rule engine for all locations at demo-now, apply effects |

Client (`web/src/lib/client`, all `'use client'`):
- `api.ts`: `apiGet<T>()`, `apiSend<T>(method, path, body)`, `class ApiError { status, code, message, details }`.
- `useStaffSnapshot(locationId)` -> `{ data, error, isLoading, refresh }` (poll 3 s, pauses when tab hidden, shared cache per location so many components can call it).
- `useNow()` -> demo-clock `Date` ticking every second (server offset applied); `useDemoClock()` -> `{ clock, setTo, advance, useRealTime }`.
- `useCurrentLocation()` -> `{ locationId, setLocationId, locations }` (localStorage + `?loc=`), used by `LocationSwitcherConnected`.
- `usePublicLocations()`, `useAvailability(locationId, date, partySize)`, `usePublicReservation(token)`, `useWaitlistStatus(token)` (poll 5 s), `useWaitQuote(locationId, partySize)`, `useTableSuggestions(locationId, partySize, opts)`, `useGuestProfile(id)`.
- `actions`: `actions.booking.create/modify/cancel`, `actions.reservation.{create,confirm,arrive,seat,move,finish,noShow,cancel,undo,update}`,
  `actions.walkIn.seat`, `actions.visit.{finish,move,extend}`, `actions.waitlist.{add,notify,seat,leave,requeue,update}`,
  `actions.guest.update`, `actions.hold.{create,release}`, `actions.alert.{dismiss,resolve}`,
  `actions.admin.{createLocation,updateLocation,saveConfig}`, `actions.demo.{reset,setClock,advance,useRealTime}`.
  Each returns the typed result, throws `ApiError`, and triggers a snapshot refresh.
- `format.ts`: `formatTime`, `formatDateLong`, `formatMoney`, `formatDuration`, `formatPhone`, `guestName`.

## 4. Seed: the ONE mock location

Organization: **Shijiri Restaurant Group (Mock)**. Location **"Shijiri Demo"** — `isMock: true`,
address "123 Example Street, Demo City" (labelled mock), phone "(555) 010-0199", time zone **`America/New_York`**
(editable in Admin), `squareLocationId: "MOCK-SQ-LOC-1"`.

Tables — 10 tables, **30 seats**:
| Area | Table | Seats (min–max) | Notes |
|---|---|---|---|
| Dining Room | T1, T2, T3, T4 | 1–2 | T1/T2 side by side |
| Dining Room | T5, T6, T7 | 2–4 | in a row (joinable) |
| Dining Room | T8 | 4–6 | the 6-top, priority last (keep for big parties) |
| Patio | P1, P2 | 1–2 | online-bookable; side by side |

Combinations: `T1+T2` (3–4), `P1+P2` (3–4), `T5+T6` (5–8), `T6+T7` (5–8), `T7+T8` (7–10), `T5+T6+T7` (9–12, staff only: not online-bookable).

Service periods: **Dinner** every day 17:00–23:00, first seating 17:00, last seating 21:00, 15-min slots, pacing 10 covers / 4 parties per slot.
**Weekend Lunch** Sat–Sun 11:30–15:30, last seating 13:30, 15-min slots, pacing 10 covers.

Turn times: 1–2 guests 120 min · 3–4 150 · 5–6 180 · 7+ 240.

Booking rules: window 60 days · party 1–8 online (9+ => "call us") · same-day cutoff 60 min · buffer 0 ·
hold release 120 min · late alert 10 min · no-show grace 20 min · over-turn alert +10 min · conflict look-ahead 30 min · waitlist notify grace 10 min.

Payment rules (first match): **Deposit** for 6+ guests: $20/guest, charged today (MOCK), applied to bill, 48 h cancel window, policy `deposit-v1`.
**Card hold** for 1–5 guests: $25/guest no-show / late-cancel fee, 24 h window, policy `hold-v1`. Wording = PLAN.md §4 examples.

Demo clock default (on boot and on reset): **today's real date in the location zone at 17:40** so dinner service is live.
Seed activity is generated relative to that "now" (deterministic IDs, seeded PRNG):
- 12 guests (mock names; tags VIP / Regular / Allergy: shellfish; one with 2 no-shows).
- Today: 2 parties seated since ~17:05–17:20 (T2 party of 2, T5 party of 4), 1 seated party about to run over (seated 15:35 on P1, turn 120 => over time at 17:35 to exercise the alert),
  1 arrived-not-seated (17:45, party 2, T3), 1 due at 17:30 not arrived (party 2, T4; late alert fires at 17:40),
  then 18:00 (2, T1), 18:30 (4, T7), 19:00 (6, deposit paid, T8), 19:30 (2, VIP, T2 after its current turn),
  20:00 (5, T5+T6 after T5's current turn), 20:30 (2, T3? only if free, else P1), plus 1 cancelled and 1 no-show earlier today.
  core-domain adjusts table choices so the seed passes the no-overlap invariant.
- A `TableHold` on P2 20:00-23:00 "Held for owner's guests" (auto-releases at 18:00 demo time if unbooked: fast-forward 20 min to see it).
- Waitlist: 2 waiting (party 2 quoted 20–30, party 4 quoted 45–60), 1 notified.
- Tomorrow: 5 reservations; day after: 3; one fully-booked 19:00 slot tomorrow for 2-tops to show alternatives.
- Outbox: confirmation messages for seeded bookings; audit entries for seed.
Seed must pass its own invariant test: no overlapping `ReservationTable` rows per table, seats total 30.

## 5. Design tokens and UI primitives

> **SUPERSEDED at Checkpoint 1 (see §8).** The token VALUES below are history. The authority for colour, type and
> layout is now `/DESIGN.md` + `docs/design/tokens.css` (applied in `web/src/app/globals.css`), with
> `docs/design/guest-flow.md` and `docs/design/host-admin.md` for screens. The old names still work as aliases.
> The primitive list is still right; real props are in `docs/build/reports/core-ui.md` §5 and `design-apply.md` §2.

Tokens (CSS variables in `globals.css`, exposed to Tailwind theme; light + dark via `prefers-color-scheme`):
- Colour: `--bg` (grouped background #F2F2F7 / #000), `--surface` (#FFF / #1C1C1E), `--surface-2` (#F2F2F7 / #2C2C2E),
  `--label` (#000 / #FFF), `--label-2` (secondary; must be >= 4.5:1 on its surface, so darker than Apple's 60% grey: #5A5A5F / #AEAEB2),
  `--label-3` (decorative only), `--separator` (hairline), `--accent` (#007AFF / #0A84FF) with `--accent-text` (text-on-surface variant that passes AA: #0066D6 / #4DA3FF) and `--on-accent` #FFF,
  status: `--green`, `--orange`, `--red`, `--yellow`, `--purple`, `--gray` each with a `-bg` tint and an AA `-text` variant.
  Status is never colour alone: always icon or text too.
- Type: system stack `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif`;
  scale large-title 34/41 bold, title-1 28, title-2 22, title-3 20, headline 17 semibold, body 17, callout 16, subhead 15, footnote 13, caption 12; tabular-nums for times/countdowns.
- Radius 10 / 12 / 16 / full; spacing 4-pt grid; hairline 0.5–1 px; shadows `--shadow-1` (cards), `--shadow-2` (sheets);
  blur bars `backdrop-filter: saturate(180%) blur(20px)` with opaque fallback; motion 200–300 ms ease, disabled under `prefers-reduced-motion`.
- Touch targets >= 44x44; visible focus ring (2 px accent + offset) on every interactive element.

Primitives (`@/components/ui`, barrel `index.ts`): `Button` (filled / tinted / plain / destructive; sizes; loading), `IconButton`,
`SegmentedControl` (radiogroup semantics, arrow keys), `GroupedList` + `ListRow` (title, subtitle, leading, trailing, chevron, as button/link),
`Card`, `Sheet` (bottom sheet on phone, centred modal >= 768 px; focus trap, Esc, scroll lock, returns focus, `aria-modal`), `ConfirmDialog`,
`Badge`, `StatusPill` (reservation / waitlist / table status -> colour + icon + label), `TextField`, `TextArea`, `Select`, `Checkbox`, `Switch`,
`Stepper` (party size; buttons + live value), `ToastProvider` / `useToast` (aria-live), `NavBar` (large title, translucent, leading/trailing slots),
`LocationSwitcher` (presentational), `EmptyState`, `Spinner`, `Skeleton`, `Banner` (info / warning / mock), `MockBadge`, `Icon` (inline SVG set, no dependency),
`FormRow` / `Field` (label + hint + error wired with `aria-describedby`), `VisuallyHidden`, `SkipLink`.
Shells (`@/components/shell`): `StaffShell` (sidebar on laptop, top/bottom tab bar on tablet; Host · Admin · Demo; location switcher; demo clock chip; mock ribbon),
`GuestShell` (centred 560 px column, restaurant name, "Demo — no real booking or payment" ribbon), `MockRibbon`.

## 6. File ownership (disjoint)

| Agent | Owns (under `web/` unless noted) | Port / distDir |
|---|---|---|
| core-ui | root config files (`package.json`, lockfile, `next.config.ts`, `tsconfig.json`, eslint, postcss, `vitest.config.ts`, `.gitignore`), `src/app/layout.tsx`, `globals.css`, `page.tsx`, `not-found.tsx`, `error.tsx`, `src/app/design/**`, `src/components/ui/**`, `src/components/shell/**` (except below), `src/lib/ui/**`; creates the stubs/placeholder routes listed in §1 | 3101 / `.next-core-ui` |
| core-domain | `src/lib/domain/**`, `src/lib/server/**`, `src/lib/client/**`, `src/app/api/**` (except `api/ops/tick`), `src/components/shell/LocationSwitcherConnected.tsx` | 3102 / `.next-core-domain` |
| feat-guest | `src/app/book/**`, `src/app/r/**`, `src/features/booking/**` | 3111 / `.next-feat-guest` |
| feat-host | `src/app/host/**`, `src/features/host/**` | 3112 / `.next-feat-host` |
| feat-waitlist | `src/features/waitlist/**`, `src/features/guests/**`, `src/app/w/**` | 3113 / `.next-feat-waitlist` |
| feat-admin | `src/app/admin/**`, `src/features/admin/**` | 3114 / `.next-feat-admin` |
| feat-ops | `src/features/ops/**`, `src/app/ops/**`, `src/app/api/ops/tick/**`, `web/README.md`, `web/e2e/**` | 3115 / `.next-feat-ops` |
| Boss | `docs/build/**` (agents write only their own `reports/<label>.md` and append to `BOSS_LOG.md`) | — |
| testers (5) | nothing in `web/src`; reports only | 3121–3125 |

Anything needed outside your paths => "Requests" section of your report; Boss routes it.

## 7. Sequence and checkpoints

1. **core-ui** scaffolds + design system + shells + stubs. Gate: `npm run lint`, `npx tsc --noEmit`, `npm test`, `/`, `/design`, `/book`, `/host`, `/admin`, `/ops` all render.
2. **core-domain** types, engine, store, API, hooks, tests. Gate: vitest green incl. the double-booking race test; `curl /api/state` works; location switcher live.
3. **feat-guest / feat-host / feat-waitlist / feat-admin / feat-ops** in parallel against the real code.
4. Boss integration pass: read reports, route requests, fix seams.
5. **5 testers**: usability, stress (concurrent booking, rapid taps, polling), accessibility (WCAG 2.1 AA), glitches (visual/responsive/dark mode), end-to-end flows. Reports to Boss; fix loop.

Definition of done for Phase 1 (PLAN.md): you can book, seat, waitlist and switch locations on the tablet and laptop;
two simultaneous requests for the last table give it to exactly one; everything is labelled mock; reset restores the seed.

## 8. Checkpoint 1 (core framework reviewed; feature agents may start)

Boss verified on the real tree: `npm run typecheck`, `npm run lint` clean; vitest **18 files / 285 tests** green;
`NEXT_DIST_DIR=.next-core-ui npx next build` succeeds (all routes); dev server on 3100: `/`, `/design`, `/book`, `/host`,
`/admin`, `/ops`, `/r/x`, `/w/x` = 200, unknown = 404; Playwright at 390 / 1024 / 1180 / 1440 in light and dark: no
console errors, no horizontal overflow; curl flow book -> seat -> walk-in -> waitlist add/leave -> clock advance -> reset OK.
`/api/ops/tick` is 404 until feat-ops builds it (expected).

### 8.1 Decisions

1. **Design authority.** `/DESIGN.md` + `docs/design/tokens.css` (already applied by design-apply) are binding, with
   `docs/design/guest-flow.md` (guest pages, final copy) and `docs/design/host-admin.md` (host, admin, alerts).
   It is still the Apple-like language the owner asked for (system font, grouped inset lists, segmented controls,
   translucent bars, soft radii, one restrained accent); the accent is "evening ink" indigo instead of system blue and
   `/host` is dark by default with a one-tap toggle (`ThemeToggle`, already in the shell). Both were inferred by the
   design agents, not confirmed by the owner: they are values in `globals.css`, so a later swap is cheap.
   Use ROLE names in new code (`bg-bg-elevated`, `text-text-secondary`, `text-accent`, `bg-status-seated-bg`, ...),
   `roleClasses` / `roleColor(statusMeta(kind).role)` for status colour, `.tabular` on every time / count / price.
2. **Host shell = top bar at every width.** `StaffShell` has a new prop `layout?: "sidebar" | "bar"`.
   `app/host/layout.tsx` already passes `layout="bar"`: no sidebar on `/host`; Host / Admin / Demo / Book links sit in
   the bar at >= 1180px and in the bottom tab bar below that. `/admin` and `/ops` keep the sidebar.
   The host PAGE renders its own compact header row under the shell bar (it cannot inject into the shell bar).
3. **Shared floor surface.** New `@/components/floor` (Boss-owned): `FloorCanvas` (100 x 60 aspect box, positions each
   table by percentage, `renderTable(table)` render prop, `children` overlay layer, `canvasRef`) and pure helpers
   `FLOOR_GRID`, `rectToPercent`, `clampRect`, `pointToGrid`, `rectCenter`, `rectsOverlap`. feat-host (live floor) and
   feat-admin (layout editor) BOTH build on it and each render their own table tile. This replaces "feat-host exports
   the floor renderer to feat-admin".
4. **Needs-you cards belong to feat-ops.** New slot in `@/features/ops`: `NeedsYouStack({ locationId, max? })`
   (stub returns null). feat-host renders it at the top of the rail and `AlertsCenter` in its header; every alert action
   lives in feat-ops. feat-host only shows AMBIENT alert marks (late text on a row, over-turn on a table) from
   `snapshot.alerts` / `tableStates`.
5. **Seat flows are separate by design.** feat-host owns floor "seat mode" for reservations (rank badges + seat bar).
   feat-waitlist owns a self-contained walk-in / waitlist seat sheet with its own list-style table choice. No callback
   between them in Phase 1 (the spec's "Seat anyway opens seat mode" is dropped).
6. **Seeded waitlist quotes stay as planned** (wl_3 quoted 45-60 while the live engine says ~4 h because every 4-top is
   committed). Tried loosening the seed: it breaks 6 tests that pin the 17:40 floor, so not worth it. Display rule
   instead: the STORED quote (`quotedMinLow/High`) is the promise and is what the panel row and `/w/[token]` show as the
   wait range; the live estimate (`minLow/minHigh`, `useWaitQuote`) is used for (a) quoting a NEW party, (b) "a table
   fits now" hints, (c) a calm "running longer than we first quoted" line when live > quoted high. Never show a
   multi-hour live number to the guest.
7. **guest-flow.md §9 contract gaps.** (1) public confirm endpoint, (2) "I'm on my way", (3) marketing consent:
   NOT built -> do not render those controls. (4) `policyText` is the generic per-rule wording; pages add the party
   total (`paymentRule.amountPerGuestCents x partySize`, `formatMoney`) and the free-cancel deadline
   (`startsAt - cancelWindowHours`, or `PublicReservation.freeCancelUntil`) themselves. (5) DONE:
   `PublicWaitlistStatus` now has `leftReason` (added by Boss) next to `notifiedAt` and `notifyGraceMin`.
   (6) `PublicReservation` has `freeCancelUntil`, `canCancelFree`, `canModify`, `payment.{kind, status, amountCents,
   amountPerGuestCents, cancelWindowHours, feePending}`; the real cancel outcome comes back from `actions.booking.cancel`.
8. **Phase 1 trims of the design specs** (keep the look and copy, drop the expensive mechanics): no drag-to-seat; no
   5-second delayed SMS (the mock message is written at once; offer Undo only where the API can undo); laptop keyboard
   shortcuts optional; location switcher stays the styled native select; iPad-portrait bottom-sheet rail not required
   (below 1000px stack floor and rail with a segmented control). Undo exists for cancel / no-show / arrive
   (`actions.reservation.undo`); a wrong SEAT is fixed with Move, a wrong waitlist removal with `requeue`.

### 8.2 Boss edits to shared files at this checkpoint

- `src/components/shell/StaffShell.tsx` (`layout` prop), `StaffNav.tsx` (`TopBarNav`), `shell/index.ts`; `src/app/host/layout.tsx` (`layout="bar"`).
- NEW `src/components/floor/{FloorCanvas.tsx,geometry.ts,geometry.test.ts,index.ts}`.
- `src/features/ops/index.tsx`: `NeedsYouStack` stub. `src/lib/domain/types.ts` + `src/lib/server/queries.ts`: `PublicWaitlistStatus.leftReason`.
- `src/app/page.tsx`, `not-found.tsx`, `error.tsx`: grouped canvas (`bg-bg-grouped`) after the `--bg` meaning change.
- `tsconfig.json`: Next added `.next-boss` entries (harmless).

### 8.3 Corrections to earlier sections

- §1: the vitest config is `vitest.config.mts`; there is no postcss config (Tailwind 4 via `turbopack.rules`); Cache Components is OFF.
- §3: response wrappers, extra endpoints and extra fields are as listed in `reports/core-domain.md` §3 and §8 (code wins).
- §6: Boss also owns `src/components/floor/**` and all core/shared files from now on. Testers use `NEXT_DIST_DIR=.next-test-1..5`.
- Start servers with `NEXT_DIST_DIR=.next-<label> node node_modules/.bin/next dev -p <port> & echo $!` and kill THAT pid.

### 8.4 Integration slots (current, exact)

| Import | Export | Owner | Rendered by |
|---|---|---|---|
| `@/features/waitlist` | `WaitlistPanel({ locationId })`, `WalkInButton({ locationId })`, `GuestProfileSheet({ guestId, open, onClose })`, `GuestTags({ guestId, max? })` | feat-waitlist | feat-host |
| `@/features/ops` | `AlertsCenter({ locationId })`, `NeedsYouStack({ locationId, max? })` | feat-ops | feat-host |
| `@/features/ops` | `DemoClockChip()`, `OpsTicker()` | feat-ops | StaffShell |
| `@/components/floor` | `FloorCanvas`, geometry helpers | Boss | feat-host, feat-admin |

### 8.5 Open items carried forward

- Staff API has no auth; store is one process's memory (fine for the mock phase, stated in README by feat-ops).
- Sheets / toasts have no exit animation; Safari / real iPad not checked (testers: Chromium only is available).
- Owner to confirm later: indigo accent, dark-first host, "we will charge" wording.
