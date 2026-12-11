# fix-fix-platform: server and domain QA fixes

Batch 1 of docs/build/TRIAGE.md. All 12 Boss items are done. typecheck and lint are clean, and all 462 vitest tests pass (30 files; 32 of the tests are new). I replayed every original repro against a dev server on :3120. A Playwright smoke test of /host, /ops, /r/<token> and /book showed no console errors, including a +3 day clock jump.

## Contract names for the other batches

All new response fields are **optional and additive**.

| Name | Where | Meaning |
|---|---|---|
| `holdUntil?: ISODateTime` | `PublicReservation` (GET /api/public/reservations/:token and every public reservation payload) | startsAt + the location's `noShowGraceMin` (5:30 PM booking: 5:50 PM) |
| `capped?: true` | `WaitQuote` (GET /api/waitlist/quote, quoteWait) and `PublicWaitlistStatus` (GET /api/public/waitlist/:token) | The real estimate was over the cap. minLow, minHigh and estimatedSeatAt are clamped to it |
| `capReason?: "max" \| "end_of_service"` | `WaitQuote` | Which cap applied: QUOTE_MAX_MIN = 120, or today's last seating |
| `quoteCapped?: true` | `WaitlistEntry` (snapshot `waitlist[]`) | The stored quotedMinLow/High came from a capped engine quote. Cleared when the host types a quote |
| reason `party_too_large` | `TableUnavailableDetails.reason` on **409 TABLE_UNAVAILABLE** (staff create, seat, move, walk-in, waitlist seat, visit move) | Also carries optional `maxSeats` and `partySize`. `canAllowShort` is always false |
| code `IDEMPOTENCY_CONFLICT` | `ErrorCode`, **409** | The same idempotencyKey was sent with a different booking payload |
| code `METHOD_NOT_ALLOWED` | `ErrorCode`, **405** | Unsupported HTTP method. The envelope includes `details.allow` and an `Allow` header |
| `closedOut?: number` | `TickResult` (POST /api/ops/tick) | Rows closed by the end-of-day rollover in this tick (they are also counted in `applied`) |

`actions.reservation.undo(id)` keeps its name and signature, and it now also works on a **seated** reservation.

## Per finding

- **glitches-03** (fixed). Capacity is checked before the free or short check. It runs in `openVisit` (seat, walk-in, waitlist seat), `moveVisitTables`, booked-reservation `move` and explicit staff `tableIds`. Seats are the maxSeats of a predefined combination, otherwise the sum of table maxSeats (new `seatsOfTables` in scoring.ts). A table that is too small now gets `409 TABLE_UNAVAILABLE`, reason `party_too_large`, "T1 seats 2. This party is 8.", whether or not `allowShort` is set. It is never reported as "free now but needed at…".
- **glitches-01** (fixed, server side). `place()` checks first whether any table or combination seats the party. This happens before the slot, pacing and table checks, so `overridePacing` cannot get past it. A party of 20 gets "No table or combination seats a party of 20. The largest is 12." (`maxSeats: 12`). In the seed, T5+T6+T7 is a 12-seat staff-only combination, so parties of 9–12 are valid and fail only when those tables are busy. When a staff booking finds no free table, the message is now "No table or combination that seats 12 is free at 6:00 PM. Please choose another time." The guest wording "That time has just been taken" no longer appears for staff.
- **usability-03** (fixed, server side). `undo` on a seated reservation is allowed only while its visit is open. It removes the visit and frees its tables. Status goes back to `arrived`, `arrivedAt` is kept, `seatedAt` is cleared, and `previousStatus` is restored, so a second undo goes back to booked or confirmed. If the original tables are still free, the original table locks are restored; otherwise the reservation has no table yet. The undo writes the audit line "Undid seating of …" and bumps the version. Undo after the visit has finished returns 409 "This reservation has already finished, so it can no longer be undone." The state before seating is kept in the server-only `store.seatUndo`, so it is not sent in the snapshot.
- **usability-02 / glitches-04** (fixed, server side). `holdUntil` has been added. A guest cancel or change after startsAt returns `409 INVALID_TRANSITION`, "This reservation has already started. Please call us." (`details.reason: "started"`). The payment and fee are untouched, and staff can still cancel.
- **stress-02 + glitches-07** (fixed).
  - The new `lib/domain/businessDay.ts` defines a business day as ending at the later of local midnight and the latest service close. A late service that closes at 2 AM keeps 1:30 AM in the evening before.
  - (a) The rule engine no longer stops no-show prompts once `now >= endsAt`. A prompt now stays until it is resolved. Bookings from an earlier business day are skipped, and any active prompt for them auto-resolves, so a big clock jump cannot flood the screen. Late cards still appear only during the booking's own slot.
  - (b) The new command `closeOutPastDays(store, locationId)` runs at the start of every `POST /api/ops/tick`, before the engine. It changes rows from earlier business days as follows:
    - booked/confirmed become `no_show`. No fee is charged; card holds and deposits are left as they are with `feePending: true`, so staff can charge, waive or undo. The guest's noShowCount goes up by one, as it does for a manual no-show.
    - arrived-but-never-seated become `finished`.
    - seated visits are finished, along with their reservations.
    - waiting/notified waitlist entries become `left` / `no_response`. I used no_response rather than adding an "expired" reason because `Record<WaitlistLeftReason,…>` in the waitlist UI would break.
  - Each change writes a system audit line containing "auto-closed at end of day", releases its table locks and resolves its alerts. The command is idempotent.
  - Verified: +3 days then tick closes 22 rows, leaving 0 stale live rows, 0 active alerts and 0 locks. At 23:30 on the same day, no-show prompts for res_4…res_10 are still active.
- **stress-01** (fixed). `QUOTE_MAX_MIN = 120` and `quoteCap()` are in lib/domain/waitlist.ts. The cap is 120 minutes or the minutes left until today's last seating, whichever is smaller. A wait over the cap gives minLow = minHigh = cap, `capped: true` and a plain `basis`. A wait under the cap has its range clamped silently. "Seat now" quotes are never capped. With 63 parties ahead the quote is now 120/120 with `capped: true`; before the fix it was 950–965 min. The flag is passed to the stored entry (`quoteCapped`) and to the public /w status (`capped`).
- **stress-03** (cheap bound, as instructed). `buildSnapshot` leaves out reservations, visits and waitlist entries from business days before yesterday. Live rows (booked, confirmed, arrived, seated, waiting, notified) and every future reservation are always kept. Holds and alerts are bounded the same way, and active alerts are always kept. Outbox and audit are capped at the newest 100 rows each (`SNAPSHOT_OUTBOX_LIMIT` / `SNAPSHOT_AUDIT_LIMIT`). The full history stays in the store.
- **glitches-08** (fixed). The snapshot `guests` holds only guests referenced by this location's reservations, visits or waitlist entries in that snapshot. A new location now gets 0 guests; before the fix it got 12.
- **stress-05 / glitches-09** (fixed). The idempotency map stores `{id, fingerprint}`. The fingerprint covers location, normalised startsAt, partySize, guestId, normalised phone and lower-cased email. The same key with a different payload returns 409 `IDEMPOTENCY_CONFLICT`. The same payload, including differences in phone formatting or email case, still replays with 200 and `replayed: true`. This applies to public and staff bookings. STORE_SCHEMA went from 3 to 4, so a running dev server reseeds once.
- **stress-06** (fixed, with one exception).
  - `role` is validated in every command before any write. An unknown role returns 400 `Role must be "owner", "manager" or "host".`
  - `smsConsent: true` with no phone returns 400 on waitlist add and update ("Add a mobile number to send texts.").
  - Every route under `src/app/api` now exports 405 handlers for its unsupported methods, built with `methodNotAllowed()` in http.ts. They return the JSON envelope plus an `Allow` header.
  - Malformed path tokens: when the handler is reached, it returns the JSON 404. **Not fixable here:** `/api/public/reservations/%00%ff` still returns Next's HTML 400, because Next fails to decode the URL before any route handler runs.
- **glitches-10** (fixed). Inside the same-day cutoff, a real slot returns `409 SLOT_TAKEN` (reason `cutoff`, alternatives kept). A time between slots returns 400 VALIDATION. Both carry "Online booking closes 60 minutes before each time. Please call us."
- **glitches-06** (server copy fixed). `INVALID_TRANSITION` messages are now plain language, for example "This reservation was cancelled, so it can no longer be seated." and "This reservation is not here yet, so it cannot be finished right now." `details: {status, action}` is unchanged for code that checks it.

## Files touched

- web/src/lib/domain: `businessDay.ts` (new), `index.ts`, `types.ts`, `scoring.ts` (`seatsOfTables`, `largestUnitSeats`), `status.ts` (undo from seated), `waitlist.ts` (cap); tests `status.test.ts`, `waitlist.test.ts`
- web/src/lib/server: `commands.ts`, `queries.ts`, `store.ts`, `errors.ts`, `http.ts`; tests `commands.test.ts` (3 tests updated for the new behaviour), `qaFixes.test.ts` (new, 24 tests)
- web/src/lib/client/actions.ts (doc comment on `undo` only)
- web/src/app/api/**/route.ts (405 exports), `ops/tick/route.ts` (close-out), `qaFixes.api.test.ts` (new, 8 tests)
- web/src/features/ops/engine/rules.ts, web/src/features/ops/tickTypes.ts

## How to try it

`cd web && NEXT_DIST_DIR=.next-x npx next dev -p <port>`, then:

- `POST /api/walkins {locationId:'loc_demo',partySize:8,tableIds:['tbl_t1'],allowShort:true}` returns 409 party_too_large.
- `POST /api/demo/clock {advanceMin:4320}`, then `POST /api/ops/tick`, returns `closedOut: 22`, and /host is clean. Opening /host does the same, because its ticker calls the tick route.
- The repro script is at /tmp/claude-0/s/577195061450/scratchpad/fix-fix-platform/repro.mjs.

## Known issues / notes

- The stress-03 bound is partial by design. At 425 reservations spread over 45 future days the payload is still about 590 KB, because future days are kept as instructed. Per-day scoping is deferred to Phase 2.
- With the snapshot trim, the host's "previous day" view shows only yesterday; older days are empty. The reservation history in host Detail (`snap.audit` filtered by entity) only sees the newest 100 audit rows.
- An end-of-service capped quote can read 0/0 with `capped: true, capReason: "end_of_service"` after the last seating. The UI should show "no wait estimate / call us" for that case, not "over 2 hours".
- `estimatedSeatAt` for a capped quote is now + cap, so it can have sub-second precision.

## Requests for other batches

- **fix-host:**
  - Map `details.reason === "party_too_large"` on TABLE_UNAVAILABLE (create, seat, move, walk-in) to the server message, and hide "Book anyway" and "Seat anyway". The staff create path now returns TABLE_UNAVAILABLE, not SLOT_TAKEN, so `ReservationSheets` should show `err.message` for it.
  - Use `capped` / `capReason` / `quoteCapped` for the waitlist copy.
  - Seat-toast Undo can call `actions.reservation.undo(id)`.
- **fix-guest:** Read `holdUntil` for the "Running late? We hold your table until 5:50 PM" state. Cancel after the start now returns 409 with "This reservation has already started. Please call us." Read `capped` on `/w` (that file is owned by host).
- **Boss / design-system (proxy owner):** Making `%00%ff`-style malformed paths return JSON needs a `src/proxy.ts` (middleware) rule, which is outside my ownership.
