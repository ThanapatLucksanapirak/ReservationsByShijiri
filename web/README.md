# Shijiri Reservations: Phase 1 web app (mock)

This is a clickable reservation system for a small restaurant group. It covers guest booking, the host stand, waitlist and walk-ins, admin settings, and time rules. Phase 1 runs on **mock data only**:

- **Nothing is permanent.** All data lives in an in-memory store inside the server process (`src/lib/server/store.ts`). A restart, a redeploy or **Reset demo data** brings back the seed.
- **One process only.** The store is a single object in server memory. Run exactly one `next dev` or `next start` process per demo. Do not use serverless or multi-instance hosting, because each instance would have its own data.
- **One mock location**, "Shijiri Demo" (`loc_demo`, America/New_York, 10 tables / 30 seats). The location switcher is live and Admin can add more mock locations.
- **Mock Square.** Card holds and deposits go through a clearly labelled "Use test card •••• 1111" button. No card fields exist anywhere and nothing is charged.
- **Mock outbox.** Every SMS and email is written to an outbox that you can read at `/ops`. Nothing is ever sent.
- **No sign-in.** Staff pages and staff APIs are open. **Do not expose this server to the public internet.** Keep it on localhost or a trusted LAN or VPN.

The design follows `/DESIGN.md` (binding) and `docs/design/` (`tokens.css`, `guest-flow.md`, `host-admin.md`). It uses an Apple-like visual language: system font, grouped lists, segmented controls, light and dark modes, and 44 px targets. The plan and its decisions are in `docs/build/BOSS_PLAN.md`.

## Prerequisites

- Node.js **22** (`node --version`) and npm.
- For the end-to-end smoke test: Playwright with Chromium. On the dev box it is preinstalled globally (`require('playwright')` works). Elsewhere, run `npm i -g playwright@1.63.0 && npx playwright install chromium`.

## Install

```bash
cd web
npm ci            # or: npm install
```

## Run in development

Every developer, agent or tester uses **their own build directory and port**, so several servers can run side by side without fighting over `.next`:

```bash
cd web
NEXT_DIST_DIR=.next-me node node_modules/.bin/next dev -p 3115 & echo $!   # prints the PID
# ... use http://localhost:3115 ...
kill <that PID>                                                          # stop exactly your server
```

- `next.config.ts` reads the build directory from `NEXT_DIST_DIR` (default `.next`).
- Start the server with `node node_modules/.bin/next` rather than `npx next`. Then the printed PID is the server process itself, and `kill <pid>` stops it cleanly.
- Plain `npm run dev` also works (port 3000, `.next`) when you are the only one on the machine.

## Run on the Debian server

Phase 1 needs only Node.js 22 and npm on the server. There is no database and no other service.

```bash
# once: Node 22 (NodeSource), then the code
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs
git clone <this repo> && cd ReservationsByShijiri/web
npm ci

# build, then start ONE process on the port you want (3000 here)
NEXT_DIST_DIR=.next-prod npx next build
NEXT_DIST_DIR=.next-prod npx next start -p 3000 -H 0.0.0.0
```

Then open `http://<server-ip>:3000` from the tablet or laptop on the same LAN or VPN.

- **Port:** change `-p 3000` to any free port. `-H 0.0.0.0` listens on every interface; use `-H 127.0.0.1` to keep it to the server itself (for example behind an SSH tunnel or a reverse proxy).
- **Use the same `NEXT_DIST_DIR` for `build` and `start`.** `start` serves whatever `build` wrote to that directory.
- **Data is mock and in memory.** Stopping or restarting the process resets everything to the seed. Nothing is written to disk.
- **No sign-in yet**, so do not open the port to the public internet (see the top of this file).
- **After `git pull`:** run `npm ci`, build again, then restart the process.
- The server must keep correct time (`systemd-timesyncd` or `chrony`), because the demo clock is an offset from the real clock.

To keep it running after you log out, use a systemd unit that runs exactly **one** instance. Example `/etc/systemd/system/shijiri-demo.service` (adjust `User` and the paths):

```ini
[Unit]
Description=Shijiri Reservations (Phase 1 mock)
After=network.target

[Service]
User=shijiri
WorkingDirectory=/home/shijiri/ReservationsByShijiri/web
Environment=NODE_ENV=production
Environment=NEXT_DIST_DIR=.next-prod
ExecStart=/usr/bin/node node_modules/.bin/next start -p 3000 -H 0.0.0.0
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now shijiri-demo
sudo systemctl restart shijiri-demo     # also resets the demo data
journalctl -u shijiri-demo -f           # logs
```

A quick demo without a build also works: `NEXT_DIST_DIR=.next-demo npx next dev -p 3000 -H 0.0.0.0` (slower first page loads).

## Screens

| URL | What | Device it targets |
|---|---|---|
| `/` | Home: links to every screen | any |
| `/book` | Guest booking: where, when, details, reserve (mock card), confirmation | phone (390x844); also works on desktop |
| `/r/<token>` | Guest: view, change or cancel a reservation (token is in the confirmation and the outbox) | phone |
| `/w/<token>` | Guest: live waitlist status, leave the list | phone |
| `/host` | Host stand: floor, timeline, rail (upcoming, waitlist, seated), seat flow, walk-ins, Needs-you cards. Dark by default, with a one-tap toggle | iPad landscape (1180x820, 1024x768); laptop |
| `/admin` | Owner / manager settings: locations, hours, floor layout, turn times, booking rules, payments, staff | laptop (1440x900); iPad |
| `/ops` | Demo tools: demo clock, time rules and alerts, online-booking status, mock outbox, activity log, reset | laptop or iPad |
| `/design` | Design-system gallery | laptop |
| `/w/dev-harness` | Developer harness for the waitlist components (not part of the demo) | laptop |

The staff top bar shows the **demo clock chip**. It has a dashed outline while the clock is simulated and a solid outline on live time. Tap it to open `/ops`.

## The demo clock and the time rules

- The server keeps a **demo clock**: real time plus an offset. A fresh start or a reset puts it at **today 5:40 PM** at the location, so dinner service is live. Every screen and every rule uses it.
- On `/ops` you can move the clock by +5 min, +15 min or +1 hour. You can also jump to a preset (Before service 4:30 PM, Dinner rush 7:00 PM, Last seating 9:00 PM, Tomorrow 5:00 PM) or to an exact date and time in the location's zone. **Use real time** follows the real clock again. After each jump a toast says what the rules did, for example "Jumped to 6:00 PM · 2 alerts · P2 hold released".
- The **time-rule engine** is `src/features/ops/engine/`. It is pure and unit-tested. While any staff page is open, the browser calls `POST /api/ops/tick` every ~5 s and right after every clock change. The tick evaluates the rules for every location and applies the effects. It is idempotent: a second tick changes nothing. The rules and their thresholds come from Admin › Booking rules:
  - **Hold release**: a held table opens for online booking `holdReleaseMin` before the hold. The seed hold on P2 at 8:00 PM releases at 6:00 PM.
  - **Late arrival** at start + `lateAlertMin` (10). A guest who agreed to texts also gets a mock "Running late?" SMS.
  - **No-show prompt** at start + `noShowGraceMin` (20). It replaces the late card. The engine never marks a no-show and never charges. The host decides, and the mock fee is a separate opt-in.
  - **Over turn** at expected end + `overTurnAlertMin` (10). It is a card only when a booking or a waitlist party needs that table within `conflictLookaheadMin` (30). Otherwise it is a quiet info alert.
  - **Upcoming conflict**: a booking is due within the look-ahead and its table is still taken.
  - **Waitlist no reply**: a notified party has not come back within `waitlistNotifyGraceMin` (10).
  - The **same-day online cutoff** (`sameDayCutoffMin`) is enforced by availability and shown on `/ops`.
- **Alerts** follow the anti-fatigue rules in `docs/design/host-admin.md` §4:
  - At most 3 Needs-you cards. The bell counts warnings and critical alerts only.
  - Each alert fires once per condition. A dismissed alert does not come back. "+15 min" lets an over-turn alert fire again later, and "Notify again" restarts the waitlist reply window.
  - No sounds and no looping motion.
  - Every card names the rule that raised it.
- **Reset demo data** (on `/ops`, with a confirmation, or `POST /api/demo/reset`) restores the seed and the 5:40 PM clock for every device.

## 5-minute guided demo

1. **Reset.** Open `/ops` on a laptop and tap **Reset demo data**. The clock reads 5:40 PM. Clark (party of 2, 5:30 PM, T4) already shows a "10 min late" card.
2. **Book as a guest.** On a phone (or a 390 px window), open `/book`. Choose tonight, a time and 2 guests, then fill in your details and tick "Text me". On Reserve, agree to the policy, tap **Use test card •••• 1111**, then **Reserve table**. You land on the confirmation, and `/ops` › Mock outbox now has the confirmation SMS and email.
3. **See it on the host stand.** Open `/host` on an iPad (1180x820, dark). Your booking is in the rail under Upcoming.
4. **Seat it.** Tap **Arrived** on the row, then **Seat**, and confirm the suggested table in the seat bar (**Seat at …**). The toast offers **Undo** (or Ctrl/Cmd+Z).
5. **Fast-forward.** Tap the clock chip, or go to `/ops`, and tap **+15 min**. Clark's late card is replaced by "Clark hasn't arrived (25 min)" with **Mark no-show** (no fee unless you tick the box), **They're here** and **Keep waiting**. Quinn on the waitlist gets a "hasn't come back" card. The P1 walk-in over its turn appears as info in the bell. Jump to 6:00 PM: a toast says "P2 released for online booking (hold rule, 2 h before)".
6. **Waitlist.** On `/host` › Waitlist, tap **Add**, enter a name and a phone, tick "Text me", then tap **Notify**. The "Table ready" SMS appears in `/ops` › Mock outbox. Tap it to preview it as a phone message. Its `/w/…` link opens the guest's live status page.
7. **Admin change.** On `/admin`, open the location › **Booking rules**, change "Late after" to 5 min, and **Save**. New late alerts now fire 5 minutes after the start, and the cards say so.
8. **Reset** again on `/ops` to leave the demo clean.

## Tests

```bash
cd web
npm run lint         # ESLint (next/core-web-vitals + TypeScript)
npm run typecheck    # tsc --noEmit
npm test             # vitest: domain engine, server commands, API routes, rule engine, UI primitives
# end-to-end smoke (needs a running server; it RESETS the demo data):
BASE_URL=http://localhost:3115 npm run e2e      # = node e2e/smoke.mjs
```

Last full run (end of Phase 1): lint clean, typecheck clean, vitest 31 files / 472 tests passed, smoke 9 passed / 0 failed / 0 skipped.

The smoke test (`e2e/smoke.mjs`, plain Node + Playwright) covers these steps: reset, a guest booking at 390x844 through the mock card, the booking on `/host` at 1180x820, arrive and seat on the suggested table, waitlist add and notify leading to a mock SMS in the `/ops` outbox, a clock advance raising a late / no-show / over-turn alert, an admin save, the admin redirect and 404 routes, and a reset back to the seed (20 reservations). It prints PASS, FAIL or SKIP per step and exits non-zero on any FAIL. If a screen is still a placeholder, its UI step is SKIPPED and the API does the work. `HEADED=1` shows the browser.

## Project layout

```
web/
  src/app/                 routes (App Router) + route handlers in src/app/api/**
  src/lib/domain/          pure engine: types, time, availability, table scoring, waitlist quotes, status, payments, validation
  src/lib/server/          in-memory store, seed, commands, queries, http helpers (server only)
  src/lib/client/          typed fetch client, polling hooks, actions, demo-clock sync, formatters, selectors
  src/components/ui/       design-system primitives (see /design)
  src/components/shell/    staff + guest shells, page header, location switcher
  src/components/floor/    shared floor canvas + geometry
  src/features/booking/    guest booking + manage reservation
  src/features/host/       host dashboard
  src/features/waitlist/   walk-ins, waitlist panel, guest waitlist status
  src/features/guests/     guest profile + tags
  src/features/admin/      admin editor
  src/features/ops/        time-rule engine (engine/), alerts, demo clock chip, ticker, /ops page
  e2e/smoke.mjs            end-to-end smoke test
```

## Known Phase 1 limits

- In-memory, single-process store: data resets on restart, and it does not work with more than one server instance.
- No authentication and no roles. The "role" is a placeholder written to the audit log.
- No real Square, SMS or email: everything is mock and visible in the outbox.
- Rules run only while a staff page is open somewhere (the browser drives the tick). A server-side scheduler comes with the real backend.
- `/api/state` sends the whole location snapshot (yesterday onward, all future bookings; outbox and activity log capped at the newest 100). Fine for a demo, too heavy for real volume.
- Clients poll every ~3 s (no push), so another device's change shows up within a few seconds.
- A dismissed alert never comes back for the same condition. "Keep waiting" on a no-show prompt therefore hides it for good; the late text stays on the row and the table.
- Service periods past midnight are not supported. Only Chromium has been tested; Safari / a real iPad has not.
