# feat-admin report

Status: DONE. `/admin` (locations list + add location) and the location editor at `/admin/locations/[id]/[section]` with all 7 sections. Each section has a draft-based save model. Changes apply live to availability and the host floor.

Checks (all run after the last edit):

- `npm run typecheck` clean. `npm run lint` clean.
- `npm test`: 25 files, 389 tests passed. 28 of them are new, in `features/admin/model.test.ts`.
- Dev server on port 3114 (`NEXT_DIST_DIR=.next-feat-admin`) was stopped by its PID. `POST /api/demo/reset` was run at the end.
- Every admin route returns 200, and an unknown section returns 404.
- Playwright screenshots at 1440x900, 1024x768 and 390x844, in light and dark:
  - no console errors;
  - no horizontal overflow at any of these sizes.

## 1. What to try

| URL | What |
|---|---|
| `/admin` | Locations list. Each row shows name, MockBadge, address, "Dinner daily · Weekend Lunch Sat – Sun · 10 tables · 30 seats" and Active / Inactive. **Add location** opens a sheet (name, address, phone, time zone). After it is created you land on Details with the "sensible defaults" tip. There is also a Team row with a Staff link. |
| `/admin/locations/loc_demo` | At 1024px and wider: section list on the left and Details on the right. Below 1024px: the section list on its own (iOS Settings). |
| `/admin/locations/loc_demo/{details,hours,floor,turn-times,booking,payments,staff}` | Deep links. Below 1024px each one is a pushed detail page with a Back link "‹ Shijiri Demo". |

Sections, in host-admin.md 6.2 order:

1. **Details**
   - Fields: name, address, phone, short description.
   - Time zone: a filter field plus a native select, with US zones first in an optgroup and then every IANA zone A–Z. It shows "Local time there: 5:40 PM, Fri, Dec 11 (demo clock)".
   - An Active switch (the server refuses to deactivate the last active location and the error appears inline).
   - Square location is a disabled field with the note "MOCK - connected in a later phase".
   - Saves through `updateLocation` and sends only the fields that changed.
2. **Hours**
   - One card per service period: name, weekday chips (Mon–Sun with text, `aria-pressed`), opens / first seating / last seating / closes (`type=time`), slots every 15 / 30 (segmented), max covers and max parties per slot (blank = no limit), active, delete. **Add service period** adds a new one.
   - Live line under the times: "Guests can book 5:00 PM – 9:00 PM, every 15 min (17 times)."
   - Information note when last seating plus the longest turn runs past closing (host-admin.md 6.2).
   - Ordering is validated (opens ≤ first ≤ last ≤ closes). The copy says plainly that service past midnight is not supported.
3. **Floor & tables**
   - Canvas: the shared `FloorCanvas` on a dotted 100x60 grid. Area outlines are computed from each area's tables, the same way the host draws them.
   - Toolbar: Add table (2-top / 4-top / Round 6, placed in the first free spot) and Combine tables.
   - Moving a table:
     - **Pointer drag** moves it. The blue dot on the selected table resizes it.
     - **Keyboard**: Tab to a table, Enter selects it, the arrow keys nudge it 1 unit and Shift+arrow nudges 5. Changes are announced in a polite live region and each tile has a full-sentence aria-label.
     - **Numeric X / Y / W / H** fields in the inspector.
   - Overlaps get an orange border on the tile and a warning banner naming the pairs. A running "Seats: 30 · 10 tables · 6 combinations" sits under the canvas.
   - Inspector (320px panel beside the canvas when the container is at least 768px wide, below it otherwise):
     - name, area, min / max seats steppers;
     - shape (Square / Long / Round);
     - switches: online bookable, can combine, active;
     - "Booking order" (= `priority`, with the plain-language hint "lower number is offered first");
     - X / Y / W / H;
     - a warning that names the table's upcoming reservations (codes and times) from the live snapshot;
     - Delete table, which also removes that table's combinations and says so.
   - Tables are also shown as a list. Areas: add, rename, reorder with up / down, and delete only when the area has no tables.
   - Combine mode:
     - pick 2–3 combinable, active tables by tile or list row (keyboard works too);
     - the name is generated automatically ("T9 + T4");
     - suggested seats are min = largest single max + 1 and max = sum of maxes;
     - duplicates are refused.
   - Combinations list: min / max / order / online / active / delete. Hovering or focusing a row outlines its tables on the canvas.
   - Saving sends `areas`, `tables` and `combinations` together, with temporary `new_…` ids that the server maps.
4. **Turn times**
   - Rows by party range: From / To (the last row can be "and up" via a "No upper limit" switch), a Stepper in 15-min steps from 15 min to 10 h, and remove.
   - Each row reads as sentences: "Parties of 3–4 keep the table for 2 h 30 min." and "A party of 4 at 7:00 PM holds their table until 9:30 PM."
   - Add range. Range validation runs on every row and names gaps, overlaps, a missing start at 1, and a range that ends below the largest table or combination.
5. **Booking rules**
   - Two grouped lists: Online booking (window, smallest party, largest online party, same-day cutoff, buffer) and Timing rules (late, no-show prompt, over-turn, hold release, conflict look-ahead, waitlist reply time).
   - Each row has a compact number input with its unit and one live plain-language sentence, for example "A 7:00 PM party is marked late at 7:10 PM." and "Parties of 9 or more are asked to call you."
6. **Payments**
   - "Mock - no real payments" banner.
   - Ordered rule cards: number, name, Off badge, up / down reorder (which sets `sortOrder`), active switch. The selected card is expanded and the others show a one-line summary with Edit.
   - Fields: name, type (None / Card hold / Deposit), party from / to (blank = no limit), "Every day" switch or weekday chips, amount per guest in dollars (stored as cents), cancel window in hours.
   - A live "Guests will read" block shows `policyText(rule, location)` for each rule. When the wording changes it shows "Policy deposit-v1 → deposit-v2 when you save", and the version really is bumped on save.
   - Right column (side by side at 1440 and wider, stacked below that):
     - the "which rule applies" tester (party size stepper + date) using `matchPaymentRule` on the unsaved draft;
     - the guest-facing block in guest typography with the consent checkbox shown as a visual only;
     - an example total: "Party of 6: $120 deposit today, applied to the bill."
7. **Staff (placeholder)**
   - Mock team list and what each role can do.
   - "Viewing as" SegmentedControl bound to `useStaffRole()`.
   - Note: "Sign-in and roles arrive with the real database (Phase 2)".

### Save model (every section)
- Each section edits a local draft. A sticky save bar shows "N unsaved changes", Discard and Save; it sits above the bottom tab bar below 1180px.
- Save sends only that section's key(s), each with the complete list.
- After saving: a success toast ("Saved. New bookings use these settings." / "Existing reservations keep their times.") and the bar shows "Saved · just now" for 2 s.
- Field errors come from `validateConfig` on the merged draft plus section-specific checks plus the server's `e.fields`. They sit next to the fields through Field's `aria-describedby`.
  - Pressing Save with errors turns the bar into "N things need fixing. Show", adds a summary banner with jump links, and focuses the first invalid field.
- `CONFLICT` shows a focused error banner naming each blocked table or combination with its reservation codes and times. A "Keep T1" button puts the table back in its original place.
- Polling never overwrites a dirty draft (`useSectionDraft`):
  - while the draft is clean it takes each new server value;
  - while it is dirty, a server change shows a calm "These settings were changed on another device" banner with Load latest;
  - after a save, older in-flight polls are ignored so nothing flickers back.
- Leaving with unsaved changes:
  - In-app links (sidebar, tab bar, section list, Back) are held, and the save bar says "You have unsaved changes." with Stay / Discard / Save; Discard or Save then continues to the link.
  - Closing the tab or reloading gives the browser's beforeunload prompt.

## 2. Verification (Playwright, scratchpad `/tmp/claude-0/s/577195061450/scratchpad/feat-admin/e2e.js`)
Every item below was observed on the dev server:
- **Turn time 1–2, from 2 h to 1 h 30 min.**
  - The save bar said "1 unsaved change", and that was still true after a 4 s poll (the draft was not clobbered).
  - After saving, `/api/public/availability` for a party of 2 returns `durationMin` 90 (it was 120).
- **Max online party set to 4.** While the draft was dirty, a PUT from "another device" (bufferMin) showed the stale notice and kept the draft at 4. After saving, availability for a party of 5 returns `callUs: true` with 0 slots, and a party of 4 still books. Setting it to 0 gives "1 thing needs fixing" and focuses the input.
- **Last seating 21:00 → 20:00.** Closing at 19:00 first showed "Last seating must be before closing (7:00 PM).". After the fix and save, the last dinner slot is 8:00 PM (was 9:00 PM).
- **Deposit $20 → $30.**
  - The rule wording updates as you type. The tester at party 6 shows "Rule 1 applies: Deposit for large parties" and the $30 wording.
  - After saving, availability for a party of 6 returns 3000 cents, policy `deposit-v2`, and the $30 text.
- **Add a 4-top and a combination.**
  - T9 dragged from x 54 to (65, 29), then ArrowRight ×2 and Shift+ArrowDown moved it to (67, 34).
  - Combine T9 + T4 suggested "seats 5–6" and the save bar showed 2 changes.
  - After saving, the API has T9 at (67, 34) and the combination max 6. `tableStates` includes T9 and `/host` renders a `[data-table="T9"]` tile.
- **Delete T1, which has future bookings.**
  - The inspector warned "T1 has 3 upcoming reservations (SHJ-2KSS at 6:00 PM, …)".
  - Save → "T1 has upcoming reservations (SHJ-2KSS at 6:00 PM, SHJ-GXWX at 7:00 PM, SHJ-6S2X at 6:30 PM). Move them to another table on the host floor first, then delete T1."
  - "Keep T1" restored it and the draft was clean again.
- **Unsaved guard.** Editing the buffer and clicking the "Hours" link stayed on the page with "You have unsaved changes." Discard then navigated to /hours.
- **Add location "Shijiri Midtown".** It landed on Details with the tip. It appears in the staff switcher ("Shijiri Midtown (mock)") and in GET `/api/public/locations`.
- **Keyboard.** Focusing T5 + Enter + ArrowRight gives the live text "T5 at 7, 24." and a visible focus ring with the resize dot.

Screenshots I looked at (same folder): `_admin*-1440-light/dark`, `*-1024-light/dark` for all 9 routes, `*-390-light`, plus `A-turn-dirty`, `B-stale`, `B-error`, `C-combine`, `E-payments`, `F-*`, `G-conflict`, `H-guard`, `kb-floor-*`, `host-after`.

## 3. Files (all inside my owned paths)
- `web/src/app/admin/layout.tsx`: StaffShell; stub comment removed.
- `web/src/app/admin/page.tsx`
- `web/src/app/admin/locations/[id]/layout.tsx`
- `web/src/app/admin/locations/[id]/page.tsx`
- `web/src/app/admin/locations/[id]/[section]/page.tsx`
- `web/src/features/admin/`:
  - `index.ts`, `model.ts` (pure helpers), `model.test.ts`;
  - `useSectionDraft.ts`, `useUnsavedGuard.ts`, `useConfigSection.ts`;
  - `SaveBar.tsx`, `parts.tsx`, `EditorFrame.tsx`, `LocationsList.tsx`, `SectionRouter.tsx`;
  - `sections/{Details,Hours,Floor,TurnTimes,BookingRules,Payments,Staff}Section.tsx`.

No new dependencies. No edits outside my paths.

## 4. Known issues / limits
1. **The browser Back button is not guarded.** Unsaved changes are only protected against link clicks and tab close; App Router has no route-change event. Back while dirty drops the draft.
2. **The policy version is bumped by the client.** When kind, amount or cancel window change, `toConfigBody` sends `nextPolicyVersion`; the server stores whatever it receives. A server-side bump would be more robust (Boss/core-domain).
3. **The expected 409 is logged.** A blocked delete logs Chromium's generic "Failed to load resource: 409" console line. It is not an app error; the UI handles it.
4. **The floor canvas is about 576px wide at 1440** (shell sidebar + section nav + 320px inspector), so small tables show only name and seats. At 1024 the inspector stacks under a full-width canvas.
5. **The location editor follows the URL id, not the shell location switcher.** Changing the switcher while in `/admin/locations/loc_demo/...` does not jump to the other location; use the Locations list.
6. **Add location does not take a blurb.** The sheet does not ask for a description; it is editable afterwards in Details.
7. **Each Locations row polls its own staff snapshot every 3 s.** This is fine for 2–5 locations. A lightweight config-summary endpoint would be cheaper later.

## 5. Requests for others
- **Boss / core-domain:** consider bumping `PaymentRule.policyVersion` in `saveConfig` when the wording-affecting fields change (`kind`, `amountPerGuestCents`, `cancelWindowHours`), so other clients cannot forget.
- **Boss (shell):** optional. A route-change hook in StaffShell, or a shared "dirty" context, would let the tab bar and location switcher ask before discarding admin drafts. Today the guard catches `<a>` clicks only, and the switcher (a `<select>`) does not navigate on /admin, so nothing is lost there.
- **Testers:** use `/admin/locations/loc_demo/floor`. The full-sentence aria-labels on table tiles and the live region are worth a screen-reader pass. Arrow keys nudge only when a tile has focus.
