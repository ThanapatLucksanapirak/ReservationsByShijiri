# Operate inspiration: host stand (iPad) and admin (laptop)

Research for the staff side of Reservations by Shijiri. Written 2026-12-11 in answer to the owner's note:
"It looks good for a draft but it feels off, not polished, too generic. The main thing is it feels AI."

## How to read this file

- **[fetched]**: I read the primary page myself.
- **[search]**: taken from search-result summaries. The page itself could not be fetched from this sandbox, so
  treat it as "(from search, unverified)". Wording may be a paraphrase.
- **[inference]**: my reasoning, not a source claim.
- **Blocked:** reddit.com refuses the search tool outright, so **there are no Reddit quotes in this file**.
  r/Serverlife, r/KitchenConfidential and r/restaurantowners were not reachable. The staff opinions below come
  from G2, Capterra, the App Store (via search), vendor help centres and one OpenTable design write-up. These
  hosts also failed to fetch directly: opentable.design, medium.com, resy.com, sevenrooms.com, squareup.com,
  support.toasttab.com, toasttables.canny.io, apps.apple.com, linear.app, blog.superhuman.com, macstories.net,
  vercel.com, blakecrosley.com, unsung.aresluna.org. `developer.apple.com` worked (HIG Color, Behind the Design: Flighty).
- I give no specifics that weren't in a source. Where I couldn't find something (for example, a vendor's exact
  colour legend), I say so.

---

## 1. What the current screens do that reads as "AI" (from docs/screenshots 09, 10, 11)

These are the gaps the research below is meant to close. Each one links to a source-backed move in §4 or §5.

1. **One alert shown in three places.** "Clark hasn't arrived" appears in a stacked toast over the top bar, in the
   "Needs you" card and as the bell badge "4". The toasts also cover the cover count and search. (See V11, F22.)
2. **Every table is outlined in colour.** On a 7:00 PM floor, 5 of 8 dining-room tables have amber *dashed*
   outlines, two are blue, one is green, P1 is red and P2 is green. If everything is highlighted, nothing stands out.
   Dashed lines also read as "draft" or "placeholder", not "booked". (V2, V3, V4.)
3. **The floor is a grid of identical cards, not the room.** T1–T8 sit in a uniform 4×2 grid and the patio tables
   are pills. A host who knows the room can't find "the corner two-top by the window" at a glance. Real host tools
   draw the actual layout. (V1, F19.)
4. **Chip soup in the rail.** Each row has 2–3 tinted pills (late, card hold, regular, allergy, birthday, deposit),
   each in a different hue. "Card hold · mock" appears on every row, so it says nothing. (V2, V6, V9.)
5. **A filled button on every row.** Six identical tinted "Arrived" buttons plus "Seat", "Reservation" and
   "Walk-in". Apple's HIG says to put colour on the background of only one control ("Refrain from adding color to
   the background of multiple controls"). (V3.)
6. **Truncated alert copy:** "Clark hasn't arriv…" / "Brown hasn't arri…". When the one card that matters is cut
   off, the screen looks auto-generated. (V12.)
7. **The legend is needed to read the floor.** Six swatches sit along the bottom. When a legend is required, the
   encoding isn't doing its job. (V4.)
8. **The timeline shows one combined booking twice.** "8:00 Reyes · 5" appears on both T5 and T6 with nothing
   linking them. Square shows merged tables "as a linked group". (F14, V14.)
9. **The state model lets things go stale.** A 5:30 party that is 90 minutes late is still "reserved soon" in
   amber, the same treatment as a party due in 15 minutes. Flighty's founder: the app has to "shine when things
   go awry". (F23, V7.)

---

## 2. Restaurant products: what hosts praise and complain about

### SevenRooms
- **Praise [search, G2]:** "floor management is excellent". It helps "control and manage the flow of the guests" and
  handles walk-in waitlists. The waitlist gives "a seamless flow between the host and the floor manager".
  https://www.g2.com/products/sevenrooms/reviews
- **Complaints [search, G2/Capterra]:** you have to buy an iPad for the floor plan. When one group has two
  bookings, the system "merges them together like one reservation". One user "cannot edit the name on a booking".
  It's hard to find old contacts when a guest comes back. Reporting is weak. One reviewer calls the colour scheme
  "dull". A reporting redesign was "hard to learn" and the old version was "easier to navigate". Front-of-house
  staff find the feature-heavy interface harder to use under pressure (aitoolshop review).
  https://www.capterra.com/p/165480/SevenRooms/reviews/ · https://aitoolshop.co/reviews/sevenrooms-review/
- **Features [search, vendor]:** drag-and-drop tables, sections and combinations. The auto-seating engine "weighs
  party size, table shape, turn time and reservation notes together". A synced server roster "tracks time since
  last seating, total covers and active covers". Server initials appear on the floor plan. Guest profiles flag
  regulars, high spenders and first-timers. **Pre-Shift** is a unified pre-service view; a Spago GM called
  group-by-server "an 'a-ha' moment". The floor shows "what is seated, what is being cleared and how long each
  party has been occupied". https://sevenrooms.com/platform/table-management/ ·
  https://sevenrooms.com/en/press/sevenrooms-pre-shift-feature-empowers-teams-to-streamline-pre-service-operations
- **Status vocabulary [search, third-party integration doc]:** "Partially Seated" means a table is assigned but not
  every guest has arrived. "Seated" means everyone is there. https://help.swiftpos.com.au/sevenrooms
- **Seat by drag [search, Square help]:** "From the Floor Plan view, drag and drop your party to the table … Select
  Seat on the prompt." https://squareup.com/help/us/en/article/8270-sevenrooms-and-square-for-restaurants

### Resy OS
- **Praise [search]:** "very intuitive and easy to use". Notify (the cancellation list) is "the best part about this
  software for filling seats". Live chat support. https://www.capterra.com/p/197806/ResyOS/reviews/
- **Complaints [search]:** "freezes frequently". An update stopped the app working in portrait, which hurts
  restaurants with iPad stands. A "lock timeout fail ID" error about half the time when booking. Notifications
  that "do not actually notify you". Pacing is limited to cover counts. https://restauranttools.ai/tools/resyos
- **Features [search]:** a remote/mobile waitlist where guests who join from their phone appear in an **"On the
  way"** status (https://helpdesk.resy.com/how-to-use-mobile-waitlist-rkj_bD7Iu). Floor plans are edited on a
  computer in a web editor and can also be edited on the iPad. "Real Time Course Statuses". Turn times are set per
  table size.

### Tock Dashboard (the fine-dining reference)
- **Praise [search, G2]:** "clearly and easily plot your floor plan, seat and move tables, and make pertinent notes
  visible to hosts or other managers". Runs on several iPads at once. https://g2.com/products/tock/reviews?page=2
- **Complaints [search, App Store]:** "can't look at timeline, can't look at service/floor plan" after an iOS
  update. "Where is the floor map?" Crashes after a few minutes. "Too many steps, too many filters when switching
  between venues" (multi-venue manager: relevant, since the owner has 2–5 locations). Logs users out "almost
  every week". https://apps.apple.com/us/app/tock-dashboard/id1272762298?see-all=reviews
- **Features [search, vendor]:** floor plans span several rooms and reflect each room's physical layout. Slot-based
  table management. Assignments are re-optimised nightly "to move diners after reservation changes, while staff
  stay in control". Sections show on the Timeline and Service tabs.
  https://exploretock.com/join/restaurant-table-management-software/ ·
  https://exploretock.com/join/resources/features-improving-restaurant-services-2022/

### OpenTable (GuestCenter / OpenTable for Restaurants)
- **Their own design research [search, opentable.design / Medium]:** a host said "it takes too many steps to find
  the right info at the right time", and that guest information was "buried too deep". The redesign added a
  **focused operational view**, a **dark UI**, new status colours, a list with "brighter color flags and more
  visit-specific information", and a floor plan with "larger indicators and revised fonts and colors for
  accessibility". The aim was to "flag what needs attention and when". The article is about seven years old.
  https://medium.com/opentable-design/designing-for-hospitality-and-performance-9d9360ecc23c
- **Complaints [search, App Store / G2]:** "too many steps to do simple things like seating guests". The new desktop
  version needs "about twice as many keystrokes". Stats, overview and floor plan views "take forever". The iPad
  doesn't sync with the other iPad or managers' phones, so staff see different names and counts. The iPad and
  desktop versions differ, which confuses staff. Notes display differently on each. No floor plan on iPhone,
  so tables can't be pre-assigned from the dining room. A crowded interface.
  https://justuseapp.com/en/app/766049754/opentable-for-restaurants/reviews ·
  https://www.g2.com/products/opentable-for-restaurants/reviews?qs=pros-and-cons
- **Features [search]:** one-tap pacing and availability changes from the host stand, with rules for the beginning,
  middle and end of a shift. A POS integration moves table status through **Appetizer → Entrée → Dessert → Paid** so
  hosts can predict which tables will free up. https://www.spoton.com/integrations/opentable/

### Yelp Guest Manager
- **Praise [search, G2]:** when texting works, it "allows the hosts to be more proactive … and help clear tables".
  Guests get one text when added and another when their table is ready.
- **Complaints [search]:** texts don't arrive when reception is poor. Staff work around it by putting the phone
  number in notes and doing "a quick lap around the waiting area". Message templates are hard to customise.
  Guests get duplicate confirmations. https://www.g2.com/products/yelp-guest-manager/reviews

### Toast Tables
- **Features [search, Toast support]:** tables are drawn with barriers and labels. A table shows its number in the
  colour of its dining status, plus server, timer and order total. **Overlapping reservations on a table turn red.**
  Light and dark modes use the same status colours. Two-way messaging means guest replies show in the host app and
  hosts aren't limited to templates. https://support.toasttab.com/en/article/Using-Toast-Tables-Waitlist ·
  https://support.toasttab.com/en/article/Toast-Tables-The-Guest-Experience
- **Feature requests and complaints [search, Toast Canny/community]:** flow control per service area rather than per
  whole shift. Notify the server when their table is seated. Seat more than one party at a table. Easier moving of
  a pre-assigned reservation: in the timeline you long-press and drag, but "scrolling through tables made reseating
  slow". https://toasttables.canny.io/feature-requests

### Square for Restaurants
- **[search, Square help]:** floor plan indicators show how long a check has been open and can change a table's
  colour after a set time. Merged tables show "as a linked group". Square's floor plan doesn't colour tables by
  course status (community answer). https://squareup.com/help/us/en/article/8146 ·
  https://community.squareup.com/t5/Orders-Menu-Items-Catalog/Visual-Indicator-for-Courses-on-Hold-in-Square-for-Restaurants/m-p/803301

### Eat App
- **Praise [search]:** floor plans "way better than open table". The "simple design" makes it "easy to visualise table
  utilisation and turnover times". "Excellent UI/UX for Fast, Efficient Reservation Management". Easy to train staff on.
- **Feature [search, help centre]:** "In Timeline View, click any empty cell to create a reservation. The table number
  and reservation time will be filled in automatically." The floor shows "how long each party has left".
  https://restaurant.eatapp.co/knowledge/timeline-view · https://restaurant.eatapp.co/table-management
- **Complaints:** support quality (reviews conflict) and few POS integrations.

### Tablein
- **[search]:** the floor plan is "live, on every screen". The evening can be switched to a **printable list**. Three
  views: Floor, Grid, Calendar. One reviewer found a large hall awkward on a tablet and fine on a desktop.
  https://tablein.com/ · https://www.capterra.com/p/176260/Tablein-com/reviews/

### Pattern across all of them [inference]
Hosts don't praise visual flair. They praise **fewer steps, a floor that matches the room, the right guest context
at the right moment, and devices that agree with each other**. Their worst complaints are about **trust**: freezes,
logouts, iPads out of sync, notifications that don't notify, rotation or portrait support that breaks. For a
30-seat room, being fast and correct is what makes the tool feel crafted.

---

## 3. Non-restaurant craft references (what to take from each)

| Product | What to take | Source |
|---|---|---|
| **Flighty** (Apple Design Award 2023) | "Work so well that it feels almost boringly obvious." Borrow from the departure board: "one line per flight … 50 years of figuring out what's important". Keep the counting-down number always visible ("32 minutes", then "29 minutes"). Be at your best "when things go awry". Before takeoff, switch to a small circular progress chart. | [fetched] https://developer.apple.com/news/?id=970ncww4 |
| **Apple HIG** | Don't use the same colour to mean different things. Don't rely on colour alone; add text or glyph shapes. Put colour on the background of the one primary action and "refrain from adding color to the background of multiple controls". Colours "appear bright and saturated" in dark rooms, so test in the room's lighting. Provide increased-contrast variants. Background hierarchy: primary, secondary, tertiary. | [fetched] https://developer.apple.com/design/human-interface-guidelines/color |
| **Apple iPad split view / inspector** | The primary pane is a third of the width by default. A trailing **inspector column** holds "auxiliary information related to the secondary column" and becomes a sheet when space is tight. Sidebars go at most two levels deep. | [search] https://developer.apple.com/design/human-interface-guidelines/split-views · https://developer.apple.com/documentation/uikit/uisplitviewcontroller |
| **Linear** | The theme was cut from 98 variables to three (base, accent, contrast), generated in LCH so surface elevations stay perceptually even. Two-key "G then X" navigation, with `?` showing every shortcut in a searchable sheet. Optimistic local-first updates: "it appears in the list immediately", and the change is rolled back if the server rejects it. | [search] https://linear.app/blog/how-we-redesigned-the-linear-ui · https://linear.app/enablement/guide/navigating-linear · https://performance.dev/what-makes-linear-feel-instant |
| **Superhuman** | Treat 100 ms as the most an interaction may take and aim for under 50 ms. The command palette opens and closes with one shortcut from anywhere, forgives typos ("opn" → Open) and shows each command's shortcut, which teaches the shortcuts. | [search] https://blog.superhuman.com/superhuman-is-built-for-speed/ · https://blog.superhuman.com/how-to-build-a-remarkable-command-palette/ |
| **Things 3** (Apple Design Award) | Restraint. The team is "very careful about feature requests" so the app doesn't get too complicated. Magic Plus: drag the + to exactly where the new item belongs, inline in the list. | [search] https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/ · https://apps.apple.com/us/story/id1462498106 |
| **Notion Calendar / Cron** | Keyboard-first: create and move events "as fast as editing text". A side column for a second time zone, with a row of small dots showing which one you're looking at. I found nothing specific on its "now" line. | [search] https://www.notion.com/blog/introducing-notion-calendar · https://www.notion.com/blog/rebuilding-notion-calendar-for-ios |
| **Stripe Dashboard** | Numbers right-aligned with tabular figures (`tnum`). Colour kept for status (green, red, yellow on payment states). The craft is in "spacing, the tabular number alignment …, the hover states …, the focus rings". | [search, third-party analyses] https://www.925studios.co/blog/stripe-dashboard-design-breakdown |
| **Raycast** | Three principles: "fast, simple, and delightful". Native overlays for action panels. | [search] https://raycast.com/blog/a-fresh-look-and-feel |
| **Height** | A record count in the footer "like a spreadsheet". A deliberately small Cmd-K instead of dumping all the UI into it. Sound design on interactions. | [search] https://www.june.so/great-product/height |
| **Arc** | No interface elements in the main working area; the chrome lives in an auto-hiding sidebar. "Little Arc" is a stripped-down mode for single quick tasks. | [search] https://blog.logrocket.com/ux-design/ux-analysis-arc-opera-edge/ |
| **Rauno Freiberg, "Invisible Details of Interaction Design"** | The details go unnoticed because they work. Interactions should stay robust under real-world stress. | [search] https://rauno.me/craft/interaction-design |

---

## 4. Functional features and behaviours hosts value (26)

Each item gives the source and a fine-dining adaptation for Shijiri.

1. **Seat by dragging a party onto a table**, then confirm. *(SevenRooms via Square help.)* On the iPad, drag a rail
   row onto the floor. Tap-to-select-then-tap-table stays the accessible path.
2. **Create from an empty slot.** Tapping an empty timeline cell pre-fills the table and time. *(Eat App.)* On the
   floor, long-press an open table to start a walk-in.
3. **Partially arrived / partially seated** as its own state. *(SevenRooms per Swiftpos.)* At a tasting counter,
   "2 of 4 here" decides whether to fire the amuse.
4. **Course progress fed into table state.** *(OpenTable + POS: Appetizer → Entrée → Dessert → Paid. Resy: "Real
   Time Course Statuses".)* For a 12-course menu, show "Course 7 / 12". This, not elapsed time, predicts when the
   table frees. Until a POS exists, let the host or captain bump it manually.
5. **Time-since-seated timer that changes state only after a threshold.** *(Square.)* Show neutral text until
   the table goes past its turn. Only then add colour.
6. **Conflicts turn red.** When reservations overlap on a table, show it in red. *(Toast.)* It's the one red state
   on the floor, apart from an allergy.
7. **Turn times per party size**, editable in admin. *(Resy, SevenRooms.)*
8. **Pacing / flow control one tap from the host stand**, with rules for the beginning, middle and end of service.
   *(OpenTable.)* Allow it per room or section, not only per whole shift. *(Toast feature request.)*
9. **Auto-assign that respects size, shape, turn time and notes**, always shown as a suggestion the host accepts.
   *(SevenRooms, Tock "staff stay in control".)*
10. **Overnight or pre-service re-optimisation** of table assignments after cancellations. *(Tock.)* Show it as a
    pre-shift diff: "3 parties moved".
11. **Pre-shift brief**: covers, VIPs, allergies, occasions and first-timers, grouped by server. *(SevenRooms Pre-Shift.)*
    For fine dining this may be the screen that matters most. Make it printable. *(Tablein's printable list.)*
12. **Server sections and roster** with covers and time since last seating, and server initials on tables.
    *(SevenRooms.)* 30 seats probably means 2–3 servers, so keep it light.
13. **Notify the server when their table is seated.** *(Toast feature request, "under review".)*
14. **Combined tables shown as one linked object**, not duplicated per table. *(Square.)*
15. **Guest context at the moment of arrival**: regular, first-timer, VIP, allergy, occasion. *(SevenRooms; OpenTable
    research: info was "buried too deep".)*
16. **Fast lookup of returning guests** by partial name or phone. *(SevenRooms complaint.)*
17. **Edit anything inline**, including the name on a booking. Keep separate bookings separate. *(SevenRooms complaints.)*
18. **Two-way texting inside the host app** (guest replies like "running 10 late" land on the reservation), not
    template-only. *(Toast, Waitly.)* Show delivery status, because hosts do laps of the waiting area when texts
    don't arrive. *(Yelp complaint.)*
19. **A floor plan that matches the real room**, across several rooms, edited on the laptop and viewable on any
    device, including phone. *(Tock, Resy web editor; OpenTable complaint about no floor plan on phone.)*
20. **Remote waitlist "On the way" status.** *(Resy.)*
21. **Cancellation Notify list** that offers freed tables to people waiting. *(Resy Notify, called "the best part".)*
22. **One alert surface, timed.** Flag "what needs attention and when". *(OpenTable.)* Notifications that actually
    arrive, at the right moment. *(Resy complaint; Flighty "perfectly timed notifications".)*
23. **A state model with escalation.** A party X minutes late moves from upcoming to late (holding) to "release or
    no-show?" with one decision. *(Flighty: shine when things go awry.)*
24. **All devices agree, live.** Several iPads and the manager's phone show the same names and counts.
    *(Tock praise; OpenTable sync complaint.)* Show a quiet "Synced" or "Offline, 3 changes queued" state.
25. **Works in portrait and landscape** on an iPad stand. *(Resy complaint.)*
26. **Instant actions with undo, never a spinner** (target < 100 ms). *(Superhuman, Linear.)* "Marked Clark as
    no-show · Undo" for 8 s instead of a confirm dialog, except where money moves.
27. **Laptop keyboard layer**: Cmd-K palette with typo-forgiving search and shortcuts shown inline, two-key
    navigation, and `?` for help. *(Superhuman, Linear.)* On the iPad, support a hardware keyboard but never require it.
28. **Fewer steps to seat.** Count taps: walk-in for 2 → seat should take ≤ 3 taps. *(OpenTable "too many steps",
    "twice as many keystrokes".)*
29. **Switching location is one action, and each location keeps its own filters.** *(Tock multi-venue complaint.)*
30. **Sessions that don't log the host out mid-service.** *(Tock complaint.)*

---

## 5. Visual moves that make operational UI feel crafted (20)

1. **Draw the room, not a card grid.** Place tables where they really are: walls, the bar and the pass as faint
   hairlines, and table shapes true to size (round, two-top, banquette). *(Tock "reflects each room's physical
   layout"; Toast "barriers and labels".)* Do this before any other change: it does the most to stop the floor
   looking like a template.
2. **Neutral by default; colour only for exceptions.** Seated, on-time tables show as plain shapes with neutral fills.
   Colour goes on what needs action: late, over turn, conflict, allergy. *(Stripe "colour reserved for status"; HIG
   "apply color sparingly".)* Aim for 0–2 coloured tables on a normal floor.
3. **One filled control per region.** In the rail, the next actionable row gets a filled "Seat". Other rows use a
   quiet text action or a swipe. *(HIG Liquid Glass colour rule.)*
4. **Encode state as shape and glyph, then colour.** For example: open = hollow outline; booked soon = solid
   hairline plus a time label; seated = filled neutral with a progress arc; over turn = arc goes amber and reads
   "+12". **No dashed borders for real states.** *(HIG "use text labels or glyph shapes".)* If it works, the legend can go.
5. **Tabular numerals everywhere time or counts appear** (`font-variant-numeric: tabular-nums`), so timers don't
   jitter and columns of times line up. *(Stripe tnum.)*
6. **Departure-board rows** in the rail: one line per party, with time | name | party size | table | state in fixed
   columns and no pill backgrounds. *(Flighty: "one line per flight".)* Secondary facts go in a second, quieter line
   only when present.
7. **A small progress arc on each seated table** for course or turn progress. *(Flighty's minimal circular chart.)*
   One shape replaces the current bottom progress bar and its "0:05 left" text.
8. **Always-there countdowns** for the few things that tick: "due in 12", "late 18", "course 7/12". *(Flighty.)*
9. **A small token system generated in OKLCH/LCH**: base, accent, contrast, with elevations derived from them.
   *(Linear, 98 variables → 3.)* That keeps light and dark (and the indigo) consistent, rather than
   hand-picking hues per chip.
10. **Desaturate status colours for a dim dining room.** HIG warns that colours "appear bright and saturated" in dark
    environments. Test the dark theme at low brightness. Ship increased-contrast variants. *(HIG.)*
11. **An inspector column, not overlays.** Details open in a trailing column (laptop) or replace the rail (iPad).
    Alerts belong in the rail, not in toasts over the top bar. *(HIG split view / inspector.)*
12. **Copy that fits the space and is never truncated.** "Clark · 90 late" fits where "Clark hasn't arriv…" doesn't.
    Write for the width.
13. **Dark service theme with a quiet top bar.** *(OpenTable chose a dark UI for service.)* Shrink the chrome: no
    pill-wrapped location chip next to a pill-wrapped clock next to pill buttons. *(Arc: chrome out of the work area.)*
14. **Combined tables drawn as one joined shape**, with a single label. *(Square "linked group".)*
15. **One categorical palette, used once.** If anything gets distinct hues, it's server sections (soft tints behind
    tables). Tags don't each get their own colour. Allergy is the only tag allowed a strong colour. *(HIG "same colour,
    one meaning".)*
16. **Guest facts as plain words with small glyphs**, not tinted pills: "Regular · 6th visit", "Shellfish allergy".
    Drop "Card hold" from the list entirely; show it in detail, or flag it only when it's *missing*.
17. **Spreadsheet-style footer counts**: "33 covers · 9 to come · 3 waiting". *(Height.)* This replaces the stat
    strip in the header.
18. **Show shortcuts in menus and buttons on laptop** (a muted `S` beside "Seat"), with a brief keypress highlight.
    *(Superhuman; Linear visual key feedback.)*
19. **Motion that confirms, not decorates.** When a party is seated, the row slides into the table (a shared-element
    move) in ~150–200 ms, and nothing else animates. *(Rauno: "invisible details … because they work"; inference for
    the specific move.)*
20. **Empty states as plain facts plus the next action.** "No one waiting. Next arrival 7:30, Martin, 2." No
    illustrations. *(Inference: I found no strong source on Linear or Things empty states; this follows Things 3's
    restraint and Flighty's "boringly obvious".)*
21. **Admin on the laptop is calm and settings-shaped**: Apple System Settings / Stripe settings rhythm, grouped rows,
    plain labels and one Save per group, with a floor editor that snaps to a grid and shows real dimensions.
    *(HIG sidebar ≤ 2 levels; Resy web floor editor.)*

---

## 6. Alerts: a recommended model (synthesis)

- **One surface:** a "Now" section at the top of the rail with 0–3 items, each one line and one action. The bell
  opens history and doesn't repeat live items. No toasts for anything that also appears in the rail. Toasts only
  confirm your own action ("Seated Nguyen at T3 · Undo"). *(OpenTable "flag what needs attention and when";
  HIG inspector; observed triple surface in screenshot 09.)*
- **Escalation clock, not instant alarm:** late by 0–10 minutes is just a number in the row; 10–20 minutes adds a
  quiet "late" state; past the policy grace period it becomes an action card: "Release T4 or hold 15?"
  *(Flighty; inference on thresholds. Make the thresholds admin settings.)*
- **The table and the row stay in sync:** selecting an alert rings its table on the floor.

---

## 7. Sources (all URLs cited above)

Restaurant products:
- https://www.g2.com/products/sevenrooms/reviews · https://www.capterra.com/p/165480/SevenRooms/reviews/ · https://aitoolshop.co/reviews/sevenrooms-review/
- https://sevenrooms.com/platform/table-management/ · https://sevenrooms.com/en/press/sevenrooms-pre-shift-feature-empowers-teams-to-streamline-pre-service-operations · https://sevenrooms.com/blog/restaurant-floor-plan/
- https://help.swiftpos.com.au/sevenrooms · https://squareup.com/help/us/en/article/8270-sevenrooms-and-square-for-restaurants
- https://www.capterra.com/p/197806/ResyOS/reviews/ · https://restauranttools.ai/tools/resyos · https://helpdesk.resy.com/how-to-use-mobile-waitlist-rkj_bD7Iu · https://resy.com/resyos/en_ca/features/service · https://apps.apple.com/us/app/resyos/id1440522249
- https://g2.com/products/tock/reviews?page=2 · https://apps.apple.com/us/app/tock-dashboard/id1272762298?see-all=reviews&platform=iphone · https://exploretock.com/join/restaurant-table-management-software/ · https://exploretock.com/join/resources/features-improving-restaurant-services-2022/ · https://www.techradar.com/pro/website-building/squarespace-tock-review-hospitality-reservation-tool
- https://medium.com/opentable-design/designing-for-hospitality-and-performance-9d9360ecc23c · https://www.opentable.design/article/designing-for-hospitality-and-performance · https://justuseapp.com/en/app/766049754/opentable-for-restaurants/reviews · https://www.g2.com/products/opentable-for-restaurants/reviews?qs=pros-and-cons · https://www.spoton.com/integrations/opentable/ · https://www.opentable.com/restaurant-solutions/our-solutions/
- https://www.g2.com/products/yelp-guest-manager/reviews · https://www.g2.com/survey_responses/yelp-waitlist-review-1266560
- https://support.toasttab.com/en/article/Using-Toast-Tables-Waitlist · https://support.toasttab.com/en/article/Toast-Tables-The-Guest-Experience · https://support.toasttab.com/en/article/Creating-Service-Areas-and-Table-Setup-1493049150430 · https://toasttables.canny.io/feature-requests · https://toasttables.canny.io/feature-requests/p/easier-way-to-move-reservation-pre-assigned-table
- https://squareup.com/help/us/en/article/8146 · https://community.squareup.com/t5/Orders-Menu-Items-Catalog/Visual-Indicator-for-Courses-on-Hold-in-Square-for-Restaurants/m-p/803301
- https://www.capterra.com/p/176203/Restaurant-Manager-by-Eat/reviews/ · https://g2.com/products/eat-app-eat-app/reviews · https://restaurant.eatapp.co/knowledge/timeline-view · https://restaurant.eatapp.co/table-management
- https://tablein.com/ · https://www.capterra.com/p/176260/Tablein-com/reviews/
- https://www.tablesready.com/features/waitlist-automation-features · https://apps.apple.com/us/app/waitly-waitlist-reservations/id1437729300

Craft references:
- https://developer.apple.com/news/?id=970ncww4 (fetched) · https://developer.apple.com/design/human-interface-guidelines/color (fetched)
- https://developer.apple.com/design/human-interface-guidelines/split-views · https://developer.apple.com/design/human-interface-guidelines/sidebars · https://developer.apple.com/documentation/uikit/uisplitviewcontroller
- https://linear.app/blog/how-we-redesigned-the-linear-ui · https://linear.app/now/behind-the-latest-design-refresh · https://linear.app/enablement/guide/navigating-linear · https://linear.app/changelog/2021-03-25-keyboard-shortcuts-help · https://performance.dev/what-makes-linear-feel-instant · https://unsung.aresluna.org/linears-visual-key-feedback
- https://blog.superhuman.com/superhuman-is-built-for-speed/ · https://blog.superhuman.com/how-to-build-a-remarkable-command-palette/
- https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/ · https://apps.apple.com/us/story/id1462498106
- https://www.notion.com/blog/introducing-notion-calendar · https://www.notion.com/blog/rebuilding-notion-calendar-for-ios
- https://www.925studios.co/blog/stripe-dashboard-design-breakdown · https://www.figma.com/blog/stripe-sessions-linear-figma/
- https://raycast.com/blog/a-fresh-look-and-feel · https://www.june.so/great-product/height · https://blog.logrocket.com/ux-design/ux-analysis-arc-opera-edge/ · https://rauno.me/craft/interaction-design
