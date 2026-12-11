# Host dashboard and Admin settings: design spec

> **Binding for feat-host, feat-waitlist, feat-admin** (and feat-ops for `AlertsCenter` / `DemoClockChip`).
> Owner: design agent `design-host`. Mode: **Operate** (the tool disappears into the task).
> Inputs: PRODUCT.md (binding), docs/PLAN.md §3–4, docs/FEATURES.md C/D/E/N/O, research 04 + 10, docs/build/BOSS_PLAN.md.
> Visual tokens: DESIGN.md + docs/design/tokens.css (sibling agent `design-system`). Where this file and DESIGN.md disagree
> on a **value**, DESIGN.md wins; where they disagree on **behaviour or layout of /host or /admin**, this file wins.
> Comps (use tokens.css directly): `docs/design/comps/host-floor-dark.html` (+ `host-floor-dark-1180x820.png`) and
> `docs/design/comps/admin-payments-light.html` (+ `admin-payments-light-1440x900.png`).
>
> **Inferences.** The owner could not be asked during this pass. Anything marked **[inferred]** is my reading of PRODUCT.md
> and the research; it is a sensible default, not an owner decision. List of the big ones in §12.

---

## 0. The scene we design for

- **Host:** standing, iPad in landscape on a stand at ~60–70 cm (arm's length), dim warm room, glancing between the door and
  the screen, often mid-conversation with a guest. Interruptions every few seconds. One hand free at best.
- **Fine dining specifics:** ~10 tables, ~30 seats, 2–4 h turns, most tables turn **once or twice a night**. So the floor is
  small (fits one screen, never scrolls), every arrival matters, and guest context (VIP, allergy, occasion, regular) matters
  more than speed-of-churn. The worst errors are: seating a walk-in on a table booked in 40 minutes, missing an allergy, and
  letting a late party's table sit empty without anyone noticing.
- **Owner/manager:** laptop in the office, before service or on a day off, configuring calmly. Accuracy and plain language
  beat density.

Design thesis: **"Floor at a glance, next action in one tap, context before the guest reaches the stand."**
The floor is the map; a single right-hand rail is the to-do list; everything else is a sheet that never hides the floor.

---

## 1. Host dashboard information architecture (`/host`)

### 1.1 Regions (all sizes)

```
┌──────────────────────────── Top bar (56) ──────────────────────────────────────────────┐
│ [Location ▾ Mock] Dinner · Fri, Dec 11      ● Live  [◷ 5:40 PM Demo time]  🔍  🔔2  [+ Reservation] [+ Walk-in] │
├──────────────────────────────────────────────────────────┬─────────────────────────────┤
│ [Floor | Timeline]               9 of 30 seats · 1 open  │  Rail                        │
│ ┌──────────────────────────────────────────────────────┐ │  [Upcoming 9|Waitlist 3|Seated 3]
│ │                                                      │ │  NEEDS YOU (0–3 cards)       │
│ │        Floor view  (or Timeline)                     │ │  NEXT UP / list of the tab   │
│ │                                                      │ │                              │
│ │                         [seat bar when seating]      │ │  (detail pushes in here on   │
│ └──────────────────────────────────────────────────────┘ │   iPad; docks as 3rd column   │
│ legend                                                   │   on laptop)                  │
└──────────────────────────────────────────────────────────┴─────────────────────────────┘
```

- **Top bar** (StaffShell content header for /host, 56 px = `--nav-h`): location switcher, service period + date (tap = date picker,
  defaults to today; viewing another day shows a persistent "Viewing Sat, Dec 12 · Back to today" chip), live indicator,
  demo clock chip, search, alerts bell, `+ Reservation` (tinted), `+ Walk-in` (filled, the only filled button in the bar).
- **Main pane:** `Floor` | `Timeline` segmented control. Floor is default. Remember the last choice per device (localStorage).
- **Rail:** tabs `Upcoming · Waitlist · Seated`, each with a count. Above the list, the **Needs you** stack (max 3 cards).
- **Detail:** reservation / walk-in / waitlist / guest detail. Never a centred modal on /host.

**Floor and list coexist; they are never alternatives.** The rail *is* the list view. The floor and rail are linked:
selecting a row highlights its table (accent ring) and selecting a table scrolls/highlights its row. No separate "List"
mode is needed on tablet or laptop. **[inferred]** (Phone-width `/host` is out of scope; below 900 px show rail only
with a `Floor` toggle as a full-screen view.)

### 1.2 Breakpoints

| Viewport | Main pane | Rail | Detail | Notes |
|---|---|---|---|---|
| iPad landscape **1180×820** (primary) | fluid (~764 px floor) | **380 px** (`--host-panel`) | **pushes into the rail** (rail becomes the detail, back arrow returns to list) | Floor always visible during seat flow. Comp is at this size. |
| iPad landscape **1024×768** (older iPads) | fluid (~640 px) | **340 px** | pushes into the rail | Floor tables scale to fit (see 2.4); legend collapses to a `Key` button; top-bar `+ Reservation` becomes icon-only (with label in `aria-label`); the demo clock drops its "Demo time" text tag but keeps the dashed outline. |
| Laptop **1440×900** | fluid (~680 px) | 380 px | **docks as a 3rd column, 360 px**, to the right of the rail, when something is selected; closes with Esc | Keyboard shortcuts on (§5.4). Hover states on. |
| iPad portrait / < 1000 px wide | full width | bottom sheet (40% height, draggable to 90%) | full-height sheet | Supported, not optimised. **[inferred]** |

The StaffShell sidebar (Host · Admin · Demo) must **collapse to an icon rail (≤ 64 px) or hide behind a menu on /host at
widths < 1280** so the floor gets the room. Request to core-ui if the shell does not already do this.

### 1.3 Location switcher

- Button: location name, `Mock` badge when `isMock`, chevron. 44 px tall. Opens a popover list (not a page): each row = name,
  today's covers booked, "Open now" or "Opens 5:00 PM". Tick on current.
- Switching is **instant and total**: floor, rail, alerts and clock all re-scope; a short toast "Now viewing Shijiri Demo"
  (2 s). The rail scroll resets. Any open seat flow is cancelled (nothing was written).
- With one location the switcher still renders (proves the model) but the popover shows the one location plus
  "Add a location in Admin" for owners.
- Never show data from two locations on one screen.

### 1.4 Floor view

- Tables are drawn at their `x, y, w, h` from config (grid 100×60 units) scaled into the pane, grouped by **Area**
  (area name as a small uppercase label top-left of the area; areas separated by a dashed hairline container, not by colour).
- The whole floor **must fit without scrolling** at 1024×768. 30 seats / ~10 tables makes this possible; the scaler keeps the
  aspect ratio and never shrinks a table below **120×96 px** (2-top) / **150 px** diameter (6-top round). If config would force
  smaller, fall back to a tidy auto-grid by area (alphabetical by table name) rather than shrinking text.
- Each table is a `button` (see §2 for anatomy). Tap = select (opens table detail in rail: who's there / who's next / actions).
- **Header summary** (toolbar right): `9 of 30 seats in use · 1 table open now`. "Open now" = can take a fresh party for at
  least the shortest turn (see `status-available` rule).
- Combined tables in use are drawn with a **6 px accent bar joining the two shapes** and one shared status label on the
  first table; the second shows "with T5".

**Reconciling with the design-system comp** (`docs/design/comps/host-floor.html`, same layout family):
- Adopt its **service-line strip** (DESIGN.md signature) between the toolbar and the floor at 1180×820 and 1440×900:
  one 6 px evening track with the now mark and covers-by-hour shading; tap it to switch to Timeline. Hide it at 1024×768
  (height budget goes to the floor).
- Adopt its header stats only as the single sentence here (`9 of 30 seats in use · 1 table open now`); four big numbers
  are a hero-metric pattern the host doesn't need mid-service.
- **Do not** copy its T8 state: an empty 6-top booked at 7:00 (80 min away, turn ≥ 3 h) is **Reserved soon**, not Open.
  Honest green (§2.3) is binding.

### 1.5 Timeline view

- Rows = tables (grouped by area, same order as floor), columns = time across the service period (5 PM → close),
  **15-min gridlines, hour labels**, a vertical **now line** (accent, 2 px, with time label) auto-scrolled to 1/3 from left.
- Blocks: reservations (outlined, reserved-soon style), visits (filled, seated style), over-turn extension (over-turn tail
  past expectedEnd), holds (grey diagonal hatch). Built on DESIGN.md's **Service line** component (host register). Block label: `6:30 Haddad · 4` + flag icons; min block width shows at least
  name initial + party.
- Row height 52 px at 1180 (10 rows = 520 px) – fits without vertical scroll for the seed. Horizontal scroll is allowed.
- Tap a block = select (same detail as rail). **Drag a block to another row = move table** (laptop and iPad long-press,
  v1 only; Phase 1: use the `Move` action in detail). Drag in time is **not** allowed (time changes go through Edit).
- Conflicts are drawn: when a seated visit's predicted end overlaps the next reservation block on that row, the overlap
  region is tinted `--status-over-turn-bg` and the next block gets a warning glyph.

### 1.6 The rail

**Tabs and default sort** (three segments; DESIGN.md's Upcoming / Waitlist pair plus Seated, which hosts need to finish
tables quickly. This file wins on host behaviour.)

| Tab | Shows | Sort | Row primary action |
|---|---|---|---|
| **Upcoming** | reservations today not yet seated/finished/cancelled (booked, confirmed, arrived) | arrived first, then by time; late ones stay at their time with a Late pill | `Seat` |
| **Waitlist** | waiting + notified entries | position (join order) | `Notify` (waiting) / `Seat` (notified) |
| **Seated** | current visits | soonest expected end first (over-turn on top) | `Finish` (clears the table) |

A collapsed **"Done tonight"** section at the bottom of Upcoming (finished, cancelled, no-show) keeps undo and history reachable.
Search (top-bar 🔍 or `/`) filters the active tab and also finds guests across tonight's list by name, phone last 4, or
code (`SHJ-4F7K`).

**Row anatomy** (min 60 px tall, 44 px action button):
`time (17/600) + "2 · T3" under it` | `Guest name (16/600)` + flag pills (VIP, allergy, deposit, occasion, Regular N visits,
late/arrived) | action button. Allergy text is the actual allergen ("Shellfish"), never just "Allergy".

**Needs you** (see §4 for rules): 0–3 cards, each a sentence + up to 2 actions. Empty = the section disappears entirely
(no "All clear" banner taking space). When more than 3, the third card becomes "2 more" which opens the alerts sheet.

### 1.7 Detail (reservation / guest)

Pushes into the rail on iPad; docks on laptop. Order of content is **the order a host needs it as the guest approaches**:

1. **Header:** guest name (22/700), party size with stepper inline (edit party size at the stand is common), time, table,
   status pill. Close/back 44 px.
2. **Heads-up strip** (only if present): allergy (danger tint, allergen words, from reservation `dietary` + guest `Allergy`
   tag), VIP (with reason note if any), occasion ("Anniversary"), returning guest ("6th visit · last Oct 2"),
   no-show history ("2 no-shows") in warning tint. This strip is the reason the sheet exists. Never collapse it.
3. **Primary actions** (one row, contextual by status):
   - booked/confirmed: `Seat` (filled) · `Arrived` · `More…`
   - arrived: `Seat` (filled) · `More…`
   - seated: `Finish` (filled, label "Clear table") · `Move` · `+15 min` · `More…`
   - `More…` = Edit time/party, Move table, Cancel, Mark no-show, Text guest (mock), Copy code.
4. **Notes:** reservation notes (this visit) and staff notes (editable inline, autosave on blur, "Saved" tick), then guest
   notes (permanent, labelled "Guest notes · all visits").
5. **Payment** (read only on host): "Card on file · $25/guest no-show fee · cancel free until Thu 7:30 PM" or "Deposit paid
   $120 · applied to bill". Mock label visible.
6. **History:** small event list (Booked online Dec 2 · Confirmed by SMS · Arrived 5:42 · Seated T3 5:46).
7. Link: `Open guest profile` → `GuestProfileSheet` (feat-waitlist) — visit history across locations, tags editor.

### 1.8 Seating flow (smart suggestion + override + combining)

Goal: **two taps for the common case** (`Seat` → `Seat at T3`), with the override one more tap away.

1. Host taps `Seat` on a row (or drags the row onto a table, §5.2).
2. The floor enters **seat mode**:
   - Top 3 candidates from `/api/tables/suggest` get an accent ring and a **rank badge 1/2/3** outside the table's corner.
     Combos (e.g. `T5 + T6`) show both tables ringed and the join bar.
   - Tables that are **not valid** (too small, occupied) dim to 40% opacity but stay tappable for override.
   - A **seat bar** floats at the bottom of the floor (never covering the ranked tables; it moves to the top if it would):
     `Seat Lindqvist · 2` / reason line from `candidate.reasons[0]` ("T3 exact fit, set for them. Or tap any table.") /
     `Cancel` / **`Seat at T3`** (filled).
   - If the reservation already has an assigned table that is free, that table is suggestion 1 by definition.
3. **Override:** tap any other table. The seat bar re-labels `Seat at T6` and shows that table's truth:
   - fits & free for the full turn → normal.
   - fits but **short** (next booking before turn ends) → warning line: "Tight: T6 is booked at 8:00. They'd have 2 h 05 m of
     2 h 30 m." Button stays enabled, label becomes `Seat anyway`.
   - too small → "T4 seats 2. Party of 4 needs a bigger table or a combination." Button disabled; show the matching combo
     suggestion as a link ("Use T5 + T6").
   - occupied → "T2 is seated (Ito, 1:25 left)." Disabled.
4. **Combining manually:** in seat mode, tap a second table while holding the first selection (laptop: Shift-click;
   iPad: a `+ Add table` chip appears in the seat bar after the first pick). Only **predefined combinations** are
   allowed in Phase 1; if the pair is not a defined combo: "T3 and T7 aren't set up to join. Owners can add combinations in
   Admin."
5. Confirm → optimistic update (table turns seated, row leaves Upcoming, toast "Lindqvist seated at T3 · Undo").
6. Seating a party **before** another reservation's table frees (e.g. assigned table still occupied): suggestions already
   exclude it; reason text says "Your table T2 is still seated (Ito, 25 min left)".

### 1.9 Walk-in quick add (target < 10 s, minimal typing)

Trigger: `+ Walk-in` (top bar) or `W`. Opens a compact sheet anchored to the button (iPad: rail push; laptop: popover
420 px). Flow:

1. **Party size** as big buttons `1 2 3 4 5 6 7 8+` (64×56 px each, 2 rows of 4). On laptop, number keys 1–8. **No
   name field yet.** Tapping a size immediately runs suggestions (no "Next" button).
2. Result, same sheet, within 300 ms:
   - **A table fits now:** `Seat now at T6` (filled, full width) + reason ("Free until 8:00 · 2 h 20 m, turn is 2 h") +
     2 alternative chips (`T7 · until 6:30, tight`). Optional `Name` field (single line, placeholder "Walk-in"),
     prefilled default "Walk-in · 2". Floor shows rank rings behind the sheet like seat mode.
   - **Nothing fits now:** headline "No table for 4 right now". Quote line "About **45–60 min**" from `useWaitQuote`, then
     the **waitlist form inline**: Name (required, autofocus), Phone (optional, numeric keypad, `inputmode=tel`), SMS consent
     checkbox (unchecked, required only if phone entered: "Text me when the table is ready"), quote stepper (`−5`/`+5` to
     adjust what you tell the guest), `Add to waitlist` (filled). Also `Seat anyway…` (plain) which opens seat mode with all
     tables tappable.
   - **Tight fit only:** show it, labelled honestly ("T7 is booked at 6:30 · they'd have 50 min"); primary becomes `Add to
     waitlist`, secondary `Seat at T7 anyway`.
3. Success: toast "Walk-in · 2 seated at T6 · Undo" / "Tanaka added · quoted 20–30 min · Undo".

Taps for the common case: `Walk-in` → `2` → `Seat now at T6` = **3 taps, 0 typing, ~4 s**.
Waitlist case: `Walk-in` → `4` → type name → `Add to waitlist` = 3 taps + name ≈ 8–10 s.

### 1.10 Waitlist panel (`WaitlistPanel`, feat-waitlist)

Row: **position number** (circled, 15/600) · name + party · `waited 18 min · quoted 20–30` (tabular) · status pill ·
action.

| Status | Pill (never colour alone) | Row primary | Secondary (in `…` / swipe) |
|---|---|---|---|
| waiting | hourglass glyph + `Waiting` (`waitlist-waiting`, slate) | `Notify` (tinted). When a fitting table is free *now*, the row shows "T6 fits" and `Notify` becomes filled | Seat now, Re-quote, Edit, Remove (reason: walked away / no answer / guest cancelled / duplicate) |
| notified | bell glyph + `Notified 4 min` (`waitlist-notified`, teal), with grace countdown "4 of 10 min" | `Seat` (filled) | Notify again, Back to waiting, Remove |
| waited past quote | adds `Over quote` warning text in the waited line ("waited 34 min · quoted 20–30") | unchanged | Re-quote (sends a polite update, mock) |
| seated / left | moves to collapsed "Done tonight" | — | `Re-add` (requeue) |

- **Smart prompt** (research 10 §5.2): when a table that fits the first compatible party frees up (or is open and long
  enough), raise one Needs-you card: "T6 fits Tanaka (2). Waiting 18 min, quoted 20–30." `Notify Tanaka` / `Not now`.
  Not now snoozes that pairing for 5 min.
- Quote display is always a **range** (`20–30 min`), never a single number; the host can change it before adding.
- Notify sends the mock SMS ("Your table at Shijiri is ready. Please come to the host stand within 10 minutes.") and shows
  an outbox tick "Sent 5:41 (mock)". **Undo within 5 s cancels the send** (§5.3).
- The guest status page `/w/[token]` is out of this spec; link "Guest view" in row detail for demo.

### 1.11 Alerts (and how they avoid alarm fatigue)

See §4 for the full ladder. Summary: three tiers — **ambient** (on the table / row only), **Needs you** (rail cards, max 3),
and **interruptive** (never used in Phase 1; reserved for a real double-book). No sounds, no continuous animation, no
red badges for informational things.

### 1.12 Demo clock and time-rule visibility

- `DemoClockChip` (feat-ops) in the top bar: clock icon, **time at 20/600 tabular**, the tag "Demo time", and a **dashed
  outline** (dashed = "not real", reused from the Mock vocabulary). When on real time: solid outline, tag "Live time".
- Tap → popover: `+5 min` `+15 min` `+1 hour` (44 px each), `Set time…`, `Use real time`, `Reset demo` (destructive, confirm).
  Each jump shows a toast listing what the rules did: "Jumped to 6:00 PM · 2 alerts · P2 hold released".
- **Every automatic outcome names its rule** in small secondary text, so the host learns the engine and trusts it:
  "Late after 10 min (Admin › Booking rules)", "Released 2 h before the hold (rule)", "Over turn after +10 min".
  Owners see the same text in Admin next to the setting.
- Countdowns (`1:25 left`, `Notified 4 min`) tick from `useNow()` (demo clock), once per **minute** for display
  (seconds would be noise), except the notify grace countdown which ticks per **second** under 60 s.

---

## 2. Table status design

### 2.1 Principle

Status is carried by **four redundant channels** (DESIGN.md "Three Signals Rule" plus shape): border **style/weight** (solid / dashed / heavy), **fill** (none / tint /
hatch), an **icon**, and a **text label**. Colour is the fifth channel and the first one you notice, but the
display reads correctly in greyscale and for deuteranopes. Test: screenshot → desaturate → every table still identifiable.

### 2.2 Table anatomy (rectangle; round tables centre the same stack)

```
┌──────────────────────────┐
│ T5                    4  │  name 22/700 · capacity 12/600 secondary (or flag icons top-right: late, VIP, allergy)
│                          │
│ 👤 4 · 2:10 left          │  status line 15/600, icon 15 px, coloured with the status *-text token
│ Haruki · next 8:00        │  sub line 13/400 secondary: guest surname · next booking time
│ ▬▬▬▬▬▬▬───────────        │  turn progress bar 4 px (seated / over-turn only)
└──────────────────────────┘
```

Min sizes at 1180: 2-top 150×120, 4-top 170×136, round 6-top 150 Ø. Table name never below 20 px; status line never below
15 px. Truncate the guest name, never the time.

### 2.3 Statuses

| Domain status → token role (DESIGN.md hue) | Border | Fill | Glyph (DESIGN.md set) | Status line text | Sub line |
|---|---|---|---|---|---|
| `open` → **status-available** (green) | 2 px **solid** `--status-available` | **none** (transparent: "an empty table", the calmest thing on the floor) | check / open circle | `Open` | `until 8:00 · 2 h 20 m` or `all night` |
| `reserved_soon` → **status-reserved-soon** (amber) | 2 px **dashed** `--status-reserved-soon` | none (`--bg-elevated`) | clock | `6:30 · 4` (next arrival time · party) | surname |
| `seated` → **status-seated** (blue) | 2 px solid `--status-seated` | `--status-seated-bg` | person (filled) | `4 · 2:10 left` | `Haruki · next 8:00` + turn bar |
| `over_time` → **status-over-turn** (coral red) | **3 px** solid `--status-over-turn` (one step heavier = the "ring") | `--status-over-turn-bg` | exclamation in triangle | `+14 min` | `over · Weber` + full bar |
| check dropped (later, Square) → **status-check-dropped** (purple) | 2 px solid | `--status-check-dropped-bg` | receipt | `Check · 0:20` | surname |
| `held` → **status-blocked** (grey) | 2 px solid `--status-blocked` | **diagonal hatch, no fill** | lock | `Held` | `frees 6:00` / reason |
| `inactive` → status-blocked | hidden on /host floor (ghosted "Off" only in Admin) | — | — | `Off` | — |

Definitions (**[inferred]**, aligned with `deriveTableStates`):
- **Open** only if the table can take a new party for at least the **shortest turn that fits it** before its next lock.
  An empty table with a booking in 50 minutes is **Reserved soon**, not Open. This is the single most important rule for
  a 2–4 h-turn room: green must mean "you can seat a walk-in here".
- **Reserved soon** = empty and the next reservation starts within that window (or the party has arrived and is waiting).
- **Over turn** shows from `expectedEndAt` (visual), but the Needs-you alert only fires at `overTurnAlertMin` (+10).
- A **late** reservation keeps reserved-soon styling plus an `alert-late` flag (clock-with-exclamation glyph, `-bg` chip)
  top-right and the sub line in `--alert-late-text`: "Okafor · 10 min late". Amber (reserved soon) and orange (late) are
  close hues, so **late is carried by the glyph chip and the words "min late"**, never by hue alone.
- **Selected** (by tap or linked row): 3 px `--accent` **outline at 2 px offset** (outside the border, so the status border
  stays readable). **Suggested**: same outline + rank badge (accent fill, `--text-on-accent` numeral).

### 2.4 Token roles (authority: DESIGN.md + docs/design/tokens.css)

Use the tokens exactly as tokens.css defines them; each role has base (border/icon, ≥3:1), `-bg` (tint for chips/fills),
`-text` (≥4.5:1 on its `-bg` and on `--bg-elevated`). Role → use on /host and /admin:

| Role | Used for here |
|---|---|
| `status-available` | Open tables; "Here 3 min" arrived pill (`-bg`/`-text`); success toasts |
| `status-reserved-soon` | Reserved-soon tables (dashed); also = `warning` (banners, "Reconnecting…") |
| `status-seated` | Seated tables, turn bars, Seated tab |
| `status-over-turn` | Over-turn tables; also = `danger` (destructive buttons, error banner) |
| `status-check-dropped` | Reserved for Square-driven "check" state (later) |
| `status-blocked` | Held tables, inactive in Admin |
| `waitlist-waiting` | Waiting pill (hourglass glyph) |
| `waitlist-notified` | Notified pill (bell) + grace countdown; the "T6 fits Tanaka" card icon |
| `alert-late` | Late flag on table/row, late Needs-you card icon, bell count chip |
| `alert-vip` | VIP star pill/flag (never red) |
| `alert-allergy` | Allergy pill/flag, **always** leaf-with-exclamation glyph + allergen word ("Shellfish") |
| `success` / `warning` / `danger` | aliases above (tokens.css maps them) |
| `accent` / `accent-tint` / `text-on-accent` | filled primary buttons (`--accent` bg + `--text-on-accent` text: dark text in dark mode, white in light, both AA), tinted secondary buttons (`--accent-tint` bg + `--accent` text), selection |

Neutrals: page `--bg` (host) / `--bg-grouped` (admin canvas), panels and cards `--bg-elevated`, raised (seat bar, chips)
`--bg-elevated-2` / `--fill` / `--fill-strong`, text `--text-primary` / `--text-secondary`, lines `--separator`.
No raw hex in components. **Never put white text on `--accent` in dark mode** (`#8592FF` + white fails AA): always
`--text-on-accent`.

Rules: VIP never uses red; allergy pink-magenta is distinct from danger coral and always carries its glyph + allergen.
Seated (blue tint) is the most common state on a busy night, so it gets a quiet tint; the eye should go to what needs
action (over turn, late), not to what is fine.

### 2.4b Contrast fixes made during the comp pass
- Filled buttons and rank badges originally used white on blue (3.6:1, fails AA); now `--accent` + `--text-on-accent`.
- Light-mode policy-version text used base `warning` on white (3.8:1, fails AA for 13 px); now `--warning-text`.
  Rule for builders: **any text uses a `-text` token, never the base role colour.**

### 2.5 Dark mode (host default) and light mode

- `/host` follows the system by default but offers a **host-stand theme toggle** (Dark / Light / System) in the top bar
  overflow, remembered per device. **[inferred]** dim room → dark is the practical default; the setting exists because
  a daytime lunch service may want light.
- Dark surfaces are near-black neutrals (`--bg`, `--bg-elevated`, `--bg-elevated-2` from tokens.css); never pure `#000` for large
  areas (halation in dim rooms). Fills are **low-alpha tints**, never saturated blocks; saturated colour is reserved for
  borders, icons and short text.
- Equal quality: every status has light-mode values tested for 3:1 (border/icon vs surface, WCAG 1.4.11) and 4.5:1 (text).
- Respect `prefers-reduced-motion` and `prefers-contrast: more` (all status borders +1 px, hatch density doubled).

---

## 3. Every screen's states

### 3.1 Host

| State | What the host sees | Copy |
|---|---|---|
| **Loading (first)** | Top bar renders immediately; floor shows **table outlines from cached config** (or skeleton blocks in area groups); rail shows 5 skeleton rows. No spinner in the middle. | — |
| **Empty night** (no bookings) | Floor all Open. Upcoming tab: | "No reservations yet tonight." / secondary: "Walk-ins and phone bookings will appear here." / buttons `+ Walk-in` `+ Reservation` |
| **Empty waitlist** | | "No one waiting." / "Add a walk-in when every table is taken." |
| **Seated tab empty** | | "No tables seated yet." |
| **Closed day / outside service** | Floor visible, all tables grey-outline; banner in rail | "Closed today. Next service: Sat, Dinner at 5:00 PM." |
| **Viewing another date** | Floor shows projected state at that day's first seating; action buttons limited to Edit/Cancel; chip in top bar | "Viewing Sat, Dec 12 · Back to today" |
| **Error (fetch failed once)** | Keep last data on screen; live indicator turns amber | "Reconnecting… last update 0:12" |
| **Offline > 30 s** | Persistent warning banner across top of main pane; mutation buttons disabled with reason on tap | "Can't reach the server. Showing tables as of 5:41 PM. Seat guests on paper and update when we're back." |
| **Mutation rejected (409)** | Revert optimistic change + inline message at the point of action (see §5.5) | |
| **Busy night: 40 reservations + 15 waitlist** | Upcoming shows **"Next 90 min"** first, then a divider "Later tonight · 24" (collapsed by default on tablet); waitlist scrolls inside the rail with a sticky header "15 waiting · longest 52 min"; Needs-you never exceeds 3 cards; floor unchanged (it is bounded by table count). Counts in tabs. | |

### 3.2 Admin

| State | Copy |
|---|---|
| Locations empty (impossible with seed, but) | "No locations yet." / `Add location` |
| Loading | skeleton form sections |
| Save error (validation) | Field-level: "Last seating must be before closing (11:00 PM)." Summary at save bar: "2 things need fixing." with jump links |
| Save conflict (table with future bookings deleted) | "T3 has 4 upcoming reservations (Dec 12 – Dec 19). Move them first, or mark T3 inactive so no new bookings land there." + list with links |
| Saved | Save bar turns to "Saved · just now" for 2 s, then hides |
| Unsaved and navigating away | inline in save bar: "You have unsaved changes." `Discard` `Save` (no browser confirm dialog unless the tab closes) |

---

## 4. Alerts: ladder and anti-fatigue rules

| Alert (domain kind) | Ambient (always) | Needs-you card (when) | Card text | Actions | Auto-resolves |
|---|---|---|---|---|---|
| Late (`late_arrival`) | hourglass flag on table + "10 min late" on row/table | at `lateAlertMin` (10) | "Okafor is 10 min late" / "Party of 2 · T4 · 5:30. No-show option at 5:50." | `Text guest` (mock "running late?") · `Arrived` | on arrive/seat/cancel |
| No-show prompt (`no_show_prompt`) | — | at `noShowGraceMin` (20), replaces the late card | "Okafor hasn't arrived (20 min)." / "Card on file: $50 no-show fee needs a manager." | `Mark no-show` · `Keep waiting 10 min` | on arrive |
| Over turn (`over_turn`) | heavy border + "+14 min" on table | at `overTurnAlertMin` (+10) **only if** a booking or waitlist party needs that table within `conflictLookaheadMin`; otherwise ambient only | "P1 is 14 min over. Haddad (4) is due at 6:30 on T7." | `+15 min` · `Move next booking` | on finish |
| Upcoming conflict (`upcoming_conflict`) | warning glyph on the next booking's row | yes | "T2 is still seated (Ito). Sato (VIP, 2) arrives at 7:30." | `Suggest another table` · `Dismiss` | when table clears or booking moved |
| VIP arriving | star pill always on row | 30 min before, **info** tier (accent icon, no count on bell) | "Aiko Sato (VIP) at 7:30. Note: prefers the window." | `Open` | on seat |
| Allergy arriving | allergy pill always on row + table flag | 30 min before, info tier; **also** shown as heads-up strip at seat time | "Brennan (6) at 7:00 · Shellfish allergy. Tell the kitchen." | `Kitchen told` (ack, records who/when) | on ack |
| Hold released (`hold_released`) | table changes from Held to Open | no card; toast only | "P2 released for online booking (hold rule, 2 h before)." | — | — |
| Waitlist no response | notified countdown on row | at `waitlistNotifyGraceMin` | "Tanaka hasn't come back (10 min)." | `Notify again` · `Remove` | on seat |

**Anti-fatigue rules (binding):**
1. **Max 3 Needs-you cards.** Sort: critical > warning > info, then by soonest consequence. Extras collapse to "N more".
2. **Bell count = active warning/critical only.** Info alerts never increment the count.
3. **Dedupe by `alert.key`.** A condition raises one alert for its lifetime; escalation *replaces* the card (late → no-show)
   rather than adding a second.
4. **No sound by default.** Optional single soft chime for critical in a later version (setting, off).
5. **Motion:** a new card slides in once (200 ms) and the bell does a single 1.5 s pulse; nothing loops. Reduced motion: no
   movement, just appear.
6. **Over-turn is only interruptive when it hurts someone.** A table running long with nothing waiting is ambient only.
   This is the biggest fatigue win in a 2–4 h room where many tables run long harmlessly.
7. **Snooze/dismiss is always one tap** and dismissed alerts don't return unless the condition gets worse (escalation).
8. Severity colours: info = `accent`, warning = `alert-late`, critical = `danger`. VIP/allergy cards use their own icon, not red.
9. Every card is **a sentence a host could say out loud**, with the table and party size in it.

---

## 5. Interaction details

### 5.1 Targets and type at arm's length
- All interactive targets **≥ 44×44 px**; primary row/seat buttons 44 px tall; walk-in size buttons 64×56; tables are
  huge targets already.
- Minimum text on /host: 13 px secondary, 15 px for anything that carries status, 17 px for times in the rail,
  20–22 px for table names and the clock. `font-variant-numeric: tabular-nums` on all times, counts, countdowns.
- Spacing between adjacent destructive and non-destructive buttons ≥ 12 px.

### 5.2 Tap-to-seat (primary) vs drag-to-seat (secondary)
- **Tap-to-seat is the primary path** on both devices: it shows the smart suggestions and the honest "tight" warnings.
- **Drag-to-seat** (row → table): laptop pointer drag; iPad **long-press 300 ms** then drag, with haptic-like scale 1.03 on
  lift. Valid drop targets highlight as you hover; dropping opens the **same seat bar** pre-filled with that table (drag
  never commits silently). Implement drag with pointer events + keyboard alternative (the tap path). Phase 1: drag is
  optional; tap must exist first.

### 5.3 Undo instead of confirm (where safe)
| Action | Pattern | Why |
|---|---|---|
| Seat, Move, Finish/Clear table, Arrived, +15 min, waitlist Seat/Remove/Re-quote | **Do it + toast with Undo (8 s)** | Fully reversible in our model (`undo` / `requeue`). |
| Notify waitlist / Text guest | **Send after 5 s + Undo** ("Texting Tanaka… Undo") | A sent SMS can't be recalled; a short delay makes undo real. **[inferred]** |
| Cancel reservation | **Inline confirm in the detail** (not a modal): shows payment outcome ("Free cancellation: the card hold is released." / "Inside 24 h: fee may apply, needs manager.") then `Cancel reservation` | Sends a guest message, touches payment. |
| Mark no-show | Inline confirm + **"Charge $50 no-show fee" unchecked** checkbox (manager role only; host sees "A manager can charge the fee later.") | Money. PRODUCT principle 3. |
| Reset demo | ConfirmDialog (the one modal) | Destroys everything. |

Toasts stack bottom-centre of the main pane (not over the rail), max 2 visible, `aria-live="polite"`. Undo is also
reachable with `Cmd/Ctrl+Z` on laptop while the toast is visible.

### 5.4 Keyboard shortcuts (laptop)
`W` walk-in · `N` new reservation · `/` search · `F` floor · `T` timeline · `1` `2` `3` rail tabs · `↑/↓` move in rail ·
`Enter` open selected · `S` seat selected · `A` mark arrived · in seat mode `1–3` pick suggestion, `Enter` confirm ·
in walk-in sheet `1–8` party size · `Esc` close/back · `Cmd/Ctrl+Z` undo last · `?` shortcut sheet.
Single-letter shortcuts are disabled while focus is in a text field. Show the key hint inside buttons on laptop only
(`kbd` chip, 11 px), never on touch.

### 5.5 Optimistic updates and conflict feedback
- Every host mutation applies **optimistically** (table/row change instantly, ≤ 100 ms), then `actions.*` resolves.
- On **409** (`TABLE_UNAVAILABLE`, `SLOT_TAKEN`, `INVALID_TRANSITION`, `CONFLICT`): revert with a 200 ms cross-fade and
  show the message **where the host is looking** (seat bar or detail), not as a generic toast:
  - "T6 was just seated on another device (Walk-in · 2). Pick another table." → seat mode re-opens with fresh suggestions.
  - "Lindqvist was already seated at T3 (5:46, other device)." → row moves to Seated; nothing to do.
  - "That change didn't save. Try again." (`Retry`) for network errors.
- Double-tap protection: buttons go to `loading` state on first tap and ignore further taps until settled.

### 5.6 Live updates (polling)
- `useStaffSnapshot` polls every 3 s. The **Live** indicator: `success` dot + "Live" when the last fetch < 6 s ago; `warning`
  "Reconnecting…" 6–30 s; `danger` banner > 30 s (see §3.1). Tooltip/long-press: "Updated 2 s ago".
- Changes from **another device** get a one-time 1.2 s soft highlight (accent tint fading out) on the changed table/row,
  so the host notices "someone else seated T6". No toast for remote changes (noise), except when it invalidates what *this*
  host is doing (open seat flow on that table → conflict message above).
- Never reorder the rail under the host's finger: if the host interacted in the last 2 s, defer re-sort until idle.

---

## 6. Admin `/admin` (owner/manager, laptop-first; works on iPad)

Keep it to **one location list and one location editor with sections**. No dashboards, no analytics.

### 6.1 Locations list
- Page title "Locations". Grouped list rows: name (+Mock badge), address, "Dinner daily · 10 tables · 30 seats", status
  (`Active` / `Inactive`), chevron. Button `Add location` (top right).
- Add location: a short **sheet** with Name, Address, Phone, Time zone (searchable select, defaults to the first location's
  zone), then `Create`. It is created with the default config (the seed's patterns: Dinner 5–11 PM, turn times 2/2.5/3/4 h,
  card hold rule) and opens the editor with a dismissible tip: "We've set up sensible defaults. Check the floor and hours
  before taking bookings."

### 6.2 Location editor layout (1440×900)
Left column (`--admin-sidebar`, 260 px; comp uses 240) = section nav; right = the section form (max 760 px wide for forms; the floor editor uses full width).
Sections, in this order:
1. **Details** — name, address, phone, time zone, Square location (placeholder `MOCK-SQ-LOC-1`, read-only with "Connect
   Square in Phase 3"), Active switch ("Inactive locations don't show to guests").
2. **Hours** — service periods as cards: name, weekday chips (Mon–Sun toggle buttons), opens/closes, first seating,
   **last seating** (with helper: "Last seating 9:00 PM + 4 h turn = the party may stay until 1:00 AM. Closing is 11:00 PM."
   shown as warning if `lastSeating + longest turn > close` — informational, fine dining often runs long), slot interval
   (15/30), pacing (max covers / parties per slot, "Leave blank for no limit"). `Add service period`.
3. **Floor & tables** — the layout editor (6.3).
4. **Turn times** — 6.4.
5. **Booking rules** — booking window (days), party size online (min–max; "Larger parties are asked to call"), same-day
   cutoff ("Stop online bookings 60 min before"), buffer between parties, and a **Timing rules** group: late after X min,
   no-show prompt after X min, over-turn alert after X min, hold release X min before, waitlist reply time X min. Each with
   one plain-English sentence below showing the effect: "A 7:00 PM party is marked late at 7:10."
6. **Payments** — 6.5.
7. **Staff** — placeholder: list of roles (Owner · Manager · Host) with what each can do in one line, and "Staff logins
   arrive in Phase 2." Role switcher for the demo lives in StaffShell.

**Save model:** one sticky **save bar** at the bottom of the section when dirty: "Unsaved changes" · `Discard` · `Save`
(filled). Explicit save (not autosave) because config changes affect live availability. **[inferred]** After save:
"Saved. New bookings use these settings; existing reservations keep their times." The editor never silently moves
existing reservations.

### 6.3 Table layout editor
- Canvas = the same floor renderer as /host (same table anatomy, status replaced by `seats 2–4`), grid 100×60, snap to 1
  unit, areas as labelled containers.
- Toolbar: `Add table` (menu: 2-top square, 4-top rect, round 6), `Add area`, `Combine`, zoom fit.
- Select a table → **inspector** panel right (320 px): Name, Area (select), Seats min–max (two steppers), Shape (segmented),
  Online bookable (switch: "Guests can book this table online"), Can combine (switch), Priority (segmented: Prefer / Normal /
  Keep for big parties — maps to `priority`, **[inferred]** friendlier than a number), Active, `Delete table`.
- Drag to move, corner handle to resize (laptop). On iPad: select then arrow nudge buttons; resizing via inspector W/H.
- **Combinations:** select 2–3 tables (Shift/Cmd-click or "Combine" mode taps) → `Combine` → a row in the
  **Combinations list** under the canvas: "T5 + T6 · seats 5–8 · Online bookable ✓". Seats default to the sum of maxes
  (min = largest single max + 1), editable. Hovering a combo row highlights its tables with the join bar.
- Validation: name unique; min ≤ max; combo tables must be in the same area (warn, not block); a table can be in many combos.
- Footer stats live: "10 tables · 30 seats · 6 combinations".
- Delete a table with future locks → the 409 message in §3.2.

### 6.4 Turn times
- A small table: `Party size` | `Turn time` rows **1–2 · 3–4 · 5–6 · 7+** (editable ranges via `Edit sizes`).
- Each turn is a stepper in **15-minute steps**, displayed as `2 h 30 m`, range 60–360. Defaults 2 h / 2.5 h / 3 h / 4 h.
- Live preview line under each row: "A party of 4 at 7:00 PM holds their table until 9:30 PM."
- A footnote: "Longer turns mean fewer tables per night, but no rushing. Most tasting-menu rooms seat each table once or
  twice." (Brand voice; helps the owner reason.)

### 6.5 Payments: card-hold and deposit rules with live policy preview
Two-column at 1440: **rules on the left, guest preview on the right (sticky)**.

- Rules are an ordered list ("First matching rule applies"), drag handle to reorder, each a card:
  Name · Type (segmented: `None` / `Card hold` / `Deposit`) · Party size from–to · Days (all / chips) · Amount per guest ($) ·
  Cancel window (hours) · Active switch. `Add rule`.
- **Live preview** (right): a "Which rule applies?" tester (Party size stepper + date picker) and below it the **exact
  guest-facing block**, rendered with the guest typography and the consent checkbox, generated by `policyText(rule,
  location)`:
  > To hold your table we securely save your card with Square. You will **not** be charged today. If you cancel less than
  > **24 hours** before your reservation, or don't arrive, we will charge **$25 per guest**.
  > ☐ I agree to the cancellation and no-show policy.
  Changing any field updates the preview immediately (debounce 150 ms). Show "Policy version hold-v1 → will become hold-v2
  when saved" because consent records store the version. **[inferred]** bump version on any wording-affecting change.
- Example total line: "Party of 4: $100 if they don't show." / "Party of 6: $120 deposit today, applied to the bill."
- Guard rails: amount 0 with type card hold → "A card hold needs a fee amount, or choose None." Fees are always "charged
  only after a manager approves" (static line, reinforces principle 3).

### 6.6 Admin states
Covered in §3.2. Busy config (5 locations, 14 tables, 10 combos) must still fit: combinations list scrolls; floor canvas
fits by zoom.

---

## 7. Microcopy (brand voice: polished, minimal, a hint of warmth)

Rules: sentence case; verbs on buttons; name the guest; no exclamation marks; no "Oops"; times as `7:30 PM` (12-hour,
location zone), durations `2 h 30 m`, waits as ranges `20–30 min`; party as `party of 4` in prose, `4` in data.

| Where | Copy |
|---|---|
| Seat button | `Seat` → in bar `Seat at T3` / `Seat anyway` |
| Finish | `Clear table` (hosts say "clear"; status label stays "Finished") **[inferred]** |
| Seated toast | "Lindqvist seated at T3." `Undo` |
| Walk-in seated | "Walk-in · 2 seated at T6." `Undo` |
| Waitlist added | "Tanaka is on the list · quoted 20–30 min." `Undo` |
| Notify | "Texting Tanaka that their table is ready…" `Undo` → "Tanaka notified · 5:41 PM (mock)" |
| No table for walk-in | "No table for 4 right now. About 45–60 min." |
| Tight warning | "Tight: T7 is booked at 6:30. They'd have 50 min of a 2 h turn." |
| Late card | "Okafor is 10 min late." |
| VIP heads-up | "Aiko Sato arrives at 7:30. VIP · prefers the window." |
| Allergy heads-up | "Brennan's party: shellfish allergy. Let the kitchen know." |
| Conflict | "T6 was just seated on another device. Pick another table." |
| Offline | "Can't reach the server. Showing tables as of 5:41 PM." |
| Empty upcoming | "No reservations yet tonight." |
| Admin saved | "Saved. New bookings use these settings." |
| Admin add location tip | "We've set up sensible defaults. Check the floor and hours before taking bookings." |
| Demo clock jump | "Jumped to 6:00 PM · 2 alerts · P2 hold released." |

---

## 8. Do / Don't for builders

**Do**
- Use only semantic token roles (`status-*`, `waitlist-*`, `alert-*`, `success/warning/danger`, `accent`, `accent-tint`, `text-on-accent`) from tokens.css;
  no raw hex in components.
- Pair every status colour with an icon **and** text; check the floor in greyscale.
- Keep the floor fully visible during seat and walk-in flows; flows live in the rail/seat bar.
- Make `Seat`, `Walk-in`, `Notify` one tap away from the default screen.
- Show allergen words, not "Allergy". Show "next 8:00" on seated tables.
- Apply mutations optimistically, revert on 409 with a specific message at the point of action.
- Use `useNow()` (demo clock) for every countdown; never `Date.now()`.
- Use tabular numerals for all times and counts.
- Give every table/row an `aria-label` sentence ("T5, seated party of 4, 2 hours 10 minutes left").
- Put the rule source next to automatic outcomes ("Late after 10 min").
- Test at 1180×820, 1024×768 and 1440×900, dark and light.

**Don't**
- Don't use centred modals on /host (except Reset demo). No `window.confirm`.
- Don't colour a table green if it can't take a party for a full turn.
- Don't animate continuously (no pulsing tables, no blinking badges). No sounds.
- Don't show more than 3 Needs-you cards or count info alerts on the bell.
- Don't put the waitlist on a separate page; it shares the screen with the floor.
- Don't let polling reorder rows under the host's finger.
- Don't silently auto-seat, auto-cancel or auto-no-show; the engine suggests, the host confirms.
- Don't type card numbers anywhere; payments show mock labels only.
- Don't use red for VIP or for "seated"; coral-red is over-turn/danger only, and allergy has its own pink + glyph.
- Don't put white text on `--accent` (fails AA in dark); use `--text-on-accent`.
- Don't truncate times or party sizes; truncate names.
- Don't add enterprise chrome to Admin (no analytics tiles, no multi-location bulk edit).

---

## 9. Feature brainstorm (prioritised)

Tagged **MVP-now** (fits Phase 1 with mock data, high value) or **Later** (v1+).

| # | Idea | Tag | Why hosts/owners would love it |
|---|---|---|---|
| 1 | **Honest green**: Open = can hold a full turn | MVP-now | Removes the #1 walk-in mistake in long-turn rooms. |
| 2 | **3-tap walk-in** with size buttons and instant suggestion | MVP-now | Speed at the door; zero typing for the common case. |
| 3 | **Heads-up strip** (allergen words, VIP note, occasion, visit count, no-show history) on the detail and at seat time | MVP-now | Context before the guest reaches the stand; fewer allergy misses. |
| 4 | **"Next 8:00" on every seated table** | MVP-now | Host sees conflicts coming without opening anything. |
| 5 | **Over-turn alert only when someone is waiting for that table** | MVP-now | Cuts alarm fatigue in a room where long turns are normal. |
| 6 | **Undo toasts** instead of confirms; delayed-send SMS with undo | MVP-now | Fast and forgiving under pressure. |
| 7 | **Smart waitlist prompt** "T6 fits Tanaka · Notify" | MVP-now | Hosts forget to text; this makes notify the obvious next tap. |
| 8 | **Rule-source captions** ("Late after 10 min") | MVP-now | Builds trust in automation; owners see cause and effect. |
| 9 | **Remote-change highlight** (soft flash when another device changes a table) | MVP-now | Multi-device awareness without toasts. |
| 10 | **Live policy preview** in Admin with party-size tester | MVP-now | Owner sees exactly what guests agree to; fewer disputes. |
| 11 | **Turn-time sentences** ("holds the table until 9:30 PM") | MVP-now | Owners reason in clock times, not minutes. |
| 12 | **Kitchen-told ack** on allergy alerts (who/when, audit) | MVP-now | Closes the loop on the highest-risk note. |
| 13 | **Printable shift sheet** (tonight's list + notes + allergens) | MVP-now (simple print CSS) | Paper fallback when the network drops (FEATURES D9). |
| 14 | Host-stand theme toggle (dark/light/system) + high-contrast mode | MVP-now | Lighting varies by service. |
| 15 | **"Running late" one-tap reply** extending grace once | Later | Fewer false no-shows; guest-friendly. |
| 16 | **Pre-shift briefing card** (covers by hour, VIPs, allergies, big parties, occasions) at 4:30 PM | Later | The 5-minute line-up becomes one screen. |
| 17 | **Table-ready from Square "paid"** → table shows Check/Clearing automatically | Later | Turn prediction without taps (needs Square). |
| 18 | **Learned turn times** shown as suggestions in Admin | Later | Owner tunes turns from real data. |
| 19 | **Re-optimiser** "Make room for a 6 at 8:00" (proposes moves, host approves) | Later | Squeezes one more seating from a full book. |
| 20 | **Shift PIN switcher** (who did what) | Later | Audit with shared iPad. |
| 21 | **Door display / QR** for live wait | Later | Fewer "is my table ready?" interruptions. |
| 22 | **Occasion prompts** (anniversary → card/dessert note for the kitchen) | Later | Warmth that fine dining sells on. |
| 23 | **Floor time-scrub** (drag a slider to see the floor at 8:00) | Later | Plan the next hour visually. |
| 24 | Haptic/visual "lift" drag-to-seat on iPad | Later | Faster for expert hosts once tap is solid. |

---

## 10. Component ownership map (who builds what)

| Piece | Owner | Notes |
|---|---|---|
| `/host` page shell, top bar layout, floor, timeline, rail tabs Upcoming/Seated, reservation detail, seat mode + seat bar, Needs-you rendering | **feat-host** | Uses `AlertsCenter` data for Needs-you, or renders cards from `snapshot.alerts` per §4 (agree with feat-ops). |
| `WaitlistPanel`, `WalkInButton` (+ walk-in sheet), `GuestProfileSheet`, `GuestTags`, `/w/[token]` | **feat-waitlist** | Walk-in sheet must call the shared seat mode for "Seat anyway" (expose a callback prop or event; coordinate with feat-host). |
| `AlertsCenter`, `DemoClockChip`, ops ticker | **feat-ops** | Must honour §4 anti-fatigue rules and §1.12 clock styling. |
| `/admin/**` | **feat-admin** | Floor editor should reuse the host floor renderer if feat-host exports it from `@/features/host` (request via Boss). |
| Tokens and status roles | **design-system / core-ui** | Already in tokens.css; no new tokens needed. Request: StaffShell sidebar collapses on /host < 1280 px. |

## 11. Accessibility checklist (host/admin)
- Floor: each table is a `button` with a full-sentence `aria-label`; area groups are `role="group"` with `aria-label`.
- Seat mode announces via `aria-live="polite"`: "Seat mode. Suggested T3, exact fit."
- Rail tabs = `tablist`; counts included in accessible name ("Waitlist, 3").
- Countdown text updates must not be live regions (too chatty); alerts are announced once.
- Focus returns to the originating row after closing detail. Visible 2 px focus ring on everything.
- Contrast: text 4.5:1, borders/icons 3:1 against `--bg-elevated` in both themes; filled buttons use `--text-on-accent` (dark text on the light indigo in dark mode).

## 12. Inferences to confirm with the owner later
1. Dark theme as the host-stand default (dim dining room).
2. "Open" means the table can hold a full turn; otherwise "Reserved soon".
3. Over-turn alerts only interrupt when someone needs the table.
4. SMS sends are delayed 5 s to allow undo.
5. "Clear table" as the label for finishing a visit.
6. Explicit Save (not autosave) in Admin; policy version bumps on wording changes.
7. Priority shown as Prefer / Normal / Keep for big parties.
8. Busy-night rail groups "Next 90 min" vs "Later tonight".
