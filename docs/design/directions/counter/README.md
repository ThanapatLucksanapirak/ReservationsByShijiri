# Direction C: Counter

Static comps for the "Counter" direction. Open the HTML files directly. Screenshots come from `node shoot.js` (Playwright, deviceScaleFactor 2).

| File | Size | Shows |
|---|---|---|
| `guest-when.html` → `guest-when.png`, `guest-when-full.png` | 390×844 | Step 1: guests, week, service line, seatings, waitlist offer, then the room plan below the times |
| `guest-reserve.html` → `guest-reserve.png`, `guest-reserve-full.png`, `guest-reserve-error.png` (`?state=error`) | 390×844 | Step 2: details, cancellation terms, Square card field, "time was taken" recovery |
| `guest-confirmed.html` → `guest-confirmed.png`, `guest-confirmed-full.png` | 390×844 | Step 3: the ticket stub (date, a large time, facts), plus manage links |
| `host-floor.html` → `host-floor.png` (night, default), `host-floor-day.png` (`?theme=light`), `host-timeline.png` (`?view=timeline`), `host-empty.png` (`?state=empty&theme=light`) | 1180×820 | Friday 11 Dec, 7:00 pm |
| `admin.html` → `admin.png` | 1440×900 | Floor & tables editor, with the guest-plan preview |

Shared files: `counter.css` (tokens and components), `room.js` (one room object that the guest plan, host floor and Admin editor all draw from), `fonts/` (self-hosted, see below).

## The idea

The model is the chef's counter: seats, tickets and a clock. Nothing on screen is there for decoration. The one image is the room itself: guests see the real plan drawn from Admin's coordinates, and the host sees the same plan with state on it. The host rail is a departure board, with one line per party, countdowns only where they matter, and totals in the footer. The confirmation is a ticket stub, which is the only decorative device in the system.

Content is coherent across screens. Aiko Mori books Friday 11 December at 8:45 for 2 (dining room) on Monday 7 December. She appears on the host board at 8:45 on T4, which is resetting at 7:00. Free cancellation ends Thursday 10 December at 8:45 pm. The host board reads 40 covers: 12 seated, 24 to come, 4 finished, plus 3 waitlist parties (8 people).

## What changed from the current app

- **Indigo is gone.** The palette is stone and ash neutrals with one moss accent. Moss is only ever an action or a selection, never a state. "Open" is a hollow outline, so a green "open" can no longer lie (audit H1).
- **The floor is the real room.** The host floor is drawn from Admin `x, y, w, h`, and so are the guest plan and the Admin editor. The false line "Hosts see this exact layout" is now true (audit H5).
- **State is shape plus word, never a fill colour.** Open is a ring, due soon a quarter ring, seated a disc with an arc, partially seated a half disc, resetting a dotted ring, late a ring with a clock hand, and over a ring broken at 12. Only late and over carry colour (ochre and red). Ash fill means "people are at this table". The rainbow floor is gone.
- **Resetting is a state** (T4 shows "Resetting, 0:06", audit H6). Partial arrival is a state (Patel "4 of 6 here", on T6 + T7 drawn as one joined shape with a dotted seam).
- **One home for alerts.** "Now" holds at most 3 one-line items, each with its own action: Seat at T3, Text Harper, Kitchen told (audits H9, H15). The rows have no buttons. "Arrived" is no longer repeated eight times (H8).
- **The departure board.** Each row reads time · guest · party · table · status. Status shows only when it is due (Late 15, Here 15, in 15, in 30, No table). There is no "Card hold · mock" chip on every row (H10).
- **The seat sheet** is the iPad's single shadow (light mode only). It is one inline flow, "Seat Nguyen 2 at T3", with a plain reason, and replaces the centred modals (S1).
- **The service line.** On the guest page it is an hour-ruled track. Available seatings are ticks and full periods are hatched and labelled "Full". The moss block is the length of the evening (8:45 to about 11:15) and slides to the chosen time in 200ms. The host timeline uses the same track for every table, with a 1px now-line, a bracket on joined tables T6 + T7, and over-turn drawn as a red extension past the planned end.
- **The guest flow states its facts.** It shows the seat count, "We choose your table on the night", the time zone, and a waitlist offer when 6:15 to 8:30 is full. Cancellation terms appear as a two-row table. The card field is Square's, and "Nothing is charged today" sits next to it. A taken time keeps what the guest typed and offers the nearest free time.
- **Demo noise.** There is one demo line, on the card step only. "(mock)" chips, dashed badges and the demo clock are gone.
- **Icons are cut back.** The only icon-only buttons are back, previous and next (day, week), search, undo, redo and guest +/−. Navigation is text.

## Tokens

**Type: Albert Sans only (SIL OFL)**, self-hosted at 400/500/600 from Google Fonts' static files.

- **Tabular figures:** Albert Sans has no `tnum` feature. The served GSUB has only `ccmp`, `frac`, `liga` and `locl`, and its digits are proportional (the "1" advance is 314 units, the "4" is 654). `font-variant-numeric: tabular-nums` therefore does nothing on its own. `fonts/counter-figures-*.woff2` is a digits-only build of the same Albert Sans weights with every digit on a 620-unit advance, centred on its ink. It is renamed "Counter Figures" (OFL allows modified versions under another name) and stacked first in `--num` with `unicode-range: U+0030-0039`. Check: at 20px/500, "1111" and "0000" both measure 49.6px. It is applied to every time, count, countdown, price and table column. It is deliberately **not** applied to dates in running prose, phone numbers or the day grid, where a centred tabular "1" opens a visible gap ("1 1"). Keep `tabular-nums` in the CSS too, for any future face that has the feature.
- **Guest:** confirmation date 40/44 500 at −3%; titles 28/32 500 at −2%; section heads 20/24 500; body 16/24 400; labels 15/20 500; times 18/22 500 tnum; meta 13/18.
- **Host:** service name 20/24 500; rail rows 16/20 (time 500 tnum · name 500 · party and table 400); tile countdown 20/22 500 tnum; tile text 13–15; footer counts 13/16 tnum.
- **Admin:** title 26/30 500 at −2%; body 14/20; inspector title 20/24.
- **Wordmark slot:** "Shijiri" in Albert 600 with +2% tracking, as live text, until the owner supplies a mark.

**Colour, light (guest, admin, host by day)**

| Token | Hex | Use | Contrast (measured) |
|---|---|---|---|
| `--stone` | `#EFEEE9` | ground | — |
| `--surface` | `#FAFAF7` | bars, rail, ticket, fields | — |
| `--area` | `#E5E3DC` | the chosen area on the guest plan | — |
| `--ash` | `#D9CBB5` | table shapes only | text on ash 10.3:1 |
| `--text` | `#1E201C` | | 14.1:1 on stone |
| `--text-2` | `#565A52` | | 6.1:1 |
| `--text-3` | `#676B62` | | 4.69:1 on stone, 5.21 on surface |
| `--rule` | `#D6D5CE` | 1px rules | — |
| `--control` | `#82867D` | input and button borders, plan walls | 3.20:1 |
| `--moss` | `#3F5A35` | primary fill, selection, Admin handles | label `#FAFAF7` 7.37:1; on tint 6.16:1 |
| `--moss-tint` | `#E2E8DA` | selected day and seating | — |
| `--late` · `--over` · `--allergy` · `--info` | `#8A5600` · `#B42318` · `#93306A` · `#2E5E85` | state words and glyphs | late 5.30, allergy 6.99 |

**Colour, host night (default for service)**

| Token | Hex | Contrast (measured) |
|---|---|---|
| `--stone` / `--surface` / `--raised` | `#161715` / `#1F211E` / `#292B27` | — |
| `--ash` | `#4A4337` | text on ash 8.30:1 |
| `--text` / `--text-2` / `--text-3` | `#ECEDE7` / `#A9ADA3` / `#8A8E85` | text-2 7.87; text-3 4.86 on surface |
| `--rule` / `--control` | `#33352F` / `#676B62` | control 3.30 |
| `--moss` | `#9DB88A` with a `#161715` label | 8.27:1 |
| `--late` · `--over` · `--allergy` · `--info` | `#E3B04B` · `#F28B7E` · `#E39BC2` · `#8DBBE0` | 9.06 · — · 7.52 · 7.97 |

Over red on ash measured 4.1:1 in both themes, which fails AA for 13px text. On filled tables the over glyph keeps its colour and the word "Over 12" sits in `--text` at 500.

**Shape and space**

- 4px radius on everything rectangular. Circles are used only for round tables and glyphs. There are no pills anywhere.
- Rules are 1px. Table outlines are 1.5px, and dashed for resetting.
- There is one shadow, on the host seat sheet in light mode: `0 8px 24px rgb(30 32 28 / .10)`. Dark mode has none.
- The ticket perforation is a 2px dotted `--control` rule. It is the only ornament.
- Spacing scale: 4 · 8 · 12 · 16 · 24 · 32 · 48. Phone gutters are 16. Host panels are 20–24. Admin is 28–32.
- Controls: 44px high (guest), 40–44 (host), 36–40 (admin). Phone primary buttons are 48.
- Motion: 150–200ms on `cubic-bezier(.2,0,0,1)`. The moss block slides to the chosen time. Steps enter with a 12px cross-slide. Press is opacity .7, never scale. Countdowns change without animation. Reduced motion sets everything to 0ms.

## References (as given in the brief)

Sushi Noz's tamo-ash counter for 6 and its 6:00/9:00 seatings (from search, unverified). Odette's seating windows (from search, unverified). Flighty and Apple's Behind the Design: one line per item, small circular progress and countdowns (fetched by the earlier operate research). Linear's theme from three base values (from search, unverified). Stripe's tabular numbers and colour only for status (from search, unverified). Height's footer totals (from search, unverified). Tock's ticketing origin for the stub (from search, unverified). This pass did no new web research. It worked from the plan and from `docs/design/research/`.

## Honest weaknesses

1. **It is still sans-only.** Most of the character comes from the room drawing, the glyphs and the departure board. A screen without a plan, such as guest-reserve, is the closest to "generic". It holds up because of discipline (rules, two-row terms, no cards), not voice.
2. **The guest plan pushes the times below the fold** on a 390×844 phone. The first screen shows the plan, guests and week. The seatings start at about 1.3 screens (see `guest-when-full.png`). A smaller plan left an awkward empty column, so it stays full width. An alternative worth testing is the plan collapsing to a 96px strip once a date is chosen.
3. **The demo room has no counter.** The data is T1–T8 plus P1–P2, so the confirmation reads "Dining room, 2 guests" where the brief's sample said "Counter". Admin's area label is what drives that line.
4. **The guest page is only as good as Admin's geometry.** The tables in `room.js` are drawn larger than true scale so the host tiles fit their text (a 2-top is 12×10 units). The guest plan inherits that.
5. **The tabular-figure font is a build step.** It is a modified Albert Sans subset. If the family is updated, the figures must be rebuilt with `fonts/build-figures.py` (fontTools: subset to digits, set a 620-unit advance, centre on the ink, rename).
6. **Moss can read as "available"** to some guests. Green is kept out of every state, but the selected seating is moss-tinted.
7. **Dark ash is low-chroma.** At night the difference between seated (ash fill) and empty (outline) relies on fill against no fill. That reads clearly on the iPad shot, but test it on a dimmed device.
8. **The error state shows two moss buttons** briefly. On the reserve step the bar's "Reserve for 2" drops to an outline while "Take 9:00" is offered.

## Critique

Review pass by a design critic. I looked at every PNG here, compared them with `docs/screenshots/` (01–16) and checked them against `docs/design/research/ai-tells-audit.md`. This pass did no new web research.

### Scores (1–10)

| | Before | After | Why |
|---|---|---|---|
| (a) Does not look AI/generic | 6 | 7 | Indigo, pills, chips, sparkles and toasts are all gone, which is a real step up from the current app (09 vs `host-floor.png`). The host board and the service line have a point of view. Albert Sans on stone with one moss button is still a common 2025 "quiet" look, and the guest steps have no voice of their own. |
| (b) Premium fine-dining feel | 5 | 6 | Restraint reads as expensive on the host side. On the guest side, the beige table blocks at the top of step 1 looked like a skeleton loader, not a room. The ticket's 40px date broke as "Friday 11 / December, 8:45." with a full stop. Both are fixed. There is still no experience, menu or place: brand slots are honest but empty. |
| (c) Host usability, dim room | 7 | 8 | One home for alerts, words beside glyphs, countdowns only where they matter. The "Now" items wrapped with orphans ("T3 / is ready.") and are now two set lines: name and party, then the reason. The resetting tile said "0:06 · Mori 8:45" and now says "6 min · Mori 8:45". Tile text is still 13px and the 16px glyphs (seated, due, part seated) are hard to tell apart at arm's length. |
| (d) Guest booking clarity, phone | 6 | 8 | Before, times started about 1.3 screens down, under a plan that only says "we choose your table". Now guests, date, service line and both seatings fit on the first 390×844 screen, and the plan sits below as "The room". The meta line now states the length ("Dinner, about 2½ hours"). |
| (e) Accessibility | 8 | 8 | Contrast is measured and documented, every state glyph has a word, and the guest touch targets are 44–52px. The "Here" dot in the rail isn't in the legend. 13px tile text at night is the weak point. |
| (f) Internal consistency | 7 | 8 | One room object drives guest, host and Admin, and the data is coherent. The footer totals didn't add up (12 + 24 ≠ 40); "4 done" is now shown. The confirmation drew the room plan purely as decoration, which broke the direction's own rule ("nothing on screen is there for decoration"). It's removed. |
| (g) Buildability (Next/Tailwind tokens) | 7 | 7 | Tokens map cleanly to CSS variables and Tailwind 4 `@theme`. The custom "Counter Figures" font is a build step, and its centred "1" opened visible gaps ("9: 15", "1 1" on the hour ruler). Those labels now use proportional figures. Tabular figures stay where columns must align: the rail times, countdowns and tables. |

### Problems found (located)

1. **guest-when: the plan sat above the decision.** About 460px of unlabelled beige blocks came first, and the times were below the fold. *Fixed:* reordered to guests → week → service line → seatings, with the plan below at a 300px max width under "The room".
2. **Counter Figures gaps.** `.time` buttons ("9: 15", "7: 15"), the service-line hour labels ("1 1") and the timeline hours ("1 1"). *Fixed* for buttons and ruler labels. Remaining: rail times such as "7:15" still show the wide "1"; accept that or drop the centred-ink rule for "1".
3. **guest-confirmed: decorative plan, a wrapped headline with a full stop, "Reserved" twice** (header and ticket). *Fixed:* the date is one 24px line with the time set large (64px) under it, the facts sit in one muted line, the header label is gone, and the perforation has two half-notches so it reads as a stub rather than a card with a dotted line.
4. **host Now panel: run-on sentences that wrap badly.** *Fixed* as two lines per item with fixed-width actions.
5. **host footer arithmetic.** *Fixed* ("40 covers · 4 done · 12 seated · 24 to come · 3 waiting").
6. **host T4 "0:06" read as a clock time.** *Fixed* ("6 min").
7. **Seatings are still a 15-minute slot grid** (5:30/5:45/6:00, 8:45/9:00/9:15), now labelled "Early seating" and "Late seating". Audit §2.1 (tasting menus sell seatings or experiences) is only half answered. *Not fixed:* this needs the owner's model per location.

### Remaining weaknesses

- **Voice.** The guest flow is careful and correct but anonymous. Without the owner's mark, photographs or experience name, nothing says "this restaurant". Fill the brand slots first. The type is the next lever to consider: a display face for the date and time on the ticket, if the owner's brand allows one.
- **Glanceability at night.** Raise tile text to 14–15px and glyphs to 18–20px, or let fill and outline carry more of the meaning. Test on a dimmed iPad at stand distance.
- **Seat-sheet duplication.** "Seat at T3" appears in Now, in the seat sheet and in the T3 selection, three times at once.
- **Floor dead space.** About 250px of empty floor sits under T8 at 1180×820. The plan is limited by width, so the space could hold the seat sheet permanently rather than overlaying it.
- **Admin's guest-plan preview** is cut off at 1440×900.
- **Albert Sans + stone + moss** is tasteful but sits close to the current "quiet minimal" default. It isn't AI-looking, but it isn't yet distinctive.
