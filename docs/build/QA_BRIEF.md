# QA Brief — Phase 1 clickable app (mock data)

Written by Boss at Checkpoint 2. This is what the QA agents test. The app is integrated and green
(typecheck, lint, 426 unit tests, production build, 8/8 smoke steps, full cross-feature walk-through).

Read `/DESIGN.md` (binding design language), `docs/design/guest-flow.md` and `docs/design/host-admin.md`
before judging look or wording. `web/README.md` has the longer operating notes.

## 1. Ground rules for testers

- **Do not commit or push.** Do not edit app code: report findings in
  `docs/build/reports/<yourlabel>.md` (severity, route, viewport, steps, expected, actual, screenshot path)
  and append one line to `docs/build/BOSS_LOG.md`.
- **Run your own server on your own port and build dir** (never plain `next dev` / `next build`):

  ```bash
  cd /home/user/ReservationsByShijiri/web
  NEXT_DIST_DIR=.next-<yourlabel> node node_modules/.bin/next dev -p <yourport> & echo $!
  # ... test http://localhost:<yourport> ...
  kill <that PID>
  ```

- **Each server has its own in-memory data**, so testers do not affect each other. Reset whenever you want:
  `curl -X POST http://localhost:<port>/api/demo/reset`, or `/ops` › Reset demo data.
- Playwright + Chromium are preinstalled (`require('playwright')`, `chromium.launch()`). Keep scripts and
  screenshots under `/tmp/claude-0/s/577195061450/scratchpad/<yourlabel>/`, not in the repo.
- Existing checks you can re-run: `npm run typecheck`, `npm run lint`, `npm test`,
  `BASE_URL=http://localhost:<port> npm run e2e` (resets the data at start and end).

## 2. What the app is

A reservation system for a small restaurant group. Phase 1 is a usable clickable app on **mock data**:

| Thing | Phase 1 reality |
|---|---|
| Data | In-memory store in the server process. A restart or Reset restores the seed. Nothing is permanent. |
| Locations | ONE seeded mock location, **Shijiri Demo** (`loc_demo`, America/New_York, 10 tables / 30 seats: T1–T8 in the Dining Room, P1–P2 on the Patio). The location switcher is live; Admin can add more mock locations. |
| Payments | MOCK Square. A "Use test card •••• 1111" button. There must be **no card-number input anywhere**. Nothing is charged. |
| SMS / email | MOCK outbox at `/ops`. Nothing is sent. |
| Sign-in | None. Staff pages are open (known, by design for Phase 1). |
| Sync | Every screen polls about every 3 s, so a second device sees changes within a few seconds. |
| Clock | A **demo clock**. Fresh start / reset = **today 5:40 PM** location time, mid dinner service. |

## 3. Routes

| Route | What it is | Target viewport |
|---|---|---|
| `/` | Home: links to every screen | any |
| `/book` | Guest booking: (Where) → When → Details → Reserve → Confirmation. State is in the URL: `?loc=&date=&party=&time=&step=` | phone 390x844 (also desktop) |
| `/r/<token>` | Guest manage page: view, change party/date/time, edit requests, cancel | phone |
| `/w/<token>` | Guest live waitlist status; leave the list | phone |
| `/host` | Host stand: floor, timeline, rail (Upcoming / Waitlist / Seated), seat mode, walk-ins, Needs-you cards, alerts bell. Dark by default with a toggle | iPad 1180x820 and 1024x768, laptop 1440x900 |
| `/admin` | Locations list + Add location | laptop 1440x900, iPad |
| `/admin/locations/<id>/<section>` | Location editor. Sections: `details`, `hours`, `floor`, `turn-times`, `booking` (Booking rules; `booking-rules` redirects here), `payments`, `staff` | laptop, iPad |
| `/ops` | Demo tools: demo clock, online-booking status, alerts log, mock outbox (`/ops#outbox`), activity log, reset | laptop, iPad |
| `/design` | Design-system gallery (every primitive, every state) | laptop |
| `/w/dev-harness` | Developer harness for the waitlist panel and walk-in button (clearly labelled; not a product screen) | any |
| anything else | 404 page | any |

The API lives under `/api/*` (staff: `state`, `reservations`, `visits`, `waitlist`, `walkins`, `tables/suggest`,
`holds`, `alerts`, `guests`, `locations`, `ops/tick`, `demo/clock`, `demo/reset`; guest: `public/locations`,
`public/availability`, `public/reservations`, `public/waitlist`). Contract: `docs/build/BOSS_PLAN.md` §3.

### Seeded links (valid after every reset)

| Link | State |
|---|---|
| `/r/demo05a2a4428f` | Lucas Brown, 6:00 PM, party of 2, booked, card hold |
| `/r/demo0772373091` | Ethan Patel, 7:00 PM, party of 6, deposit $120 (mock) |
| `/r/demo095cd8787f` | Isabella Reyes, 8:00 PM, party of 5, no payment (staff booking) |
| `/r/demo04394c9181` | Mason Clark, 5:30 PM, already 10 min late ("passed") |
| `/r/demo01a2473544` | Noah Kim, seated |
| `/r/demo11c7e16876` | Olivia Sato, cancelled |
| `/r/demo12abf70e0f` | Liam Chen, no-show |
| `/w/demowait1a0ae1a52` | Quinn, party of 2, **table ready** (notified) |
| `/w/demowait2c31e2501` | Harper, party of 2, waiting |
| `/w/demowait344f97435` | Diaz family, party of 4, waiting, running longer than quoted |
| `/r/nope12345` and `/w/nope12345` | unknown-link states |

Seed at 5:40 PM: 12 reservations tonight (3 seated incl. one walk-in on P1 that is 5 min over, 1 arrived,
1 late, upcoming through 8:30 PM, 1 cancelled, 1 no-show), 8 on other days, 3 waitlist parties, 1 hold on P2
from 8:00 PM, 1 active "late arrival" alert.

## 4. Key flows to test

1. **Guest books → host sees it.** `/book` at 390x844: pick party, date, time; fill details; tick the
   policy box; tap "Use test card •••• 1111"; Reserve. Confirmation shows "Your table is set…", Add to
   calendar, "Manage or cancel". Within ~3 s the booking is in `/host` › Upcoming, and a confirmation SMS and
   email are in `/ops#outbox`.
   - Party of 1–5 = card hold (no-show fee $25/guest, free cancel until 24 h before). Party of 6–8 = deposit
     $20/guest ("Pay $120 and reserve"). Party of 9+ = "call us" card.
   - Double-tapping Reserve must create exactly one booking. Refresh, Back and deep links must keep state.
   - Tonight, online booking closes 60 min before a slot (same-day cutoff): at 5:40 PM the first bookable
     time is 6:45 PM.
2. **Guest manages.** From the confirmation link: change time (current slot marked "Current"), edit
   occasion / dietary / notes, cancel. The cancel dialog states the outcome before confirming. Host and
   outbox update.
3. **Host arrives and seats.** `/host`: Arrive → row shows "Here N min" and the action becomes Seat → seat
   mode: suggested tables are numbered on the floor, a bottom bar explains fit; tap any table; "Seat
   anyway" appears when the table is free for less than the full turn. Esc cancels. Toasts offer Undo.
   Also: move a seated party, clear a table, mark no-show (mock fee is opt-in, unticked), cancel, new phone
   reservation ("+ Reservation"), edit time/party, day navigation (other days read-only), search, Floor /
   Timeline toggle, table detail, reservation detail (docked third column at 1440, slides over the rail
   below that).
4. **Walk-in and waitlist.** "+ Walk-in" → party size (keys 1–8 work) → one of: "Seat now at …", a list of
   tables free for a shorter stay with "Add to waitlist" as the main action, or "No table" with a live
   quote and the waitlist form. Waitlist tab: Notify (mock SMS in the outbox, guest page flips to "table
   ready"), Seat, Edit, Remove with reason + Undo, "Done tonight". Open the guest link `/w/<token>` on a
   second (phone-size) context and watch it follow.
5. **Admin edit changes behaviour.** `/admin/locations/loc_demo/turn-times`: change "parties of 1–2" from
   2 h to 1 h 30 min, Save. `GET /api/public/availability?locationId=loc_demo&date=<tomorrow>&partySize=2`
   now reports `durationMin: 90` and `/book` says "yours for about 1½ hours". Also try: Booking rules › max
   online party; Hours › last seating; Payments › deposit amount (live wording preview, policy version
   bump); Floor › add / drag / keyboard-nudge a table (it appears on `/host`), deleting a table that has
   bookings is blocked with the bookings named. Unsaved-changes bar, link guard and "another device saved"
   notice.
6. **Second location.** `/admin` › Add location → it appears in the staff location switcher, in `/book`
   step "Where", and `/host` shows an empty floor for it. Data must never leak between locations.
7. **Demo clock and time rules.** `/ops` (or tap the clock chip in the staff bar): +5 / +15 / +1 h, presets,
   exact time, Use real time. Expected from the seed: 5:40 late card for Clark; 5:47 waitlist no-reply
   (Quinn); 5:50 no-show prompt replaces the late card; 6:00 P2 hold released; over-turn alerts as tables
   run past their turn. Needs-you shows at most 3 cards; the bell counts warnings and critical only.
8. **Reset.** `/ops` › Reset demo data (confirm) → 20 reservations, 3 waitlist parties, original settings,
   clock back to 5:40 PM, added locations gone.

## 5. Demo controls (quick reference)

| Control | Where | API equivalent |
|---|---|---|
| Reset demo data | `/ops` | `POST /api/demo/reset` |
| Move the clock | `/ops`; clock chip in staff bar links there | `POST /api/demo/clock` with `{advanceMin}`, `{setTo: ISO}` or `{useRealTime: true}` |
| Run the time rules now | automatic every ~5 s while a staff page is open, and after each clock change | `POST /api/ops/tick` (idempotent) |
| Read mock SMS / email | `/ops#outbox` (filter, search, preview with clickable `/r/` and `/w/` links) | `outbox` in `GET /api/state?locationId=loc_demo` |
| Whole staff snapshot | — | `GET /api/state?locationId=loc_demo` |
| Light / dark | follows the system; `/host` is dark by default with a sun/moon toggle; `/design` has a picker | Playwright `colorScheme` |

## 6. What to check (by tester focus)

- **Usability:** can a first-time host seat a reservation, seat a walk-in and run the waitlist without
  instructions? Is the next action always obvious? Is every destructive action confirmed with its outcome
  stated? Are empty, loading and error states helpful?
- **Design language:** Apple-like simplicity per `/DESIGN.md`: system font, generous whitespace, large
  titles, grouped inset lists, segmented controls, 10–16 px radii, hairlines, translucent bars, restrained
  colour (status only), consistent across guest / host / admin / ops. Light and dark both. No horizontal
  scroll at 390x844 (guest), 1024x768, 1180x820, 1440x900. `/host` must fit without page scroll at
  1024 / 1180 / 1440.
- **Accessibility (WCAG 2.1 AA):** keyboard-only for every flow (visible focus, logical order, Esc closes,
  focus returns to the opener, page behind an open sheet is inert); labels and names on every control;
  status never by colour alone; contrast in light and dark; 44 px targets; 200% text / 320 px reflow;
  `prefers-reduced-motion`; live announcements are useful, not noisy; headings in order.
- **Stress / concurrency:** many parallel bookings for the last table (exactly one may win, others get
  409 `SLOT_TAKEN`); two hosts seating the same table; rapid double clicks; a full night (fill every table,
  then walk-ins and waitlist); 50+ waitlist entries; long names / notes / emoji / RTL text; clock jumps
  across midnight and several days; reset during use; invalid API bodies (expect 4xx JSON, never a 500 or a
  crash); a long-running poll session (memory, console errors).
- **Glitches:** console errors (expected noise: the browser's own "Failed to load resource" lines for
  intended 404 / 409), hydration warnings, layout shift on poll, flicker, sheets or typed text closing on
  refresh, stale data after actions, broken Back / refresh / deep links, timezone errors (set the browser
  to a zone other than New York: all times must stay in location time).

## 7. Known limitations (do not report these as bugs)

Mock by design:
- Payments are mock (test-card button only). Holds, deposits, fees and refunds are labels, not money.
- SMS and email are mock (outbox only). SMS replies do not exist.
- Data is in memory in one server process: restart = seed. No database, no sign-in, no roles enforced
  (the "Viewing as" role switch in Admin › Staff is a placeholder).
- The time rules only run while a staff page is open (the browser drives the tick).

Known gaps, already logged:
- No drag-to-seat on the host floor; rows and tiles update after the action completes, not optimistically.
- Opening Walk-in while seat mode is active leaves seat mode active behind the sheet.
- Toasts appear top centre and can briefly cover the top bar or the title of an open sheet.
- `/host` below 1000 px (phones) is a fallback layout with a Floor / List toggle: tiles truncate at 390.
- A dismissed alert never returns for the same booking or table ("Keep waiting" hides a no-show prompt
  for good).
- No Undo for walk-in seat, waitlist seat / add / notify. "Notify again" is two requests.
- Admin: the browser Back button is not guarded for unsaved changes (links and tab close are). The editor
  follows the location in the URL, not the shell's location switcher. Service periods past midnight are
  not supported.
- Guest: changing a booking inside the free-cancel window, or to a party size with a different payment
  rule, is "please call us" by design. The optional service line is not built. At 320 px with 200% text
  the Guests stepper row overflows by about 9 px.
- Seat suggestions may rank P2 (held from 8:00 PM) first for a party of 2 early in the evening: correct by
  the engine, because the turn ends before the hold starts.
- Only Chromium has been tested.

## 8. Changes made at Checkpoint 2 (re-test these)

- Open sheets and dialogs now make the page behind them **inert** (not reachable by Tab or screen reader);
  toasts stay usable (Undo works while a sheet is open).
- `/ops` no longer scrolls sideways at 390 px. `/ops#outbox` jumps to the outbox ("See Demo outbox" links
  use it).
- Guest time chips: times that have passed or are inside the same-day cutoff are **hidden**; fully booked
  times stay visible, disabled, with a reason.
- Host rail rows: guest tags (VIP, Regular…) moved to the chips line, so names no longer truncate; the
  allergy is shown once.
- `/w/<token>` shows "We'll text you…" only when the guest left a number and agreed to texts; otherwise
  "Keep this page open…".
- Server bumps a payment rule's policy version when its wording changes; the activity log shows clock
  jumps in local time; time slots carry their service-period name; home page tab title.
