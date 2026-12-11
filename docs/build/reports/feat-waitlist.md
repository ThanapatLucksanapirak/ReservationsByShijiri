# feat-waitlist report

Status: DONE. Walk-ins, the waitlist panel, guest tags and profile, the live guest page `/w/[token]` and a dev harness all work end to end on the mock location.

Checks, all run after the last edit:

- `npm run lint` clean. `npm run typecheck` clean.
- `npm test`: 25 files and 389 tests pass. 28 of the tests are new, in 2 files: `features/waitlist/model.test.ts` and `features/guests/tags.test.ts`.
- Playwright against my own dev server on port 3113 (`NEXT_DIST_DIR=.next-feat-waitlist`). Viewports: harness at 1024x768 and 380 wide, `/host` at 1024, 1180 and 1440, `/w` at 390x844 and 320. Light and dark. I looked at the screenshots.
- At the end I called `POST /api/demo/reset` and killed the server by its PID. Port 3113 is free.

## 1. What I built

| Export (barrel `@/features/waitlist`, props unchanged) | What it does |
|---|---|
| `WalkInButton({ locationId })` | Filled "+ Walk-in" button. It opens a sheet with party sizes 1-8 as big buttons (keys 1-8 also work) and a Stepper for larger parties up to 12. Picking a size shows the result at once (`/api/tables/suggest`). **Fits:** "Seat now at P2", a reason line ("Exact fit · Free until 8:00 PM"), chips for the other tables, an optional Name field ("Walk-in"), and "Add to waitlist instead". **Short only:** an honest list ("T7 is booked at 6:30 PM · they'd have 49 min of a 2 h 30 min turn"). The primary action is the inline waitlist form ("Add to waitlist") and the secondary is "Seat at T6 anyway" (`allowShort`). **Nothing fits:** "No table for 2 right now", then the live quote as a range with parties ahead, then the inline waitlist form. **On `TABLE_UNAVAILABLE`:** a warning toast and a refreshed list; when `details.canAllowShort` is set, the button becomes "Seat at T6 anyway". Success toast: "Okada · 2 seated at P2". There is no Undo, because the API cannot undo a walk-in. |
| `WaitlistPanel({ locationId })` | **Header:** count, "2 waiting · 1 notified" and "Add". **Rows, in join order:** a circled position number, name · party, "waited 12 min · quoted 20–30" (demo clock) with a warning "Over quote" past the high end, a StatusPill ("Notified 3 min" plus a grace countdown "3 of 10 min" or "Grace over · 2 min late"), a "T6 fits" chip, and a contact marker (Texts OK / Phone, no texts / No phone). **Row primary:** waiting -> "Notify", which is filled when a table fits now. Notified -> "Seat", which opens a list-style table choice and then `actions.waitlist.seat`. **Tap a row** to open an action sheet: Notify / Seat now / Back to waiting, Edit details or quote, Guest profile (when `guestId`), Remove (reason: Walked away / No answer / Guest cancelled / Duplicate or other), and a "Guest view (demo)" `/w/<token>` link with Copy and Open. Remove shows a toast with **Undo** (`requeue`). **Collapsed "Done tonight"** lists seated and left entries; left ones get "Re-add". After an add or notify, a small hint appears: "Mock text … See Demo outbox" (links to /ops). There is also an empty state. |
| `GuestTags({ guestId, max? })` | Compact, non-interactive pills from the snapshot: VIP (star), allergen (leaf, e.g. "Shellfish" with a screen-reader suffix " allergy"), Regular, free text. Glyph plus text, then "+N" past `max`. Renders null for an unknown guest or a guest with no tags. |
| `GuestProfileSheet({ guestId, open, onClose })` | Stats (visits, no-shows, texts), contact (`tel:` link) and the SMS consent date. **Tags editor:** remove buttons, VIP and Regular toggles, an "Allergy…" preset that pre-fills "Allergy: ", and free-text add. Tags update optimistically and revert with an error toast. **Notes editor:** Saving… / Saved / Unsaved changes / Not saved; on an error your text is kept. **History:** reservations (with `locationName` and `tableLabel`), visits without a reservation, and waitlist entries, newest first. |
| `/w/[token]` (`GuestWaitlistStatus`) | guest-flow.md §5 with the agreed trims. **States:** loading, waiting (big `partiesAhead` numeral or "You're next."), notified ("Your table is ready", come back within `notifyGraceMin`, "Ready since"), seated, left (3 copy variants by `leftReason`), not found, and connection lost (last data kept, "Reconnecting…", a warning banner after 60 s with "Try again"). **Leave** uses a ConfirmDialog, with "Stay on the list" focused. **Screen readers:** a polite live region only for parties-ahead / range changes, and one assertive announcement on the switch to notified. **Page behaviour:** `document.title` becomes "Table ready · Shijiri"; focus moves to the heading on each state change. **Content:** the restaurant phone as a `tel:` link, no other guests' data, times in the location zone. "I'm on my way" is not rendered. |
| `/w/dev-harness` | `StaffShell layout="bar"`, clearly labelled "Dev harness". It has a 380px rail-width panel, Walk-in, Reset demo data (with confirm), links to every `/w/<token>`, and the guest list with tags plus the profile sheet. A static segment wins over `[token]`, which I checked. |

**QUOTE RULE as built.** Rows and `/w` show the STORED `quotedMinLow/High`.

- On `/w` the stored range counts down from `joinedAt` in 5-minute steps, so it stays calm and still honest. Examples: "About 10–20 min", then "Any moment now".
- "Estimated seating around 7:40 PM" appears only when the live `estimatedSeatAt` falls inside the promised window.
- When the live estimate is past the window, or the promise has run out, the page shows "Running longer than we first quoted. Please check with the host."
- The guest page never prints more than 2 hours. A stored quote above that reads "More than 2 hours" or "About 90 min to 2 hours".
- On seed `wl_3` the live estimate is about 4 h. Its page shows "About 35–55 min" plus the running-longer line.

The live `useWaitQuote` is used only to quote a NEW party. In the add form the host can adjust it with −5 / +5, and the result is sent as `quotedMinLow/High`. When the live high end is over 90 min, the host also sees "Long wait: the next table for 2 frees around 7:50 PM."

**"T6 fits" hint.** This is computed client-side with the same pure engine as the server (`findCandidates` + `buildBusy` from `@/lib/domain`) over the snapshot at demo-now. It is allocated in queue order, notified parties first, so two parties are never shown the same table.

## 2. Files (all inside my paths)

- `web/src/features/waitlist/`:
  - `index.ts` replaces `index.tsx`. Barrel: `WaitlistPanel`, `WalkInButton`, `WalkInSheet`, `GuestWaitlistStatus`, and `GuestProfileSheet` / `GuestTags` re-exported from guests.
  - `WaitlistPanel.tsx`, `WalkInButton.tsx`, `SeatOptions.tsx` (the shared table choice and conflict handling), `WaitlistForm.tsx` (add / edit form, `LiveQuoteLine`), `GuestWaitlistStatus.tsx`, `DevHarness.tsx`.
  - `mockHint.ts` (a tiny shared store for the outbox hint), `model.ts` (pure helpers) and `model.test.ts`.
- `web/src/features/guests/`: `index.ts`, `GuestTags.tsx`, `GuestProfileSheet.tsx`, `tags.ts`, `tags.test.ts`.
- `web/src/app/w/[token]/page.tsx` and `layout.tsx` (no longer stubs), and the new `web/src/app/w/dev-harness/page.tsx`.

No new dependencies. I made no edits outside my paths.

## 3. How to try it

1. Run `cd web && NEXT_DIST_DIR=.next-x node node_modules/.bin/next dev -p 3000`.
2. Open `/host` and go to the Waitlist tab, or open `/w/dev-harness`.
3. Walk-in -> 2 -> "Seat now at P2". Walk-in -> 4 gives the short-only view. With every table seated, Walk-in -> 2 gives "No table for 2 right now" plus the form.
4. In the panel: "Add" -> Tanaka. Open the guest page from the row sheet's "Guest view" in a phone window. Notify -> the guest page flips to "Your table is ready" within about 5 s. Seat -> "Enjoy your evening".
5. Leave from a guest page and watch it move to "Done tonight" in the panel.

## 4. Verified with Playwright (scripts in `/tmp/claude-0/s/577195061450/scratchpad/feat-waitlist/`)

- **Add form:** submitting empty shows "Enter a name." Text typed into the open sheet survived a 3 s poll. Adding with +5 stored 15–30 with consent and a normalised phone.
- **Add -> notify -> seat across two browser contexts:** the `/w` page flipped to notified. The assertive message and the title "Table ready · Shijiri" were correct, and focus moved to the heading. After seating, the page showed the seated state.
- **Leave from `/w`:** the confirm dialog focuses "Stay on the list". After leaving, the guest copy is "You've left the waitlist" and the panel moved Lee to "Done tonight" with Re-add.
- **Seeded pages `wl_1`, `wl_2`, `wl_3`, a bad token, and `/w/dev-harness`:** all correct.
- **Walk-in:**
  - 2 fits (P2 / T6).
  - 4 is short only (T6 / T8 / T7 listed honestly).
  - Key "6" selects 6.
  - After filling the floor through the API, 2 gives none, with the quote, the long-wait note and the inline add.
  - A forced 409, by seating P2 through the API while the sheet was open, gives a warning toast and a refreshed list (T6).
- **Guest profile:** a toggled Regular, an added "Allergy: peanuts" and saved notes all persisted (checked through `GET /api/guests/gst_1`).
- **Layout and keyboard:**
  - No horizontal overflow on `/host` at 1024, 1180 or 1440, on `/w` at 320 or at 320 with 200% zoom, or on the harness at 380 wide.
  - The keyboard tab order on the harness is logical: Add -> row -> its primary action -> next row.
- **Console:** no errors, except the browser's own "Failed to load resource" lines for the expected 404 (bad token) and the forced 409. Every `fetch` that returns a non-2xx status produces one of these, so they cannot be avoided without an API change.

## 5. Known issues / limits

- The public status has no phone or consent fields, so `/w` uses one neutral helper sentence ("We'll text you when your table is ready if you left a number…") instead of the two guest-flow.md variants. See request 1.
- There is no Undo on walk-in seat, waitlist seat, add or notify, because the API cannot undo them (Boss decision 8.8). Remove has Undo (`requeue`). Notified -> "Back to waiting" is in the row sheet. Requeue from seated is refused by the API, so "Re-add" is offered only for left entries.
- In the walk-in sheet, Name does not autofocus in the "no table" case. Moving focus while results re-classify on each poll would pull keyboard and screen-reader users away from the size buttons.
- "Updated just now / N min ago" on `/w` uses the wall clock on purpose: it measures network freshness, not restaurant time. Every restaurant time uses the demo clock.
- `GuestTags` shows the short allergen ("Shellfish") with a screen-reader suffix " allergy". The full "Shellfish allergy" is in its `title` and in the profile sheet.
- In host rows the pills keep their size and the name truncates ("Lucas Br…").
- Only Chromium was tested. Sheets have no exit animation (a shared primitive).

## 6. Requests for others

1. **Boss / core-domain:** add `hasPhone: boolean` (or `smsConsent`) to `PublicWaitlistStatus`. `/w` could then show the two exact helper variants from guest-flow.md §5.
2. **feat-host:** in tight Upcoming rows, consider `GuestTags max={1}`, or moving the tags into the chips line, so names truncate less. `GuestTags` is non-interactive, as you asked.
3. **feat-ops:** the hint after add / notify links to `/ops` ("See Demo outbox"). An `#outbox` anchor, or the outbox near the top of /ops, would land people right on it.
4. **Engine (Boss, optional):** P2 is held from 8:00 PM, but it is suggested first for a party of 2 at 5:40. That is correct by the engine, because the hold starts after their turn. Hosts may still find it surprising. feat-host raised the same point.
