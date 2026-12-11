# Phase 1 status (end of build)

Date: 2026-12-11. Author: Boss.

Phase 1 of `docs/PLAN.md` is built: a usable, clickable reservation app on **mock data**, with one mock location ("Shijiri Demo") and a working location switcher. Nothing is permanent: all data is in server memory and resets on restart or with **Reset demo data**. There is no real database, payment, SMS, email or sign-in.

How to run it (including the Debian server): `web/README.md`.

## What works, by screen

| Screen | What works |
|---|---|
| `/` Home | Links to every screen, mock ribbon, light and dark. |
| `/book` Guest booking (phone) | Location, party size, date and time, details, mock "Square card hold" (test card button, no card fields), confirmation. "Today" chip, "Next available" jump, sold-out notes. A time in the URL is re-checked. A double tap on Reserve sends one booking. |
| `/r/<token>` Manage reservation | View, change, cancel. Free-cancel window. Late state ("Running late? We're holding your table until ...") and passed state. Late cancels are refused with "please call us". |
| `/w/<token>` Waitlist status | Live position and quote, leave the list. Long quotes read "More than 2 hours". |
| `/host` Host stand (tablet) | Floor and timeline, rail (Upcoming, Waitlist, Seated), Arrived, Seat with a suggested table, Undo on seat (toast button or Ctrl/Cmd+Z), walk-ins, waitlist add / notify / seat, staff reservations, compact "Needs you" alerts, detail panel, search. No page scroll at 1024x768, 1180x820 or 1440x900. Keyboard focus moves to the next action after each step. |
| `/admin` Settings | Locations (add more mock ones), details, hours, floor layout and combinations, turn times, booking rules, payments (mock), staff. Validation with one message per problem. Unknown ids return a real 404. |
| `/ops` Demo tools | Demo clock (step, presets, exact time, back to real time), time rules and alerts, online-booking status, mock outbox with phone preview, activity log, reset. |
| `/design` | Design-system gallery. |
| Engine and API | Availability, table scoring and combinations, turn times, kitchen pacing, holds, waitlist quotes (capped at 2 hours), late / no-show / over-turn / conflict rules, end-of-day close-out, idempotent booking, audit log. 27 API routes. Every operational record carries `locationId`. |

## Test results (final run)

| Check | Result |
|---|---|
| `npm run typecheck` | clean |
| `npm run lint` | clean |
| `npm test` (vitest) | 31 files, 472 tests, all passed |
| `npm run e2e` (smoke) on `next dev` | 9 passed, 0 failed, 0 skipped, no browser console errors |
| `next build` + `next start` + smoke | build OK, 9 passed, 0 failed, 0 skipped |

QA round: 5 testers filed 60 findings (no blockers, 13 majors after merging duplicates). 5 fix batches ran, then each was re-verified by a separate agent. All majors are fixed. The open items below are what remains.

Fixed in this wrap-up:
- Smoke step 5 (waitlist add and notify through the host UI) was skipped because the button's name changed to "Add to waitlist". The selector is updated and the step passes.
- Timeline: an hour label at the very start of the timeline was half hidden under the table column. It is now left-aligned.
- README: Debian server instructions, a systemd example, corrected demo steps.

Re-checked in this wrap-up, because re-verifiers could not confirm them:
- Ctrl/Cmd+Z undo from a toast works ("Undone. Mason Clark is confirmed again.").
- The Floor / Timeline control is one Tab stop with arrow keys.

## Open issues

Severity: **major** = fix before real guests use it; **minor** = visible but harmless in a demo; **decision** = needs the owner.

| # | Severity | Issue |
|---|---|---|
| 1 | major (Phase 2) | No sign-in or roles. Staff pages and staff APIs are open. Keep the server on a LAN or VPN. |
| 2 | major (Phase 2) | Data is in one process's memory: lost on restart, and only one server instance may run. |
| 3 | major (Phase 2) | `/api/state` sends the whole location snapshot on every 3 s poll. About 590 KB at 425 future reservations. Only a cheap bound is in place (history before yesterday dropped; outbox and activity log capped at 100). |
| 4 | major (Phase 2) | Rules only run while a staff page is open (the browser drives the tick). |
| 5 | minor | The host can look back one day only, and the detail history shows the newest 100 activity rows (a side effect of item 3's bound). |
| 6 | minor | After the last seating, a waitlist quote comes back as 0 minutes, capped, reason `end_of_service`. The UI shows "Over 2 hours" for it. It should say "No more seating tonight". |
| 7 | minor | A malformed URL such as `/api/public/reservations/%00%ff` gets Next's HTML 400 page, not JSON. Fix needs a rule in `src/proxy.ts`. |
| 8 | minor | Some small controls are 28–36 px tall on screen and rely on an invisible 44 px hit area: sheet Close, "Expand" on Needs you, review-step Edit, "Change location", admin delete chips, switches (51x31). Hit tests pass; they are not visibly 44 px. |
| 9 | minor | axe still reports label-in-name mismatches (22 nodes on `/host`, 5 on `/ops`, 1 on `/admin`). Most are false positives where the label starts with the visible text; they were not checked one by one. |
| 10 | minor | Admin floor editor at 1180 px is narrow (about 624 px of content) and the table inspector sits below the canvas. Needs a shell breakpoint redesign. |
| 11 | minor | After the server refuses a late guest cancel, the dialog still shows "Cancel and accept the fee" until it is closed. |
| 12 | minor | When a URL time is no longer offered on `/book`, a screen reader may hear the notice twice. |
| 13 | minor | At 200% text size, text inside the fixed-size host floor tiles overflows the tile (the page itself does not overflow). |
| 14 | minor | "Keep waiting" on a no-show prompt hides it for good. Walk-in seating has no Undo. A walk-in does not cancel an active seat mode. Browser Back is unguarded in admin with unsaved changes. |
| 15 | minor | `/host` on a phone: the floor scrolls sideways at a fixed 600 px width. The host stand is a tablet screen. |
| 16 | minor | `/w/dev-harness` is a developer page that ships in the build. Remove it before any public deployment. |
| 17 | minor | Only Chromium was tested. Safari and a real iPad were not. Service periods past midnight are not supported. |
| 18 | decision | Accent colour is indigo (`#3B4BC8`) per `DESIGN.md`, not system blue (`#007AFF`) as the build brief said. A swap needs a contrast re-check on every surface. |
| 19 | decision | Guest pages use grey cards on white; staff pages use white cards on grey. Deliberate in `DESIGN.md`; say if you want them the same. |
| 20 | decision | At 1180 px and wider, `/admin` and `/ops` scroll inside the content area, not the window, so the sidebar and clock stay fixed. |
| 21 | decision | Home section label sits at the 16 px list margin (iOS style), not at the text edge. One-class change if wanted. |

## Recommended next steps toward Phase 2

1. **Owner review of the demo.** Run the 5-minute guided demo in `web/README.md` on the Debian box with a tablet and a phone. Settle items 18–21.
2. **Supabase on the Debian server.** Self-host Supabase (Postgres, Auth, Realtime) with Docker Compose. Put migrations in the repo. Schedule nightly `pg_dump` backups to another disk or machine.
3. **Schema from the Phase 1 types.** `web/src/lib/domain/types.ts` is the starting point: locations, tables, combinations, service periods, guests, reservations, visits, waitlist entries, payments, outbox, audit. Keep `location_id` on every operational table and add row-level security by location.
4. **Database locks against double booking.** Replace the in-memory table locks with a `reservation_tables` table that has an exclusion constraint (`btree_gist`): `EXCLUDE USING gist (table_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (active)`. Do booking, seating and moves in one transaction, and map a constraint violation to the existing `SLOT_TAKEN` / `TABLE_UNAVAILABLE` errors. Keep the idempotency key as a unique column.
5. **Swap the store behind the same commands.** `src/lib/server/commands.ts` and `queries.ts` are the only code that touches the store. Give them a repository interface, keep the in-memory one for tests and demos, and add the Postgres one. The 472 unit tests and the smoke test then cover both.
6. **Scoped reads and push.** Replace the full `/api/state` snapshot with per-day queries and Supabase Realtime (or SSE) in place of the 3 s poll. This closes items 3 and 5.
7. **Auth and roles.** Supabase Auth for staff (owner, manager, host), with a PIN quick-switch on the host tablet. Check the role on the server for every staff route. Guest links stay token-based.
8. **Server-side scheduler.** Move the rule tick from the browser to the server (`pg_cron` or a small worker), so rules run when no staff page is open.
9. **Real integrations, one at a time, behind the existing mocks.** Square (card on file, no-show fee, deposits) in sandbox first; then SMS and email with the outbox kept as the log. Add consent and opt-out handling before the first real text.
10. **Before real guests:** fix items 6, 7, 11 and 16; test on Safari and a real iPad; put the app behind HTTPS (Caddy or nginx) on the Debian box; add error logging.

## Where things are

- Plan and decisions: `docs/build/BOSS_PLAN.md`. QA brief: `docs/build/QA_BRIEF.md`. Triage: `docs/build/TRIAGE.md`.
- Agent reports: `docs/build/reports/` (build, QA, fix and re-verify). Log: `docs/build/BOSS_LOG.md`.
- Design rules: `DESIGN.md` and `docs/design/`.

Housekeeping at hand-off: no dev servers are running; all `.next-*` build directories are removed; `node_modules`, `.next*`, `*.tsbuildinfo`, `test-results` and `playwright-report` are gitignored. Nothing was committed by agents.
