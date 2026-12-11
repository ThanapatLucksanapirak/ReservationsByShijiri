# feat-host report

Status: DONE. Mock data only, in-memory store, 3 s polling. No commits.

## What was built (/host)
- **Header**: Dinner · date with prev/next day, a "Viewing … · Back to today" chip (other dates are read-only), a seats-in-use, open-tables and covers summary, a Live/Reconnecting marker, search (name, phone 3+ digits, code), alerts slot, "+ Reservation" (phone booking sheet), walk-in slot.
- **Floor** (shared FloorCanvas): table tiles are real buttons with a sentence aria-label. The status is shown by border style, glyph and word, never by colour alone (open solid, reserved dashed, seated tint, over-turn thick, held hatched). Tiles show countdowns ("1:25 left" / "+0:05 over"), the next booking, a progress bar and flags (allergy, VIP, occasion). Round tables are drawn as stadium tiles. Areas show as dashed groups and combos are linked by bars. A grid fallback is used when the seed's plan geometry is too small (the current seed is).
- **Timeline**: per-table rows, a sticky hour header with a "now" chip, a 15-minute grid, booking/visit/hold blocks as buttons, a hatched tail for over-turn visits, conflict and late icons, and auto-scroll to now.
- **Rail**: Upcoming / Waitlist / Seated tabs with counts, a Needs-you stack slot, collapsed "Done tonight" and search results. The row order stays frozen while you interact with it. Each row has one primary action (Arrive → Seat, Clear table) plus a "…" menu (Move, +15 min, Edit time or party, No-show, Cancel, Undo). Chips show Here N min, late, allergy, occasion and "Card hold · mock" / "Deposit · mock".
- **Seat mode** (seat, move visit, move booking): the top 3 suggestions get rank badges, any table can be tapped, and tapping again cycles combos. The bottom SeatBar explains the choice ("Seats 4 (2 spare) · Free until 8:00 PM"), handles the short-turn case ("Tight: T7 is booked at 6:30 PM… Seat anyway" via allowShort) and gives the reason when a table is disabled. Esc cancels and focus returns.
- **Detail** (docked third column at 1440 px, pushed into the rail below that): a reservation view (guest profile link, heads-up strip, actions, staff notes, payment mock with Charge/Waive for a pending fee, policy consent, history from audit) and a table view (seated now, hold release, bookings for the date).
- **Sheets/dialogs**: New reservation (with pacing "Book anyway" on SLOT_TAKEN), Edit time/party (with "Save anyway"), and No-show/Cancel ConfirmDialog. Each states its outcome, and charging the mock fee is opt-in (off by default). Toasts offer Undo for arrive, no-show and cancel.
- **Layout**: no page scroll at 1024x768, 1180x820 or 1440x900. Below 1000 px it switches to a stacked Floor/List switch. Floor/Timeline is saved in localStorage (`shijiri:host:view`).

## Files
web/src/app/host/{page,layout}.tsx; web/src/features/host/{index.ts, HostDashboard, HostContext, HostHeader, FloorView, Timeline, Rail, RailRows, SeatBar, Detail, ReservationSheets, Legend, OverflowMenu}.tsx, {format, floorLayout, tileModel, timelineModel, railModel, seatModel, useActionRunner}.ts, host.test.ts (23 tests).

## How to try
`npm run dev` → /host. Arrive Sofia Nguyen → Seat (T3 is suggested; tap T6 → "Seat at T6"). Seated tab → "…" → Move. Tap T7 on a 4-top → "Seat anyway". On a row, "…" → Mark no-show (with Undo). Use the "+" button for a phone booking. Use the Demo page (or POST /api/demo/clock advanceMin) to see countdowns go over.

## Verification
- lint, typecheck and `npm test` are clean (22 files, 334 tests).
- Playwright at 1180 dark and 1024 light: arrive/seat/move/clear, seat anyway, no-show + undo, cancel with deposit, create a reservation, a clock advance turning tables over. No console errors.
- A keyboard-only flow at 1024 works, including focus return after Esc and detail close.
- 1440 docked, 900 stacked and the next-day read-only view show no horizontal overflow.
- Demo state was reset at the end.

## Known issues
- GuestTags, WalkInButton, AlertsCenter, NeedsYouStack and WaitlistPanel render whatever their owners ship (they were stubs while I worked).
- There is no drag-to-seat and no optimistic updates (actions refresh after they finish).
- The alternatives chips in the SeatBar are hidden below 1100 px (tapping a table again cycles instead).
- Toasts overlap the top bar.

## Requests
- **feat-waitlist / owner of GuestTags**: GuestTags must stay non-interactive (no buttons). It is rendered inside the rail row's open button.
- **core-ui (Sheet)**: the background stays in the accessibility tree while a Sheet is open. Please make it inert / aria-hidden.
- **core-domain**: deriveTableStates shows T1 as "Open" when only 50 min are free before the next booking (it could be "reserved soon"), and suggestions include a held table (P2). Please exclude held tables or flag them.
