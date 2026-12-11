# core-domain report

Status: DONE. Domain engine, in-memory mock backend, every BOSS_PLAN §3 route, typed client (hooks + actions) and the live location switcher are in place.

Checks (all run at the end, after the last edit):

- `npm run typecheck` clean, `npm run lint` clean.
- `npm test`: 17 files, 281 tests passed (246 mine + core-ui's 35).
- Dev server on port 3102 (`NEXT_DIST_DIR=.next-core-domain`), curl: locations, state, availability (party 2 / 4 / 6 / 9), idempotent replay (201 then 200, same code), 10 parallel POSTs for the last 21:00 party-of-4 table gave exactly one 201 and nine 409 `SLOT_TAKEN`, clock advance changed table states and bumped the version, `?v=` gave 304, reset restored the seed.
- Browser (Playwright, 1180x820): location switcher lists live locations, a newly created location appears, the choice persists in localStorage, `?loc=` wins; `/`, `/book`, `/host`, `/admin`, `/ops`, `/design` all 200 with no console errors or warnings.
- Not run: `next build`, Safari. Server stopped by PID; port 3102 is free.

Everything is MOCK: no database (in-memory store on `globalThis`, lost on server restart), no real payments, no real SMS/email (outbox rows only), one seeded mock location.

## 1. Where things are (all under `web/src`)

| Path | What |
|---|---|
| `lib/domain/types.ts` | The whole data contract (entities, request bodies, error shapes). Import types from `@/lib/domain/types`. |
| `lib/domain/*` | Pure engine: `time`, `busy`, `scoring`, `availability`, `waitlist`, `status`, `payment`, `validation`. Barrel: `@/lib/domain`. No React, no I/O. |
| `lib/server/*` | `store`, `seed`, `queries`, `commands`, `http`, `errors`, `messages`. Barrel: `@/lib/server`. Server only. |
| `app/api/**/route.ts` | Route handlers (thin: parse, call command/query, wrap). |
| `lib/client/*` | `api`, `resource`, `clock`, `location`, `hooks`, `actions`, `format`, `selectors`. Barrel: `@/lib/client`. |
| `components/shell/LocationSwitcherConnected.tsx` | Replaced core-ui's stub with the live one (same export name, no props). |

UI code should import ONLY from `@/lib/client` and `@/lib/domain/types` (plus pure helpers from `@/lib/domain` if needed). Never import `@/lib/server` from a client component.

## 2. Seed IDs

- Location `loc_demo` ("Shijiri Demo", `America/New_York`, mock), organization `org_shijiri`.
- Tables `tbl_t1` .. `tbl_t8` (labels T1..T8), `tbl_p1`, `tbl_p2` (patio).
- Combinations `combo_t1_t2`, `combo_p1_p2`, `combo_t5_t6`, `combo_t6_t7`, `combo_t7_t8`, `combo_t5_t6_t7`.
- Service periods `sp_dinner`, `sp_weekend_lunch`. Payment rules `pay_deposit`, `pay_card_hold`. Hold `hold_1` (on P2).
- Guests `gst_1` .. `gst_12`, reservations `res_1` .. `res_20`, visits `vis_1` .. `vis_3`, waitlist `wl_1` .. `wl_3`.
- Tokens are generated deterministically by the seed. Read them from the snapshot: `reservations[].manageToken` (for `/r/[token]`) and `waitlist[].token` (for `/w/[token]`).
- Demo clock default: today (location time zone) 5:40 PM. Seeded floor at that time: T2 and T5 seated, P1 over time, P2 held, T1/T3/T4 reserved soon, T6/T7/T8 open.
- New rows get ids like `loc_1001`, `res_1002` (one shared counter).

## 3. API

All responses are JSON. Errors are always `{ "error": { "code", "message", "details"? } }`.

| Code | HTTP | details |
|---|---|---|
| `VALIDATION` | 400 | `{ fields: Record<string,string> }`, keys like `guest.phone`, `partySize`, `tables[2].maxSeats` |
| `NOT_FOUND` | 404 | none |
| `SLOT_TAKEN` | 409 | `SlotTakenDetails { reason, alternatives: SlotOption[], otherDates: {date, slots}[] }`; reason is `past`, `cutoff`, `pacing`, `no_table`, `outside_window`, `closed` or `not_a_slot` |
| `TABLE_UNAVAILABLE` | 409 | `TableUnavailableDetails { tableIds, reason: "occupied"|"short"|"inactive", freeUntil, minutesAvailable, canAllowShort }` |
| `INVALID_TRANSITION` | 409 | none (message says why) |
| `CONFLICT` | 409 | varies; config save gives `{ blocked }` (tables/combinations that still have bookings) |
| `INTERNAL` | 500 | none |

### Public (never returns other guests' data, staff notes or internal ids)

| Method + path | Body / query | Response |
|---|---|---|
| GET `/api/public/locations` | | `{ locations: PublicLocation[] }` |
| GET `/api/public/availability` | `?locationId&date=YYYY-MM-DD&partySize[&token]` | `AvailabilityResult` (raw). `token` = manage token when modifying, so the guest's own table counts as free. |
| POST `/api/public/reservations` | `PublicCreateReservationBody` | 201 `{ reservation: PublicReservation, replayed: false }`; same `idempotencyKey` again gives 200 with `replayed: true` |
| GET `/api/public/reservations/[token]` | | `PublicReservation` (raw) |
| PATCH `/api/public/reservations/[token]` | `PublicModifyReservationBody` | `{ reservation }` |
| POST `/api/public/reservations/[token]/cancel` | `{}` | `{ reservation, outcome: CancellationOutcome }` |
| GET `/api/public/waitlist/[token]` | | `PublicWaitlistStatus` (raw) |
| POST `/api/public/waitlist/[token]/leave` | `{}` | `{ waitlist: PublicWaitlistStatus }` |

Example booking body:

```json
{
  "idempotencyKey": "b7f1c0de-0000-4000-8000-000000000001",
  "locationId": "loc_demo",
  "startsAt": "2026-12-12T00:30:00.000Z",
  "partySize": 2,
  "guest": { "firstName": "Ada", "lastName": "Park", "phone": "(212) 555-0142", "email": "ada@example.com" },
  "occasion": "none",
  "notes": "",
  "smsConsent": true,
  "policyAgreed": true,
  "mockPayment": { "useTestCard": true }
}
```

- `startsAt` must be exactly one of the `slots[].startsAt` values from availability.
- When `AvailabilityResult.paymentRule` is not null, `policyAgreed: true` AND `mockPayment: { useTestCard: true }` are required (else 400 with `fields.policyAgreed` / `fields.mockPayment`). There is no card-number field anywhere; show `TEST_CARD_LABEL` and `POLICY_CHECKBOX_LABEL` from `@/lib/domain`, and `AvailabilityResult.policyText` as the exact policy wording.
- `callUs: true` means the party is above the online maximum (8): show "call us", no slots.

### Staff

| Method + path | Body / query | Response |
|---|---|---|
| GET `/api/state` | `?locationId[&v=<version>]` | `StaffSnapshot`; 304 when `v` equals the current version |
| POST `/api/reservations` | `StaffCreateReservationBody` | 201 `{ reservation, replayed }` |
| PATCH `/api/reservations/[id]` | `ReservationActionBody` | `{ reservation, visit?, outcome? }` |
| GET `/api/tables/suggest` | `?locationId&partySize[&at][&reservationId][&allowShort][&areaId]` | `{ candidates (top 3, full turn), all, durationMin, at }` |
| POST `/api/walkins` | `WalkInBody` | 201 `{ visit }` |
| PATCH `/api/visits/[id]` | `VisitActionBody` (`finish`, `move`, `extend`) | `{ visit }` |
| GET `/api/waitlist/quote` | `?locationId&partySize` | `WaitQuote` (raw) |
| POST `/api/waitlist` | `WaitlistAddBody` | 201 `{ entry }` |
| PATCH `/api/waitlist/[id]` | `WaitlistActionBody` (`notify`, `seat`, `leave`, `requeue`, `update`) | `{ entry, visit? }` |
| GET `/api/guests/[id]` | | `GuestProfile` (raw) |
| PATCH `/api/guests/[id]` | `GuestPatch` | `{ guest }` |
| POST `/api/holds` | `HoldCreateBody` | 201 `{ hold }` |
| PATCH `/api/holds/[id]` | `{ action: "release" }` | `{ hold }` |
| PATCH `/api/alerts/[id]` | `{ action: "dismiss" | "resolve" }` | `{ alert }` |
| GET `/api/locations` | | `{ locations: Location[] }` (extra, not in plan) |
| POST `/api/locations` | `LocationCreateBody` | 201 `{ location }` (gets the default layout, hours and rules) |
| PATCH `/api/locations/[id]` | `LocationPatch` | `{ location }` |
| GET `/api/locations/[id]/config` | | `{ config: LocationConfig }` (extra) |
| PUT `/api/locations/[id]/config` | `ConfigUpdateBody` | `{ config }`. A present key REPLACES that whole section. |
| GET / POST `/api/demo/clock` | POST: `{ setTo }` or `{ advanceMin }` or `{ useRealTime: true }` | `{ clock: DemoClock, version }` |
| POST `/api/demo/reset` | | `{ version, clock }` |
| POST `/api/ops/apply` | `{ locationId, effects: RuleEffect[] }` | `{ applied, skipped, version }` |

`ReservationActionBody.action`: `confirm`, `arrive`, `seat`, `move`, `finish`, `no_show`, `cancel`, `undo`, `update`, plus two extras `charge_fee` and `waive_fee`.

`/api/ops/tick` is NOT mine (feat-ops). For it, import from `@/lib/server`: `getStore()`, `buildSnapshot(store, locationId)`, and `applyRuleEffects(...)` in `commands` (the same function `/api/ops/apply` calls). See `src/app/api/ops/apply/route.ts` for the exact call.

## 4. Client hooks (`import { ... } from "@/lib/client"`)

Every data hook returns `UseResourceResult<T>` = `{ data: T | undefined, error: ApiError | null, isLoading: boolean, ...; refresh(): Promise<void> }` (see `ResourceState` in `lib/client/resource.ts`). Hooks sharing a key share one request. Polling pauses while the tab is hidden. A null/undefined argument means "not ready": no request is made.

```ts
useStaffSnapshot(locationId: ID | null | undefined): UseResourceResult<StaffSnapshot>          // polls 3 s, 304-aware
peekStaffSnapshot(locationId: ID): StaffSnapshot | undefined
usePublicLocations(): UseResourceResult<PublicLocation[]>
useAvailability(locationId, date: LocalDate, partySize: number, opts?: { token?: string | null }): UseResourceResult<AvailabilityResult>   // 15 s
usePublicReservation(token): UseResourceResult<PublicReservation>
useWaitlistStatus(token): UseResourceResult<PublicWaitlistStatus>                            // 5 s
useWaitQuote(locationId, partySize): UseResourceResult<WaitQuote>                            // 10 s
useTableSuggestions(locationId, partySize, opts?: { at?, reservationId?, allowShort?, areaId?, enabled? }): UseResourceResult<TableSuggestions>
useGuestProfile(guestId): UseResourceResult<GuestProfile>
useDemoClock(): { clock: DemoClock | null, setTo(iso), advance(minutes), realTime(), useRealTime(), reset() }
useCurrentLocation(): { locationId: ID, setLocationId(id), locations, activeLocations, location: Location | null, isLoading }
useStaffRole(): { role: StaffRole, setRole(role) }
useNow(): Date          // demo-clock "now", ticks every second
useNowMinute(): Date    // same, changes once a minute (use this for lists)
useClockReady(): boolean
useServerClock(): DemoClock | null
```

Gotchas:

- `useNow()` returns `new Date(0)` until the first clock sync (keeps server and client render identical). Gate time-dependent UI on `useClockReady()`.
- ALWAYS use `useNow()` / the snapshot's `clock.now`, never `Date.now()`, or the demo clock will not apply.
- `useDemoClock().useRealTime` is a plain function with a hook-like name (plan naming). Call `realTime()` instead to keep the hooks lint rule quiet.
- `locationId` from `useCurrentLocation()` is always a string (`"loc_demo"` before the list loads). Order of precedence: `?loc=` query, then localStorage key `shijiri.locationId`, then `loc_demo`.

## 5. Client actions (`import { actions, newIdempotencyKey, isApiError } from "@/lib/client"`)

Every action returns the typed result, throws `ApiError`, and refreshes all data on screen afterwards (also after a failure).

```ts
actions.booking.create(body: PublicCreateReservationBody): Promise<PublicReservation>
actions.booking.modify(token: string, patch: PublicModifyReservationBody): Promise<PublicReservation>
actions.booking.cancel(token: string): Promise<{ reservation: PublicReservation; outcome: CancellationOutcome }>

actions.reservation.create(body: StaffCreateReservationBody): Promise<Reservation>
actions.reservation.confirm(id) / arrive(id) / finish(id) / undo(id): Promise<Reservation>
actions.reservation.seat(id, opts?: { tableIds?: ID[]; allowShort?: boolean }): Promise<{ reservation; visit }>
actions.reservation.move(id, tableIds: ID[], opts?: { allowShort?: boolean }): Promise<Reservation>
actions.reservation.noShow(id, opts?: { chargeFee?: boolean }): Promise<{ reservation; outcome }>
actions.reservation.cancel(id, opts?: { chargeFee?: boolean }): Promise<{ reservation; outcome }>
actions.reservation.update(id, patch: ReservationPatch): Promise<Reservation>
actions.reservation.chargeFee(id) / waiveFee(id): Promise<Reservation>

actions.walkIn.seat(body: WalkInBody): Promise<Visit>
actions.visit.finish(id): Promise<Visit>
actions.visit.move(id, tableIds: ID[], opts?: { allowShort?: boolean }): Promise<Visit>
actions.visit.extend(id, minutes: number): Promise<Visit>

actions.waitlist.add(body: WaitlistAddBody): Promise<WaitlistEntry>
actions.waitlist.notify(id) / requeue(id): Promise<WaitlistEntry>
actions.waitlist.seat(id, tableIds: ID[], opts?: { allowShort?: boolean }): Promise<{ entry; visit }>
actions.waitlist.leave(id, reason?: WaitlistLeftReason): Promise<WaitlistEntry>
actions.waitlist.update(id, patch: WaitlistPatch): Promise<WaitlistEntry>
actions.waitlist.leaveByToken(token: string): Promise<PublicWaitlistStatus>      // public

actions.guest.update(id, patch: GuestPatch): Promise<Guest>
actions.hold.create(body: HoldCreateBody): Promise<TableHold>
actions.hold.release(id): Promise<TableHold>
actions.alert.dismiss(id) / resolve(id): Promise<Alert>
actions.admin.createLocation(body: LocationCreateBody): Promise<Location>
actions.admin.updateLocation(id, patch: LocationPatch): Promise<Location>
actions.admin.saveConfig(locationId, body: ConfigUpdateBody): Promise<LocationConfig>
actions.demo.reset(): Promise<{ version; clock }>
actions.demo.setClock(iso) / advance(minutes) / useRealTime(): Promise<DemoClock>
actions.ops.apply(locationId, effects: RuleEffect[]): Promise<OpsApplyResult>
```

Error handling pattern:

```ts
const key = useRef(newIdempotencyKey());          // ONE key per booking attempt; reuse on retry / double tap
try {
  const r = await actions.booking.create({ idempotencyKey: key.current, ...form });
} catch (e) {
  if (isApiError(e, "SLOT_TAKEN")) { const d = e.details as SlotTakenDetails; /* offer d.alternatives */ }
  else if (isApiError(e, "VALIDATION")) { /* e.fields["guest.phone"] etc. */ }
  else if (isApiError(e)) { /* e.message is plain language; e.code "NETWORK" when offline */ }
}
```

Seating: on `TABLE_UNAVAILABLE` with `details.canAllowShort`, tell the host how long the table is free (`details.minutesAvailable`) and retry with `{ allowShort: true }` if they accept.

## 6. Formatters and selectors (`@/lib/client`)

Formatters (all deterministic, safe for server render): `formatTime(iso, tz)`, `formatDate(iso, tz)`, `formatDateTime(iso, tz)`, `formatDateLong(localDateOrIso, tz?)`, `formatLocalTime("19:30")`, `formatLocalDate("2026-12-11")`, `formatDuration(min)`, `formatMoney(cents)`, `formatWeekdays(days)`, `formatPhone(phone)`, `guestName(guest, fallback?)`, `formatParty(n)`, `formatQuote(low, high)`, `formatRemaining(min)`, `formatRelative(target, now)`.

Selectors over a `StaffSnapshot`: `reservationsForDate(snap, date, statuses?)`, `upcomingReservations(snap, date?)`, `reservationById`, `guestById`, `tableById`, `areaById`, `tableLabel(snap, tableIds)`, `tablesForReservation(snap, reservationId)`, `activeVisitForTable(snap, tableId)`, `activeVisits`, `visitById`, `visitForReservation`, `tableStateFor(snap, tableId)`, `visitName(snap, visit)`, `activeWaitlist`, `activeAlerts`, `alertsForReservation`, `activeHolds`, `coversForDate(snap, date?)`, `totalSeats`.

`snap.tableStates[]` already carries the live status per table (`open`, `seated`, `over_time`, `reserved_soon`, `held`, ...), `minutesRemaining`, next reservation and `freeUntil`. Do not recompute it in the UI.

## 7. Engine behaviour worth knowing

- A slot is available only if a table (or combination) is free for the FULL turn plus buffer, the pacing caps allow it, and it is not past / inside the cutoff / after last seating.
- Combinations are used only when no single table fits. Suggestion order: exact-fit single, then exact-fit combination, then looser fits; inside a tier by score.
- Booking is atomic: commands are fully synchronous, so two requests can never take the same table. Losers get `SLOT_TAKEN` with alternatives.
- Online bookings: exact slot times only, max party 8, cutoff applies. Staff bookings: any time between open and last seating, any size that fits, no cutoff, no payment taken.
- Pacing still applies to staff bookings (for example 11+ covers in one slot fails with reason `pacing`) unless `overridePacing: true`.
- Guest cancel inside the fee window sets `payment.feePending`; staff then call `chargeFee` or `waiveFee`. Staff cancel / no-show take `chargeFee` directly.
- Phones are stored normalised (`+12125550142`); display with `formatPhone`.
- Deleting OR deactivating a table/combination that has future bookings is refused with `CONFLICT`.
- `raise_alert` effects dedupe by `key` in any status (a dismissed alert does not come back). `visit.extend` and `waitlist.requeue` delete the related alert so it can fire again.

## 8. Deviations from BOSS_PLAN

- Response wrappers as listed in section 3 (some GETs return the raw object, mutations wrap in a named key). The client functions hide this.
- Extra endpoints: GET `/api/locations`, GET `/api/locations/[id]/config`, `token` param on availability.
- Extra fields: `Reservation.tableIds / combinationId / previousStatus`, `MockPayment.amountPerGuestCents / cancelWindowHours / feePending`, `Visit.name`, `TableCandidate.tier / assigned`, `WaitQuote.noFit`.
- Extra actions/flags: `charge_fee`, `waive_fee`, `allowShort`, `overridePacing`, forced `tableIds` on staff create.
- Explicit tier sort on top of the weighted score, so an exact-fit single always wins.

## 9. Known issues / limits

1. Seeded waitlist quotes do not match the live engine. `wl_3` (party 4) is stored as 45-60 min per the plan, but the live quote for a party of 4 on the seed floor is 230-245 min because every 4-top is committed for the evening. `wl_2` (party 2, quoted 20-30) could be seated right now on T6. I kept the plan's numbers; Boss should decide whether to loosen the seed bookings or accept it.
2. Service periods that run past midnight are not supported.
3. The store lives in server memory: a server restart or redeploy resets to the seed; on serverless hosting with more than one instance, state would differ per instance. Fine for the mock phase only.
4. No authentication on staff routes (role is a placeholder string for the audit log). Must not be exposed publicly with real data.
5. During dev hot reload the store survives; if the store shape changes, bump `STORE_SCHEMA` in `lib/server/store.ts` to force a reseed.
6. `next build` and Safari were not checked by me.

## 10. Requests for others

- feat-ops: build `/api/ops/tick` on `getStore` + `buildSnapshot` + `applyRuleEffects` (section 3). Give every alert/message a stable `key`.
- feat-host: gate clocks/timers on `useClockReady()`; use the `allowShort` retry pattern for seating.
- feat-guest: one idempotency key per attempt; render `policyText` verbatim; never add a card-number input.
- Boss: decision on known issue 1.
