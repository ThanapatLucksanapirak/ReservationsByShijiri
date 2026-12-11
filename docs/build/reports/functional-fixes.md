# Functional fixes (direction-independent)

These are the 12 fixes from `docs/design/DIRECTIONS_PLAN.md` that apply whichever design direction is picked, plus the matching IDs in `docs/design/research/functional-audit.md`. They cover behaviour, copy, logic and where things sit on the page. Colours, fonts and tokens were not changed. All paths below are under `web/src/` unless they say otherwise.

## Results

| Check | Result |
|---|---|
| `npm run typecheck` | clean |
| `npm run lint` | clean (0 warnings) |
| `npm test` | 31 files, **500 tests passed** (472 before this work) |
| `BASE_URL=http://localhost:3160 node e2e/smoke.mjs` | **9 passed, 0 failed**, no console errors |
| Playwright at 390x844 and 1180x820 (scale 1) | Host floor light/dark, walk-in panel, reservation and table detail, seat bar, waitlist, guest steps 1–2, confirmation, manage inside 24 h, party of 9+, home, admin, outbox. Each screenshot was checked. |

I ran the dev server with `NEXT_DIST_DIR=.next-func` on port 3160 and stopped it afterwards. I deleted `.next-func`. The `.next-func` entries that Next added to `web/tsconfig.json` were reverted with `git checkout`.

## What changed

### 1. Alerts and toasts (A4, A5)
- Toasts are only for the host's own actions. They show at most two at a time and sit centred over the floor (`[data-toast-anchor]`), above the tab bar (`components/ui/Toast.tsx`).
- Ctrl/Cmd+Z only answers a toast whose action is `kind: "undo"`. An "Open" action never takes it.
- New critical alerts are no longer toasts. They are read out through a polite live region (`features/ops/AlertsCenter.tsx`).
- Clearing a table now gives an 8-second Undo, which calls the new `visit.reopen`.

### 2. Honest floor (H1, H2, H3)
- `lib/domain/status.ts`: a table shows **open** only if the gap before its next booking fits at least the shortest useful turn plus the buffer. Otherwise it shows reserved soon, or held when a hold comes next.
- A started booking that hasn't been resolved yet (a late party, for example) keeps its table, and `busy.ts` holds that lock until at least now + grace.
- New field `freeUntilKind` lets tiles say "until 8:00 · held after" and "Lopez · free 50 m".
- `scoring.ts` never offers a table as a short option when a hold is what makes it short.

### 3. One alert per problem (A1, A2)
- `features/ops/engine/rules.ts`: a late or no-show card owns its booking, so the conflict and over-turn cards skip it. An over-turn card is skipped when a conflict card already covers that visit.
- The titles now carry who, party size and the fact in one line ("Clark · 2 · 10 min late", "T1 still seated · Brown (2) due 6:00").
- The fee line names who charges it.

### 4. Missing heads-ups (H9, A3, W5)
- **guest_waiting**: "Nguyen · 2 · waiting 10 min. T3 is ready." with a `Seat at T3` button.
- **heads_up**: VIP or allergy within 30 minutes, with a `Got it` button.
- **waitlist_fit**: "T6 fits Harper (2). Notify?" Tables go first to notified parties, then to waiting parties in join order, so the card and the waitlist row always name the same table.
- New booking rules `arrivedWaitAlertMin` (10) and `nearFitMin` (15) were added to the seed, the validation and the Admin Booking rules page.

### 5. Walk-in in the rail (W1, W2, W4, H12)
- The walk-in panel opens in the right rail below 1440 px, or as a popover next to `Walk-in` on wider screens. There is no dim layer, and the `W` key opens it.
- The floor shows ranked suggestion rings, and tapping a table picks it.
- If a table is free for all but up to 15 minutes of the turn, the panel offers `Seat at T6 · finish by 8:00` as the first option.
- Walk-ins get a default name ("Walk-in · 2 · T6") and an 8-second Undo, which calls the new `visit.unseat`.

### 6. The row action matches the moment (H8, H10)
- `features/host/railModel.ts` adds `rowAction()`:
  - `Seat` for parties that have arrived or are due within 30 minutes.
  - `No-show?` once a party is past the no-show threshold.
  - No button for later rows. `Mark arrived` moved to the row's overflow menu.
- The payment marker shows only "No card" or "No deposit ($X)".
- `e2e/smoke.mjs` step 4 now opens the row and uses the detail's `Arrived: <name>`, because rows booked an hour out no longer have a button.

### 7. Business-day rollover (E2, D7)
- `lib/domain/businessDay.ts`: the business day ends at the later of 4:00 AM and close + 60 minutes.
- The snapshot's `today` is now the business date, so a 12:30 AM close-out still belongs to the previous night.

### 8. Party-size edit (X2)
- Staff edit and new-booking times are labelled with this party's size ("· no table for 6"; see `annotateStaff` in `ReservationSheets.tsx`).
- When no table fits, staff get "Save anyway and pick a table". The server saves the booking with no table (`withoutTable`, staff only) and records that in the audit log. Guests are still refused.

### 9. Guest timing and confirmation copy (G1, G6)
- The confirmation headline reads "Your table is set for Friday, Aiko." (or tonight / tomorrow). "We look forward to welcoming you" is gone. Only a known occasion gets a line.
- A booking made after the cancel window had already closed now says "This booking is inside 24 hours, so the $25 per guest fee applies if you cancel or don't arrive." (`freeCancelReminder`, using `createdAt`).
- Step 1 shows the cancellation terms beside the chosen time ("Free to cancel until Sunday, December 13 at 7:00 PM" or "Inside 24 hours: $25 per guest…", via `cancelWindowNote`). The date stays in the summary bar on every step.
- Manage page inside 24 h: requests (allergies, notes, occasion) stay editable, and a new **Fewer guests** sheet is added. The server lets a guest drop guests inside the window but refuses a time change or more guests with a "please call" message.

### 10. Guest context at the stand (S7, H13, H14, H15)
- The seat bar shows "Shellfish allergy · tell the kitchen", which becomes "· kitchen told" once it is acknowledged.
- New shared `GuestHeadsUp` strip (allergy, VIP, occasion, notes, returning or no-show history) on the reservation detail and on seated tables in the table detail, plus guest tags.
- The one-tap **Kitchen told** button calls the new `kitchen_told` reservation action, which only writes an audit line ("Kitchen told: …") and shows "Kitchen told 5:40 PM".
- The name appears once (the bar reads "Reservation"), and the allergy is no longer repeated in the notes.
- Seed history no longer has "Seed:" lines. They now read like real history with 12-hour times.
- The policy label reads "card hold policy, version 1" instead of "vhold-v1". A past free-cancel deadline reads "Free cancel ended".

### 11. Wait quotes by party size (W3, W7, W8)
- `lib/domain/waitlist.ts`: new `competingAhead()`. "Parties ahead" counts only parties that could use one of this party's tables. This applies to both the quote API and the guest status page. Every party is still placed in the simulation, so the time is still based on when a fitting table frees up.
- Host row: "quoted 20–30 · ~8–18 left" while inside the quote, and "waited 35 min · quoted 20–30" plus "Over quote" once past it.
- A notified party past twice the reply window gets `Remove` (row) and `Remove · walked away` (detail) as the primary action.

### 12. Copy and honesty sweep (D1, D2, D8, A6, S4, S5, G5, G8)
- **D1:** "Hosts see this exact layout" is deleted.
- **D2:** Admin tiles say "seats 1–2".
- **D8:** the Admin gear icon was drawn as a sun. It is redrawn as a toothed cog.
- **A6:** the no-show/cancel fee checkbox shows only for managers and owners. Hosts see "A manager can charge the fee later." The server also refuses `chargeFee` or `charge_fee` from a host-labelled request. The role is still a placeholder; there is no login yet.
- **S4:** a disabled seat-bar button now says why: "T2 is taken", "T2 is held", "T4 is too small".
- **S5:** seat-bar reasons are in host words: "Their table · finish by 8:10 PM · next party 9:00 PM". "Or tap…" is said only once.
- **G5:** the party of 9+ line is said once: "For 9 or more guests, please call us."
- **G8:** texts have no "!" and use absolute links (`lib/domain/links.ts`; origin from `GUEST_LINK_ORIGIN`, fallback `https://reservations.example`). The outbox still links them to this app.
- "calm" is removed from `/` and from the alerts empty state.
- Fewer demo markers: inline "(mock)", "· mock" and "Mock …" labels are removed from the host, ops, waitlist, booking, location switcher and home screens. The ribbon stays, along with the explanatory Outbox and Payments banners and the test-card badge on the card step.
- **Dark light-tablet screenshot:** this was not a theme bug. On purpose, `/host` ignores the OS appearance and defaults to dark (dim room). A capture made with `colorScheme: "light"` therefore renders dark unless the stored choice is light. `ThemeScope` now also accepts `?theme=light|dark` on `/host` and remembers it. I checked that `/host?theme=light` renders light, with `html[data-theme=light]`.

## New server or API surface
- Reservation actions:
  - `kitchen_told`: audit only.
  - `charge_fee` and `chargeFee`: refused for the host role.
- Visit actions:
  - `reopen`: within 15 minutes of clearing, when the tables are still free.
  - `unseat`: walk-ins only.
- `ReservationPatch.withoutTable` is for staff only.
- Guests inside the cancel window get the time and add-guests restrictions described in fix 9.
- New `lib/domain/links.ts` and `features/host/serviceLabel.ts`. The service name comes from the running or next period.

## Skipped or partial
- **One filled control per region** (principle 3: `Seat` on the next actionable row only) and the **Now block replacing the bell**: these are part of the redesign, not these fixes. Rows due within 30 minutes still each have a filled `Seat`.
- **Fee approval queue in Admin (A6, redesign part)**: not built. It needs real roles and auth.
- **Auto "Running late?" text vs host tap (G8, second half)**: left automatic. Only its link and copy were fixed, because it is a product decision.
- **End-service sheet**: waits for the redesign.
- **Inline demo notes on guest data**: "(mock address)" in the seeded location address and "Demo: Square is not connected" on the guest payment row are still there. They come from seed data and the payment safety note, and the plan keeps the test-card notice on the card step.
- **Client demo clock (`lib/client/clock.ts`)**: unchanged. The business date comes from the server snapshot.
- **Fee amount when a guest drops guests inside the window**: it follows the existing rule (fee = per guest × new party size).
