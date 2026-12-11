# feat-guest report

Status: DONE. The guest booking flow (`/book`) and the manage / cancel page (`/r/[token]`) work end to end on the mock location (`loc_demo`). Everything uses the in-memory store. Payments go through a labelled MOCK test-card button, and messages go to the demo outbox.

## What I built

**/book** has four steps (Where → When → Details → Reserve) and then a Confirmation screen. All state is in the URL: `?loc=&date=&party=&time=&step=` (the confirmation adds `&token=`). Refresh, browser Back and deep links all work.
- **Where.** Shows `usePublicLocations()` cards: name, Demo badge, address and hours. It is skipped when there is only one location or the URL has `?loc=`. In that case the step counter shows "of 3", and the location name, Demo badge and a "Change" link sit under the heading.
- **When.** One screen with:
  - A party Stepper from `minPartySize` to `max+1`, shown as "9+".
  - A 14-day date strip in the location's zone (`today`..`lastBookableDate`). It is a radiogroup with arrow, Home and End keys. Closed days show "Closed". "More dates" opens a Sheet with a native date input.
  - Time chips (48px) grouped by service period. Unavailable chips stay visible but disabled, with a reason word (Passed / Too soon / Full / Not open yet / Closed) and a longer accessible name.
  - These states: call-us card with a `tel:` link, closed day, fully booked with one-tap alternatives, nothing available (call), skeleton while loading, and an error Banner with Try again.
  - The turn length ("about 2 hours"), a time-zone note when the device zone is different, a polite live region, and a "few times remain" note.
  - Continue is never disabled. With no time chosen it focuses the times and announces "Choose a time to continue".
  - If the date was defaulted and has no openings, the picker jumps to the first alternative date.
- **Details.**
  - Fields: first/last name, mobile (`type=tel`, autocomplete, formatted on blur), email, "booking for someone else" Switch (adds "Booked by X." to notes), occasion Select, allergy and preference checkboxes plus kitchen details (written into `dietary` in the fixed guest-flow format), notes, and a separate unchecked SMS consent checkbox. There is no marketing checkbox.
  - Validation runs on submit and then live per field. An error summary Banner links to each field, and focus moves to the first invalid field.
  - The form is kept in `sessionStorage` until the booking completes.
- **Reserve.**
  - A summary with Edit links, then `policyText` verbatim, plus two lines I compute: the party total and the free-cancel deadline (startsAt minus `cancelWindowHours`, in the location zone, with an "inside the window" variant).
  - A required unchecked `POLICY_CHECKBOX_LABEL` checkbox.
  - A MOCK card panel ("Demo - Square is not connected...") with one aria-pressed button, "Use test card •••• 1111". It shows a 600 ms "Saving card…" state, can be toggled off, and announces the change. There are no card inputs anywhere.
  - The primary button reads "Reserve table" or "Pay $120 and reserve". It shows a loading state, and both a ref guard and ONE idempotency key per (slot, party) block double taps. The key is kept in state and renewed when the slot changes.
  - Error handling:
    - `SLOT_TAKEN` opens a Sheet listing same-day alternatives and `otherDates`. Picking one updates the URL time, gets a new key, keeps the agreement and card, and focuses the summary.
    - `VALIDATION` sends the field errors back to Details (`guest.*`, `notes`, `dietary`) or shows them on the agreement / card.
    - Any other error shows a Banner with `e.message`.
- **Confirmation.**
  - A check mark and "Your table is set for {tonight|tomorrow|Saturday|Saturday, December 19}, {Name}." with the occasion line.
  - A details card: date and time with the zone label, party, an address link to maps, code, and a mock payment line. The free-cancel reminder sits under it.
  - Buttons: "Add to calendar" (a Sheet offering a `.ics` Blob download or a Google Calendar link) and "Manage or cancel" (`/r/<token>`).
  - A demo outbox note linking to `/ops`, and a `tel:` link.
  - It is reached with `router.replace`, so Back does not reopen Reserve. The saved form is cleared.

**/r/[token]** is a client component using `usePublicReservation`.
- Heading, StatusPill (`kind` = status) and details card. The heading gets focus on load and after any change of state.
- When `canModify`:
  - "Your requests" rows (occasion / dietary / notes) open Sheet editors that call `actions.booking.modify`, then show a toast.
  - "Change date, time or party size" reuses `WhenPicker` with `{ token }`. The current slot is labelled "Current".
  - A party change that would switch payment rule is blocked with a call-us note. Inside the cancel window, the change row is replaced by "Changes within N hours are handled by phone".
  - On SLOT_TAKEN the sheet shows a message and clears the time. On success there is a toast: "Your reservation is now …".
- Cancel goes through a ConfirmDialog that states the outcome before confirming (free / deposit refunded / late fee banner / deposit forfeited, with matching button labels). After cancelling, the page shows `outcome.message`.
- Other states: cancelled, seated/arrived, finished, no_show, passed, loading skeleton, NOT_FOUND (heading plus "Make a new reservation"), and a network error with Try again. Add to calendar is offered on upcoming bookings. There is no "I'll be there" control.

## Files (all in owned paths)

- `web/src/app/book/page.tsx`, `web/src/app/book/layout.tsx` (GuestShell kept)
- `web/src/app/r/[token]/page.tsx`, `web/src/app/r/[token]/layout.tsx` (GuestShell kept)
- `web/src/features/booking/`:
  - `index.ts`, `BookFlow.tsx`, `WhenPicker.tsx`, `DateStrip.tsx`, `TimeChips.tsx`, `DetailsStep.tsx`, `ReserveStep.tsx`, `SlotTakenSheet.tsx`, `Confirmation.tsx`, `ManageReservation.tsx`, `ReservationCard.tsx`, `parts.tsx` (StepHeader, ActionBar, LiveRegion, SectionLabel)
  - Pure modules: `url-state.ts`, `ics.ts`, `details.ts`, `text.ts`
  - Tests: `url-state.test.ts`, `ics.test.ts`, `text.test.ts` (26 tests)

## How to try it

1. Start a dev server and open `/book` at 390 px.
2. Pick a day, then a time, then Continue.
3. Fill in the details and Continue.
4. Tick the agreement, tap "Use test card", then Reserve.
5. On the confirmation, open "Manage or cancel" to change or cancel.

Shortcuts:
- Party of 6 or more gives a deposit ("Pay $120 and reserve" for 6).
- Party 9 shows the call-us card.
- Deep link example: `/book?loc=loc_demo&party=2&date=2026-12-12&time=19:30`.

## Verification (all run on my server, :3111, `.next-feat-guest`)

- `npm run lint`: clean. `npm run typecheck`: clean. `npm test`: 22 files, 334 tests passed (26 of them mine).
- Playwright at 390x844, light AND dark, script at `/tmp/claude-0/s/577195061450/scratchpad/feat-guest/e2e.js`:
  - Book for 2 (card hold) → confirmation. The `.ics` download includes VEVENT and CRLF line endings.
  - Manage link → change 7:30 to 8:00 PM (toast) → cancel. The dialog said "There's no charge to cancel." → cancelled state.
  - Book for 6 → "Pay $120 and reserve" → "Deposit paid (test) · $120".
  - Party 9 → call-us card with `tel:5550100199`.
  - **Double-click Reserve → exactly 1 new reservation** (counted via GET /api/state?locationId=loc_demo).
  - **SLOT_TAKEN**: I filled 8:00 PM for party 8 through the API, then tapped Pay in the UI. The sheet appeared, I picked 7:15 PM and the booking succeeded.
  - Deep link to `step=reserve` without details lands on Details and the URL is pinned to `step=details`.
  - Unknown token → "We couldn't find that reservation".
  - The only console errors were the expected 409/404 resource lines. There were no page errors.
- Empty-submit validation focused `#bk-first-name`. Keyboard order on When: Change → − → + → date radiogroup → More dates → Lunch times → Dinner times → Continue. `document.title` updates per step.
- Horizontal overflow at 320 / 390 / 1024 / 1180 / 1440: none on /book steps. I looked at screenshots at 390 (light and dark), 1024 and 1440.
- At the end I ran POST /api/demo/reset and killed the server by PID.

## Known issues / notes

1. **Spec conflict.** The task says unavailable chips stay visible and disabled with a reason. DESIGN.md / guest-flow say "show only available". I followed the task: unavailable chips have no fill, a hairline outline and a reason word. Today's past times therefore show as "Passed" chips. If Boss prefers, filtering `reason === "past"` is a one-line change in `WhenPicker`.
2. With a simulated 200% text size at **320 px**, the Guests stepper row is 9 px too wide. The Stepper primitive cannot shrink. 390 px at 200% is fine.
3. The domain `formatDuration` labels turns "2 h". The guest copy uses my `formatTurn` ("2 hours", "2½ hours").
4. Time-chip groups are labelled by matching `PublicHours` seating windows, because `SlotOption` carries only `servicePeriodId` and the public hours have no ids. "Weekend Lunch" is shown as "Lunch".
5. The Service line (optional) was not built.
6. The ConfirmDialog primitive renders the destructive button before "Keep reservation" in the DOM. Initial focus is on Keep, as the primitive specifies.
7. A reservation is shown as "passed" when it is `booked`/`confirmed`, `canModify` is false and the demo clock is past `startsAt`.

## Requests

- core-domain / Boss (optional): add `servicePeriodName` to `SlotOption` (or ids to `PublicHours`) so chips do not have to guess the group label.
- core-ui (optional): let `Stepper` wrap or shrink at very narrow widths with large text.
- Boss: decide on note 1 (show or hide unavailable chips).
