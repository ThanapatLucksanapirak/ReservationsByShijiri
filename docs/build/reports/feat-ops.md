# feat-ops report

**Status: DONE.** I built the time-rule engine, the alert system (bell, Needs-you cards and one shared action map), the demo clock chip, the ticker, the `/ops` demo-tools page (clock, online-booking status, mock outbox, alerts, activity log, reset), the README and the e2e smoke test.

## Checks (run after the last edit)

- `npm run lint` is clean and `npm run typecheck` is clean.
- `npm test`: 27 files, 421 tests, all passed. 32 of them are mine, in `engine/rules.test.ts` and `engine/online.test.ts`.
- The dev server ran on :3115 (`.next-feat-ops`). At the end I sent POST `/api/demo/reset` and killed the server by its PID; the port is free.
- I stepped the clock from `/ops` (Playwright plus curl) and saw this:
  - **5:40** Late card, "Clark is 10 min late." / "Party of 2 · T4 · 5:30 PM. No-show option at 5:50 PM." A mock "Running late?" SMS went to res_4.
  - **5:45** Over turn on P1 (vis_3). It is **info**, because nothing needs P1: the waitlist parties fit open T6.
  - **5:50** "Clark hasn't arrived (20 min)." is critical and **replaces** the late card, which is resolved.
  - **5:47** Quinn (wl_1) got a no-reply warning.
  - **6:00** The P2 hold was released (`releasedBy: system`). An info toast said "P2 released for online booking (hold rule, 2 h before)." and the jump toast said "Jumped to 6:00 PM · P2 hold released".
  - **Acting on cards:**
    - "They're here" set res_4 to arrived and resolved the alert.
    - "Notify again" put the entry back in the queue, notified it again, wrote a new SMS and cleared the alert.
    - "+15 min" on P1 removed the alert.
    - The Mark no-show dialog opens with the fee checkbox **unchecked**.
  - **Ticking twice:** the second POST `/api/ops/tick` gives `applied: 0`. A unit test also ticks every minute from 5:30 to 9:30 PM and checks that evaluating again returns `[]`.
- **Smoke test** (`BASE_URL=http://localhost:3115 node e2e/smoke.mjs`):

```
PASS  1. Reset demo data
PASS  2. Guest books a party of 2 at 390x844 (mock card) -> confirmation
PASS  3. Reservation shows on /host at 1180x820
PASS  4. Host marks it arrived and seats it on the suggested table
PASS  5. Waitlist add + notify -> mock SMS in the /ops outbox
PASS  6. Advancing the demo clock raises a late / no-show / over-turn alert
PASS  7. An admin page loads and saves a trivial change
PASS  8. Reset (from /ops) restores the seed
8 passed, 0 failed, 0 skipped
No browser console errors.
```

- **Screenshots** (I looked at them): `/ops` plus the open AlertsCenter at 1180x820 and 1440x900, light and dark, and `/host` at 1180 dark with my cards in the rail and the bell in its header. None had console errors or horizontal overflow. They are in `/tmp/claude-0/s/577195061450/scratchpad/feat-ops/` (`ops-*.png`, `alerts-*.png`, `host-*.png`, `ops-700.png`, `noshow-dialog.png`, `outbox-preview.png`).
- The chip is 112 px wide at 390 and 193 px with the tag at 1024 and up.

## What I built

- **`features/ops/engine/`** (pure: no React, no Next, no `Date.now`):
  - `evaluateRules(input)` covers rules (a)–(g) per the spec.
    - Every key is stable: `late_arrival:<res>`, `no_show_prompt:<res>`, `over_turn:<visit>` (info) / `over_turn:<visit>:needed` (warning), `upcoming_conflict:<res>`, `waitlist_no_response:<wl>`, `hold_released:<hold>`. The SMS key is `running_late_check:<res>`.
    - A raise is emitted only if the key does not exist in any status. A resolve is emitted only for active alerts whose condition has cleared, which is a generic reconcile over the engine's kinds.
    - The input also takes an optional `guests` field so titles can name the guest; a snapshot already has it.
  - `onlineBookingStatus(config, state, now, party = 2)` returns the next slot, `cutoffAt`, `closedToday`, `closedForTonight`, `nextDay` and a summary sentence.
  - `text.ts` holds the shared describers, so cards show **live** minute counts, plus `ruleHint`, `sortAlerts` (critical > warning > info, then soonest consequence) and `ALERT_KIND_LABEL`.
- **`app/api/ops/tick/route.ts`**: for each location it runs `buildSnapshot`, then `evaluateRules`, then `applyRuleEffects`. It is synchronous. It returns `{ now, applied, skipped, version, raised[], releasedHolds[] }`; the last two are additive, for the jump toast. The types are in `features/ops/tickTypes.ts`.
- **`OpsTicker`**:
  - It ticks every 5 s and is paused while the tab is hidden; it runs again when the tab becomes visible.
  - It also ticks 150 ms after any demo-clock change.
  - Ticks are single-flight (`runTick`, exported).
  - It calls `invalidateAll()` when a tick applied something.
- **`AlertsCenter`**:
  - The bell counts active warning and critical alerts only. Its label reads, for example, "Alerts, 2 need attention". The badge is danger-coloured when a critical alert is active, otherwise late-coloured.
  - The bell opens a Sheet with three sections: "Needs you", "For your information" (info alerts, including over turn with nothing waiting and hold releases) and a quiet "Earlier" list.
  - New critical alerts raise **one** toast per batch, with an Open action, through the toast's aria-live region. A hold release raises an info toast. There is no sound and nothing loops.
- **`NeedsYouStack`**:
  - Shows the top `max` cards; any extra collapse into "N more", which expands in place. It renders null when there are no cards.
  - It shares `AlertCard` and its single action map with the sheet.
  - Each card shows an icon plus a severity word (Urgent / Attention / Info), the alert kind, a host-sayable title and the rule hint ("Late after 10 min · Admin › Booking rules").
- **`DemoClockChip`** has a dashed outline and a "Demo time" tag when the clock is simulated, and a solid outline and "Live" on real time. The tag is hidden below 640 px. It has an aria-label, renders a placeholder until the clock is ready, and links to `/ops`.
- **`/ops`**: demo clock (+5 / +15 / +1 h, 4 presets, exact date and time in location time, Use real time, Reset with ConfirmDialog), Online booking, Alerts (stack + bell + resolved/dismissed log), Mock outbox, Activity log.
  - Each clock change ends with a toast such as "Jumped to 6:00 PM · 2 alerts · P2 hold released".
  - Outbox: All / SMS / Email filter and search. Tapping a message opens a phone-bubble or email preview with clickable `/r/` and `/w/` links. A "Nothing is actually sent" banner sits above the list.
  - Activity log: the latest 100 entries.
- **`web/README.md`** replaces the create-next-app text, per spec item 7.
- **`web/e2e/smoke.mjs`**: plain Node plus `require('playwright')` with `createRequire` (it falls back to the global install paths). It prints PASS / FAIL / SKIP and exits non-zero on any FAIL. Placeholder screens are detected and fall back to the API.

## Files touched

- New:
  - `web/src/features/ops/{AlertCard,AlertsCenter,NeedsYouStack,DemoClockChip,OpsTicker,OpsPage,Outbox}.tsx`
  - `web/src/features/ops/{tick,tickTypes,useAlerts}.ts`
  - `web/src/features/ops/engine/{index,types,text,rules,online,rules.test,online.test}.ts`
  - `web/src/app/api/ops/tick/route.ts`
  - `web/e2e/smoke.mjs`
- Rewritten: `web/src/features/ops/index.tsx` (the four barrel exports are unchanged, plus `OpsPage` and `runTick`), `web/src/app/ops/page.tsx`, `web/README.md`. `web/src/app/ops/layout.tsx` lost only its STUB comment.
- **Shared file `web/package.json`:** I added the one script `"e2e": "node e2e/smoke.mjs"`. I did **not** add `@playwright/test`, because the plain script works against the preinstalled Playwright 1.63.

## How to try it

Start a server and open `/ops`. The late card is there at 5:40. Tap +5 min a few times and act on the cards. Open `/host` to see the same cards in the rail and the bell in the header.

## Known issues / notes

1. **A dismissed alert never returns** for the same key, because the server dedupes by key in any status. "Keep waiting" on a no-show prompt therefore hides it for good. The late text stays on the row and the table, and "Mark no-show" is still in the host detail.
2. "Notify again" sends two requests, `requeue` and then `notify`, because `notify` is only allowed from `waiting`. This gives a fresh reply window and a new SMS.
3. Over-turn severity: a waitlist party counts as "needing" the table only if it fits that table (or a combination with it) **and** fits no table that is open right now. In the seed at 5:45, P1 is therefore info, since Harper fits open T6.
4. Upcoming conflict fires in two cases: a planned overlap (someone seated short), or a party that is due while its table is still taken. An over-time party before a booking is covered by the over-turn warning, which names the booking, so the host does not get a duplicate card.
5. New late and no-show alerts are only raised while the booking's own slot is running (`now < endsAt`), so a big jump to tomorrow does not flood the screen. A jump straight past the grace period raises only the no-show prompt, with no late card and no SMS.
6. Rules run only while some staff page is open, because the browser drives the tick. A server-side scheduler belongs to Phase 2.

## Requests for others

- **core-ui:** toasts sit at the top centre and cover the title of an open Sheet (see `alerts-*.png`). Consider offsetting toasts while a sheet is open, or placing them at the bottom on wide screens.
- **core-ui / Boss (optional):** add a `mail` icon to `Icon`. The outbox uses a local envelope SVG for now.
- **core-domain (optional):** the audit text "Demo clock set to 2026-12-12T00:00:00.000Z" shows a raw ISO time; it would read better formatted in the location zone.
- **feat-host:** nothing is needed. `NeedsYouStack` returns `null` when calm, so your `empty:hidden` wrapper works. The seat suggestion ranks held P2 first (you already reported this).
