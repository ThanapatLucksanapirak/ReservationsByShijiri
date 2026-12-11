# Functional UX audit: host, guest, admin (Phase 1 build)

> Method: ran the app (`next dev`, port 3150, mock data, demo clock at Fri Dec 11 5:40 PM) and drove it with Playwright at
> 1180×820 and 1024×768 (host, dark), 1440×900 (admin and ops) and 390×844 (guest). Moved the clock with
> `POST /api/demo/clock {advanceMin}` + `POST /api/ops/tick`, the same calls /ops uses. Scenarios: Friday rush (3 walk-ins,
> 2 late tables, a party of 6 and a party of 5 on a combination), guest changing party size, regular with an allergy
> arriving, seating a waitlisted party, moving and combining tables, end of night, full guest booking, manage and waitlist pages,
> every admin section. Every finding below was seen in the running app unless marked *(code)* (read in source to confirm the cause).
>
> Tags: **[fix-now]** = direction-independent: behaviour, copy or logic. Safe whatever the visual redesign turns out to be.
> **[redesign]** = needs a layout or interaction decision, so do it with the new visual direction.
> Severity: **P0** = wrong outcome or broken trust at the stand · **P1** = real friction every service · **P2** = polish.

---

## 0. The short version

The engine is good: seat suggestions, "tight" warnings, rule captions ("Late after 10 min · Admin › Booking rules"), honest
no-show fee wording and the guest flow are all solid. What makes it feel unfinished at the stand is:

1. **It still says things that aren't true.** Tables 50 min from a booking show green "Open". A held table shows "Held" but is
   offered as seat suggestion #2. Admin says "Hosts see this exact layout" but the host floor is an auto-grid. Ctrl+Z
   opens alerts. Same-day bookings say "Free cancellation ended yesterday".
2. **Three different seat flows, and four centred modals on a screen that was meant to have none.** Reservation seating
   uses the floor + seat bar (good). Waitlist seating and walk-ins use a centred modal with two table chips and no floor.
   Edit, no-show confirm, waitlist detail and new reservation are also centred modals.
3. **Alerts don't scale.** Over the night one late table makes 2 cards, one blocked booking makes 3 (conflict + over-turn
   on each table), and an unseated night produced 13 "Needs you" cards. The VIP and allergy heads-ups in the spec never fire.
4. **The night never ends.** No close-out. At 11:30 PM eight bookings are "360 min late" with an `Arrived` button. After
   midnight they disappear without ever being marked no-show.
5. **The row action is nearly always `Arrived`.** Eight identical tinted buttons, including for parties due in 3 hours.
   The one action a host needs (seat) takes two taps through the detail.

---

## 1. Host stand (`/host`)

### 1.1 Floor truthfulness

| # | Finding | Evidence | Sev | Tag |
|---|---|---|---|---|
| H1 | **Green "Open" is not honest.** T7 (2–4) shows `Open · until 6:30 · 50 min`. T8 (4–6) shows `Open · until 7:00 · 1 h 20 m`. No party can do a 2–3 h turn in either gap. Spec §2.3 (binding): Open only if the table can hold the *shortest turn that fits it*; otherwise Reserved soon. Cause *(code)*: `lib/domain/status.ts` uses `conflictLookaheadMin` (30) as the threshold, not the shortest turn. | 5:40 PM floor | P0 | fix-now |
| H2 | **Held table is offered for seating with no warning.** P2 is drawn `Held · from 8:00 · Held for owner's guests` (hatched). It is suggestion #2 for Nguyen, the only "Seat now" option for a walk-in of 2, and the "P2 fits" chip for waitlist Quinn. The reason line ("Exact fit · Free until 8:00 PM") never mentions the hold. The tile is also wrong the other way: at 5:40 the table is free until 8:00, so it should read `Open until 8:00 · held after`, not `Held`. | seat mode, walk-in 2, waitlist row | P0 | fix-now |
| H3 | **Late reservations drop off the table but stay in the list.** At 8:10 PM T1 (Brown, 6:00) and T4 (Clark, 5:30) show `Open · all night`, while their reservations are still in Upcoming as "130 / 160 min late" with `Arrived`. T7 (Lopez, 100 min late) still shows reserved. Two sources of truth that disagree. | 8:10 PM floor vs rail | P1 | fix-now (one rule: a table stays reserved until the booking is resolved, or a "release after X min late" rule names itself) |
| H4 | **Seated tiles are inconsistent.** Walk-in on P2 reads `2 · 2:00` (no "left", no next booking). T6 reads `3 · 2:20 left · next 8:00`. The P1 walk-in was "seated 3:35 PM", before the 5 PM opening (seed). | after walk-ins | P2 | fix-now |
| H5 | **The admin floor and the host floor are different pictures.** Admin draws T8 low-centre and the Patio top-right, and says "Hosts see this exact layout". The host floor auto-grids rows of four with the Patio below. A host trained on the room will hunt. | /admin floor vs /host | P1 | redesign (render from `x,y,w,h` as spec §1.4; fall back to the grid only when it can't fit) — remove the false sentence now **[fix-now]** |
| H6 | **No "clearing / reset" state after a party leaves.** `Clear table` sends the table straight to green Open. In a tasting-menu room the table needs 10–15 min to reset (linen, silver). SevenRooms has *Bus Table*. POS integrations for OpenTable/SevenRooms move tables through *Check dropped → Paid → Bussing*. Without it, a walk-in gets seated at a dirty table. | after Clear table | P1 | fix-now (logic: optional `resetMin` per location; tile shows "Resetting · 0:12") / redesign for the tile look |
| H7 | **No course/progress on seated tables.** The only signal is the time-based turn bar. Hosts in long-turn rooms ask "are they on dessert?" to quote walk-ins. Competitors take this from the POS (Starter/Main/Dessert/Paid). For Phase 1, a manual "Dessert" / "Check" tap on the seated detail would feed better wait quotes. | T2 detail | P2 | redesign (later: Square) |

### 1.2 Rail and row actions

| # | Finding | Sev | Tag |
|---|---|---|---|
| H8 | **The row button is `Arrived` on every booked row, including 8:30 PM at 5:40 PM.** 8 identical tinted buttons make a wall. Seating a party that walks in and goes straight to the table takes 3 taps: open detail → `Seat` → `Seat at T7`. Spec §1.6 says the row primary is `Seat`. Suggest: `Seat` for arrived and for anyone due within ~30 min. Later rows show no button, only the time (tap the row for actions). | P1 | fix-now |
| H9 | **An arrived party can wait for an hour with no alert.** Nguyen showed "Here 1 h 02 m" with no Needs-you card, and later "Here 5 h 52 m". Missing rule: arrived but not seated for > X min ("Nguyen has been waiting 15 min. T3 is ready."). This is the most visible hospitality failure in fine dining. | P0 | fix-now |
| H10 | **`Card hold · mock` pill on every row.** It's noise that pushes VIP/allergy pills to a second line. Show payment only when it matters (deposit paid, no card on a large party). Keep the detail section. | P2 | fix-now |
| H11 | **Search hides Needs-you and the tabs, and the result row still offers `Arrived` as its only action.** OK for now. Pressing `W` and `?` did nothing with focus on the page body (spec §5.4 shortcuts). | P2 | fix-now |
| H12 | **The walk-ins have no names.** Everything says "Walk-in" (two seated walk-ins on P1/P2 can't be told apart in the Seated tab or in alerts: "Walk-in's turn ended 8:00 PM"). Default to "Walk-in · 2 · T6" or prompt for a first name (optional, prefilled). | P2 | fix-now |
| H13 | **Seated detail has no guest context.** T2 detail shows party, times and actions, but not the guest's tags, allergy, occasion or notes. Those live only on the reservation detail. A server asking "which table is the anniversary?" can't get the answer from the floor. | P1 | fix-now (render the same heads-up strip) |
| H14 | **"Mia Lopez" appears twice in the detail** (back bar + heading). **"Shellfish" appears four times** (pill, banner, visit note title, visit note body, guest note). The heads-up strip should *replace* the duplicates, not add one. History shows the raw seed line: `Seed: Mia Lopez, party of 4, 18:30` (24 h time, internal word). Payment line: `Policy agreed … · vhold-v1` (a "v" is prefixed to a version that already starts with a letter; `Detail.tsx:351`). `Free cancel until Thu, Dec 10` shown for a same-day booking with no "ended". | P2 | fix-now |
| H15 | **No "Kitchen told" acknowledgment on allergies** (spec §4, brainstorm #12). The allergy banner is static, so there's no record anyone passed it on. | P1 | fix-now |
| H16 | **No shift notes / pre-service brief.** The spec brainstorms a pre-shift card (#16). OpenTable ships pre-shift digests with shift notes. A host arriving at 4:30 needs "31 covers, 1 VIP, 1 shellfish, a birthday 6-top, a 5-top on T5+T6". | P1 | redesign (new surface) |

### 1.3 Seating, moving, combining

| # | Finding | Sev | Tag |
|---|---|---|---|
| S1 | **Three seat flows.** Reservation → floor seat mode with ranks 1–3, override by tapping any table, honest "Tight" copy (good, keep). Waitlist `Seat` → centred modal with 2 chips (`P2 · until 8:00`, `T6 · until 8:00`) and no floor, no override, no combo. Walk-in → centred modal with a radio list. One flow (the floor + seat bar) should serve all three. | P0 | redesign |
| S2 | **Combinations are implicit.** Tapping T6 for a party of 6 silently selects `T6 + T7` ("Tight: T6 + T7 is booked at 6:30"). There's no "+ Add table" chip (spec §1.8.4) and no way to pick *which* neighbour. Combined bookings on the Timeline are two unrelated blocks (`8:00 Reyes · 5` twice), with no join. | P1 | redesign (chip + join bar); the copy "T6 + T7 is booked" → "T7 is booked at 6:30, so T6 + T7 only has 49 min" **[fix-now]** |
| S3 | **No split.** You can't move part of a combo (one guest leaves, free T6) or un-join a combination mid-visit. That's acceptable for Phase 1 but should be listed as known. | P2 | redesign |
| S4 | **A disabled button that reads like a call to action.** On an occupied table the bar shows "T2 is seated (Kim, 1:25 left)" and a disabled `Seat at T2`. Label it `T2 is taken`, or hide it and keep `Use T3`. | P2 | fix-now |
| S5 | **Reason copy uses engine words.** "Leaves a 50 min gap", "Assigned table · Exact fit · Free for the rest of the day. Or tap any table." Seat bar for Reyes: "…Tap a table to see how long it is free. Or tap any table." (said twice). Hosts say "they'd finish by 7:45, next party 8:30". | P2 | fix-now |
| S6 | **"Free until 7:30 PM" for T8 when seating Patel (6) early.** Nothing on T8 starts at 7:30, so the end time is wrong or unexplained. | P1 | fix-now (investigate) |
| S7 | **The allergy isn't in the seat bar.** When you seat Lopez, the bar says `Seat Lopez · 4 … Seat at T7`. The allergy is only visible if the detail happens to be open behind it. Spec §1.7 puts the heads-up at seat time. | P1 | fix-now (one line: "Shellfish allergy · tell the kitchen") |
| S8 | **Move works** (`Move` → floor mode "Move Kim · 2 → Move to P2"). But the first suggestion is the held P2 again (see H2). | — | — |

### 1.4 Walk-ins and waitlist

| # | Finding | Sev | Tag |
|---|---|---|---|
| W1 | **The walk-in is a centred modal that dims the floor** (known). "Tables update live" is written on top of a floor you can't see. | P1 | redesign |
| W2 | **A near-fit is presented as failure.** Walk-in 3 at 5:40: "No table for 3 for the full 2 h 30 min turn". T6 would give them 2 h 19 m of 2 h 30 m (11 min short). The waitlist form (name required) then opens, with the quote "**Over 2 hours** · 3 parties ahead · Ask the guest to call or check back". The actual answer, `Seat at T6 anyway`, sits under the form, below the fold. A fine-dining host seats that party immediately. Rule: within ~15 min of a full turn (configurable) = primary `Seat at T6` + "They'll need to finish by 8:00". | P0 | fix-now (logic + order) |
| W3 | **Wait quotes ignore party size.** "3 parties ahead" counts two 2-tops and a 4-top for a 3-top that none of them compete with. "Over 2 hours" was quoted while a 4-top that fits frees at 7:50 (2 h 10 m), i.e. the quote isn't based on the floor. | P1 | fix-now |
| W4 | **Seat toasts for walk-ins have no Undo** (`Walk-in · 3 seated at T6`), and neither does `Clear table` (`P1 is clear. Walk-in finished.`). Spec §5.3: Undo 8 s on both. Reservation seat and no-show toasts do have Undo. | P1 | fix-now |
| W5 | **Smart waitlist prompt not raised.** At 5:40 the Harper row says `T6 fits` but no Needs-you card "T6 fits Harper (2). Notify?" (spec §1.10, brainstorm #7). The row hint is good. The card is the part that makes hosts act. | P1 | fix-now |
| W6 | **The waitlist detail is a centred modal**, while the reservation detail pushes into the rail. Same object type, two patterns. | P1 | redesign |
| W7 | **The host and the guest see different quotes.** Host: Harper "waited 12 min · quoted 20–30". Guest page: "About 5–20 min". It may be "remaining", but neither screen says so. Label host as "quoted 20–30 · ~8–18 left". | P2 | fix-now |
| W8 | **Notified guests never expire.** "Quinn hasn't come back (153 min)" stays a card all night. After 2× the reply window, offer `Remove · walked away` as the primary action. | P2 | fix-now |
| W9 | **The guest waitlist page has no "On my way" / "I'm here" buttons** (known). SevenRooms and Toast both route guest replies into the host app via two-way SMS (from search). Resy shows remote-joined parties as "On the way" (Resy help centre, from search). | P1 | fix-now (mock buttons → host row pill) |

### 1.5 Alerts ("Needs you")

| # | Finding | Sev | Tag |
|---|---|---|---|
| A1 | **The same problem raises several cards.** For T2 (Kim over, VIP Martin waiting) there were two cards: *Table conflict* + *Over turn*. For Reyes on T5+T6 there were three: *Table conflict* + *Over turn T5* + *Over turn T6*. Spec rule 3 (dedupe; escalation replaces). | P0 | fix-now |
| A2 | **Card titles are truncated** in the collapsed stack: "Clark hasn't arriv…" / "Brown hasn't arri…". The name and the minutes are the content, so wrap to two lines. | P1 | fix-now |
| A3 | **VIP-arriving and allergy-arriving heads-ups never fire** (spec §4; nothing was raised 30 min before Lopez 6:30 or Martin 7:30). | P1 | fix-now |
| A4 | **Ctrl/⌘+Z is bound to the newest toast action, whatever it is.** When the newest toast is an alert ("Brown hasn't arrived · Open"), Ctrl+Z *opens alerts* instead of undoing the seat you just made. The screen-reader text reads "Press Control Z to open." *(code: `components/ui/Toast.tsx:244`)*. Bind the shortcut only to Undo actions. | P0 | fix-now |
| A5 | **Alert toasts drop over the top bar** (known): top-centre, covering the nav, the location and part of the search. Spec: bottom-centre of the main pane, max 2. The alert is also already in Needs-you, so the toast is a duplicate. | P1 | fix-now |
| A6 | **The no-show card doesn't say who can charge.** "Card on file (mock). $50 fee only if you charge it." The confirm dialog then offers any role a "Charge the mock no-show fee ($50)" checkbox. Spec §5.3: host sees "A manager can charge the fee later". PRODUCT principle 3: fees need manager approval. There's also no approval queue anywhere in Admin. | P1 | fix-now (role-gate checkbox; copy) / redesign (approval queue) |
| A7 | The rule captions ("No-show prompt after 20 min · Admin › Booking rules") are excellent. Keep them. | — | — |

### 1.6 End of night

| # | Finding | Sev | Tag |
|---|---|---|---|
| E1 | **No close-out.** At 11:30 PM: 8 bookings in Upcoming, "180–360 min late", each with an `Arrived` button. Seated tables at "+4:25 over", 8 Needs-you cards. Industry practice (OpenTable resource + checklists, from search): after service, tag every unseated booking as no-show / late cancel / arrived-and-walked, and mark no-shows within 48 h. Needed: an "End service" sheet: N unresolved → one-tap `Mark all no-show` (fees still off), `Clear all tables`, then a one-line summary (covers, walk-ins, no-shows). | P0 | redesign (sheet); the data rule below is fix-now |
| E2 | **At midnight everything vanishes unresolved.** At 1:30 AM the header becomes "Weekend Lunch · Sat, Dec 12" but lists 6:00/7:00 PM dinner bookings under it. Friday's unresolved bookings never became no-shows, and the visits were never finished (lost history, wrong guest no-show counts). Tiles read `Open · until 7:00 · 17 h 30 m`. | P0 | fix-now (business-day rollover: keep "tonight" until close-out or e.g. 4 AM; label service by the bookings, not by the weekday) |

### 1.7 Other host screens

| # | Finding | Sev | Tag |
|---|---|---|---|
| X1 | **The phone/new-reservation modal is thin.** No guest lookup by phone/name (regulars re-typed every time), no occasion/allergy fields (notes only), no table choice, no availability in the time list, no email/SMS consent. The placeholder `(555) 010-0142` reads like a filled value. | P1 | fix-now (fields + lookup) / redesign (rail sheet, not modal) |
| X2 | **Edit party size: the time list lies for the new size.** Changing Lopez from 4 → 6 still lists 6:30 PM as fine. On Save: "Not changed. No table or combination for 6 is free for the whole turn at that time." There's no host override ("Save and I'll find the table") and no table picker. Party size changes at the stand are the most common edit, and spec §1.7 asks for an inline stepper in the detail header. "busy slot" is engine wording. | P0 | fix-now (recompute availability on size change; allow host override with warning) |
| X3 | **The staff nav on the host iPad includes `Book` and `Demo`** (1024: bottom tab bar Host / Admin / Demo / Book), costing 56 px of the floor height the spec fights for. Even in the demo, "Book" belongs in the demo tools. | P2 | redesign |
| X4 | **The Timeline's left edge clips** ("M" for 4 PM). The now line isn't at 1/3. There's no covers-by-hour line, and the **service line signature was never built** (known). | P2 | redesign |
| X5 | The demo clock chip links to /ops instead of opening the +5/+15/+1 h popover (spec §1.12). It costs a page change every time you advance in a demo. | P2 | fix-now |

---

## 2. Guest (390×844)

| # | Finding | Sev | Tag |
|---|---|---|---|
| G1 | **Same-day confirmation says "Free cancellation ended Thursday, December 10 at 7:00 PM."** (known; `features/booking/text.ts:239`). Seen on both the confirmation and the manage page. For a booking made inside the window say "This booking is inside 24 hours, so the $25 per guest fee applies if you cancel or don't arrive." The Reserve step already says this better. | P0 | fix-now |
| G2 | **Step 1 is heading-heavy.** "Step 1 of 3 / Choose a date and time" (two lines of display type) + rule + "Choose your party and a time." Only the first row of times is visible above the sticky bar on a 390×844 phone. The sticky bar shows a filled-looking `Continue` while it's disabled. | P1 | redesign |
| G3 | **The date strip shows no availability.** Every day looks bookable until tapped. Resy/OpenTable grey out or mark sold-out dates. | P1 | fix-now (data) / redesign (look) |
| G4 | **No path when a time is gone.** No "Notify me if 7:30 opens" (Resy Notify: a future waitlist guests can join themselves; staff need an email; from search). This is high value for a 30-seat room that sells out. | P1 | redesign (later) |
| G5 | **Party of 9+ copy repeats itself:** "For 9 or more guests, please call us." + "For 9 or more, let's plan it together." + "…please call us and we'll take care of everything." | P2 | fix-now |
| G6 | **Manage page inside 24 h: no changes at all**, not even party size down or adding an allergy ("Changes within 24 hours are handled by phone"). Allow allergies/notes and party-size *decreases* online (they can only free capacity). The page also has no "Running late" button. | P1 | fix-now |
| G7 | **Guest extras not built** (known): "I'll be there" reconfirm, "On my way", marketing opt-in. | P1 | fix-now |
| G8 | **Mock SMS copy breaks the voice rules:** "Quinn, your table is ready!" (exclamation). Links are relative (`/w/demowait…`). An automatic "Running late?" text went to Clark at 10 min late without a host tap, while the spec has `Text guest` as a host action. Decide: auto with a rule caption, or host tap. Today it's silent. | P2 | fix-now |
| G9 | The details step is good (allergen chips + kitchen note + "booking for someone else"). Keep it. | — | — |

---

## 3. Admin (1440×900)

| # | Finding | Sev | Tag |
|---|---|---|---|
| D1 | **"Hosts see this exact layout" is false** (see H5). | P1 | fix-now (copy) |
| D2 | Capacity shows `1–2` in Admin but `2` on host tiles for the same table. Pick one convention (host: max; admin: min–max is fine, but label it "seats 1–2"). | P2 | fix-now |
| D3 | **No closures / special dates** (holidays, private events, a single-night menu change). Day one for a fine-dining group. | P1 | redesign |
| D4 | **No fee approval queue** even though Payments says "Fees are only charged after a manager approves". There's no place to approve one. | P1 | redesign |
| D5 | **No experiences / prepaid tasting menu.** Tock's core for tasting-menu rooms is prepaid "experiences" plus deposits and holds, with pre-visit dietary questions (from search). The current model is deposit/hold only. That's acceptable for Phase 1, but name it as a gap. | P2 | redesign (later) |
| D6 | The Details time zone select lists 418 zones. Fine (it filters), but default to the group's existing zone and collapse the list. | P2 | fix-now |
| D7 | Hours: "Service past midnight isn't supported yet." This combines with E2: long dinners already run past midnight (the hours helper itself says "may stay until 1:00 AM"). | P1 | fix-now (business-day) |
| D8 | The Admin nav icon is a sun, the same glyph as the theme toggle next to the clock. | P2 | fix-now |

---

## 4. What competitors do that a host will expect on day one

From search; vendor/integration docs, not verified first-hand:

- **Table lifecycle beyond seated:** Partially seated (some guests arrived), Check dropped, Paid, Bus table / Gone
  (SevenRooms via POS-integration guides: Swiftpos, Ordermate, Lightspeed). OpenTable via POS shows Starter / Main / Dessert / Paid (Lightspeed, GoTab).
  → We need at minimum **Partially seated** and **Resetting**. Check/Paid can wait for Square.
- **Two-way guest SMS into the host app** (SevenRooms, Toast): guest replies ("running 10 late", "on my way") land on the row.
- **Remote waitlist "On the way"** status and "Table ready" text with reply-to-confirm (Resy help centre).
- **Notify / future waitlist** for sold-out times (Resy).
- **Pre-shift digest with shift notes** (OpenTable).
- **Post-service close-out:** tag every unseated booking (OpenTable resources; restaurant checklists).
- **Prepaid experiences + pre-visit dietary survey** (Tock).
- **Server sections** on the floor (OpenTable). Later, but fine dining assigns captains to sections.

Sources: sevenrooms.com/platform/table-management · help.swiftpos.com.au/sevenrooms · help.ordermate.com.au/sevenrooms-reservation-integration ·
k-series-support.lightspeedhq.com (SevenRooms + OpenTable integration articles) · success.gotab.io/knowledge/opentable-integration-overview ·
helpdesk.resy.com (Notify, Mobile Waitlist) · sevenrooms.com/blog/restaurant-waitlist-hospitality-guide · sevenrooms.com/platform/reservations-waitlist ·
support.toasttab.com (Toast Tables guest experience) · opentable.com/restaurant-solutions/resources/setting-expectations ·
exploretock.com/join/restaurant-reservation-system · restaurant.opentable.ca (server sections).

---

## 5. Suggested order of work

**Fix now (behaviour, copy, logic; survives any redesign)**
1. H1 honest green · H2 held tables out of suggestions and tile copy · H3 one rule for late bookings on the floor.
2. A4 Ctrl+Z only undoes · A1 dedupe conflict/over-turn into one card per table · A3 VIP/allergy heads-ups · A2 no truncation.
3. H9 "waiting at the stand" alert · W2 near-fit walk-in = seat now · W3 quotes by party size · W4 Undo on walk-in seat and clear.
4. E2 business-day rollover (no midnight wipe) · X2 party-size edit recomputes + host override · G1 same-day cancellation copy.
5. H8 row action = `Seat` when due/arrived · S7 allergy in the seat bar · H13 guest context on seated table · H15 Kitchen told.
6. Copy sweep: H14, S4, S5, G5, G8, D1, D2, A6 (role-gated fee).

**Needs the redesign (decide with the new visual direction)**
- S1/W1/W6/X1: one seat flow on the floor; every host sheet in the rail, no centred modals.
- H5 floor drawn from Admin coordinates · H6/H7 resetting + course states on the tile · S2 explicit combine chip + join bar.
- E1 End-service sheet · H16 pre-service brief · X4 service line + Timeline polish · X3 host chrome on iPad.
- Guest: G2 step 1 density, G3 availability on dates, G4 notify-me. Admin: D3 closures, D4 fee approvals.
