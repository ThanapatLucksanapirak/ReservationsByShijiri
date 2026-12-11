# Direction A: Menu Card

Static, high-fidelity comps. Open any `.html` in a browser; `host-floor.html?theme=dark` shows the night (service) set. Every PNG was shot with Playwright at deviceScaleFactor 2 and reduced motion on.

| File | Size | Screenshot |
|---|---|---|
| `guest-when.html` | phone 390×844 | `guest-when.png` (first screen), `guest-when-full.png` (whole page, bar unpinned) |
| `guest-reserve.html` | phone 390×844 | `guest-reserve.png`, `guest-reserve-full.png` |
| `guest-confirmed.html` | phone 390×844 | `guest-confirmed.png`, `guest-confirmed-full.png` |
| `host-floor.html` | iPad 1180×820 | `host-floor.png` (paper), `host-floor-night.png` (`?theme=dark`) |
| `admin.html` | laptop 1440×900 | `admin.png` |

Shared CSS: `menu-card.css`. Fonts come from fonts.googleapis.com. They loaded through the sandbox proxy (Playwright reported Newsreader 400 and Hanken Grotesk 400/500/600 as loaded), so no local fallback was needed. Hanken Grotesk's figures are already equal width: "1111" and "0000" both measure 38.09px at 17/500, with or without `tnum`. The `tabular-nums` rule stays on every time anyway.

## The idea

The booking should read like the printed card a tasting room gives you at the end of the night. That means warm uncoated paper, black ink, one serif at one weight and wide margins. The evening is set in type, not built from widgets. The one drawn element is the **service line**: a 1px rule from 5 pm to midnight with the seatings ticked on it. The guest's seating is an oxblood dot, and the length of the evening is a 3px span. The host stand uses the same paper by day and a warm charcoal at service. Its tables are drawn in ink at their real shapes, in the same plan the owner edits in Admin.

## What changed from the current app

- **Colour.** Indigo is gone. The palette is warm neutral, with oxblood as the only accent, used on the guest side for the pin, the selected seating and links. On host and admin the primary button is ink (paper) or bone (night), so oxblood is never confused with "over turn". The floor uses colour only for exceptions. On the Friday 7:07 pm floor, 4 of 10 tables carry a colour (late, ready, over, allergy) and everything else is ink.
- **Type.** The bold system font is replaced by Newsreader 400 for the wordmark, dates and titles, and Hanken Grotesk 400/500/600 for the UI. Nothing is set at 700.
- **Surfaces.** Grey tiles inside grey tiles are gone: there is one ground, separated by hairlines and space. The uniform soft radius and the pills are replaced by 2px corners everywhere, with true circles only for round tables. There are no shadows. The confirmation is a sheet on paper with a 1px border.
- **Service line.** It now exists on the seatings step, on the confirmation card and, as "Tonight", at the foot of the host floor (arrivals as ticks sized by party, plus a "Now 7:07" mark).
- **Icons.** The current app puts an icon on every row. Here, guest rows have none. Host icons appear only on states (late, here, over, held, allergy, open) and on icon-only buttons, redrawn at a 1.25 stroke with square ends. Every state is a glyph plus a word.
- **Seated progress.** Seated tables show a small pie dial for elapsed turn plus "1:38 left". The first draft used an open arc, which read as a loading spinner, so it was changed to a pie.
- **Sense of place.** The location name is set as an unboxed masthead in Newsreader, with the street and one sentence on how the evening runs. A photograph, when one arrives, goes above it at 3:2. There is no texture or grain. (The first draft framed this in an empty 4:3 card; see Critique.)
- **Copy.** It is written as announcements in the first person plural, with no exclamation marks: "Your table is set for Friday, Aiko.", "January opens on Tuesday, December 15 at 10:00.", "Clark · 2 · 22 min late" with `Release T4` / `Hold 15`.
- **Demo markers.** There is now one demo ribbon. The inline "(mock)" labels and dashed chips are gone, and the test card is mentioned once, on the card step.
- **Frosted bars.** Bars are opaque with a 1px rule.

### Functional fixes shown in the comps (from `research/functional-audit.md`)

- **Booking date.** The booking is for Friday the 18th, not tonight, so the "free cancellation ended yesterday" case can't appear. Same-day and fully committed nights are struck in the calendar.
- **Taken seatings.** These offer "Join the waitlist" in the row instead of disappearing.
- **Fees by timing.** Fees are shown in a two-row table (until Thu 8:45 pm: no charge; after that: $25 a guest, $50 for 2) under a single policy sentence that offers the transfer.
- **Open tables.** "Open" now means open: T6 reads "Open all night" and names the waitlist party it fits (H1).
- **Held tables.** P2 is hatched and reads "Held 8:00 · Owner's guest", the only pattern on the floor (H2).
- **Waiting party.** An arrived-but-waiting party gets an alert ("Nguyen · 2 · here 6 min · T3 is set and ready") and the rail's only filled button, `Seat at T3` (H9).
- **Allergy acknowledgement.** "Kitchen told" is added for the T7 shellfish allergy (H15).
- **Row actions.** Upcoming rows carry no button except the party due within 30 minutes, which gets `Seat` (H8). "Card hold · mock" is removed from rows (H10).
- **One plan.** Admin and host draw the same plan from the same coordinates, and the sentence "The host stand draws this plan as you see it" is now true (H5).

## Tokens

### Type

| Role | Face | Size / line | Weight |
|---|---|---|---|
| Wordmark (guest bar) | Newsreader | 22/28 | 400 |
| Wordmark (host, admin) | Newsreader | 20/24, 22/28 | 400 |
| Masthead location name | Newsreader | 40/44 | 400 |
| Guest titles | Newsreader | 30/36, −0.5% | 400 |
| Confirmation date | Newsreader | 44/48, −1.2% | 400 |
| Host service name | Newsreader | 22/28 | 400 |
| Admin page title | Newsreader | 28/34 | 400 |
| Guest body | Hanken Grotesk | 16/25 | 400 |
| Guest section label | Hanken Grotesk | 15/20 | 500 |
| Chosen seating time | Hanken Grotesk | 20/24 tnum | 500 |
| Host table label | Hanken Grotesk | 17/20 | 600 |
| Host rail time | Hanken Grotesk | 17/22 tnum | 500 |
| Host state line | Hanken Grotesk | 14/18 | 500 |
| Host/admin body | Hanken Grotesk | 15/21 | 400 |
| Meta, hints | Hanken Grotesk | 13/18 | 400 |
| Demo ribbon, service line labels | Hanken Grotesk | 12/16 | 400 |

### Colour

Contrast is measured against the ground named in brackets.

| Token | Light | Dark (host service) | Use |
|---|---|---|---|
| `--paper` | `#F7F3EC` | `#1A1815` | ground |
| `--sheet` | `#FFFDF8` | `#24211D` | plate, card, admin canvas |
| `--raised` | `#FFFDF8` | `#2E2A25` | reserved for popovers |
| `--ink` | `#1F1B16` (15.5:1 paper) | `#EEE8DE` (14.5:1) | text, primary fill |
| `--ink-2` | `#5C554B` (6.7:1) | `#B5AC9F` (7.9:1) | secondary text |
| `--ink-3` | `#756C60` (4.7:1) | `#948B7E` (5.3:1) | meta, at 13px and up |
| `--rule` | `#DDD5C8` | `#3A352E` | hairlines |
| `--rule-strong` | `#8C8273` (3.4:1) | `#6E665A` (3.1:1) | control borders, table outlines |
| `--accent` | `#7B2D26` (8.5:1) | (guest only, no dark guest set) | pin, selected seating, links |
| `--accent-tint` | `#F1E4DF` | | selected seating fill |
| `--late` | `#8A5300` (5.7:1) | `#E0A84A` (8.3:1) | late |
| `--over` | `#A8261B` (6.4:1) | `#F08A7A` (7.3:1) | over turn, destructive |
| `--allergy` | `#8C2F5E` (7.1:1) | `#D99BC4` (8.0:1) | allergy |
| `--info` | `#2F5C7A` (6.5:1) | `#8FB8D6` (8.4:1) | here / notified |
| `--ok` | `#3D6B3A` (5.7:1) | `#9CC29A` (8.9:1), added | resolved |
| `--seat-fill` | ink at 8% | bone at 15% | seated table, selected nav row |
| `--hatch` | ink-3 at 55% | ink-3 at 55% | held table only |
| primary button | `#1F1B16` / label `#F7F3EC` | `#EEE8DE` / label `#1A1815` | one filled control per region |

On the seated fill, `--ink-3` drops below 4.5:1 (3.5:1 dark), so seated tiles set capacity in `--ink-2` (5.7:1 light, 5.3:1 dark). On the selected-seating tint, oxblood is 7.5:1.

### Shape, space, motion

- **Radius:** `--r: 2px` on everything. 50% only on round tables and radio dots. No pills.
- **Borders:** 1px `--rule` between rows; 1px `--rule-strong` on inputs and tables; 2px state colour on late, ready and over tables; 2px ink on the admin selection.
- **Shadows:** none.
- **Spacing:** 4, 8, 12, 16, 24, 32, 48, 64. Guest gutter 24; host floor 28; admin 48.
- **Heights:** controls 44px (guest block buttons 48px, host and admin small buttons 36px, admin inputs 40px); guest seating rows 56px; host rail rows 64px+.
- **Motion:** step crossfade 240ms; pin slide 300ms; confirmation settle 320ms (8px rise); host state fades 160ms; easing `cubic-bezier(.2,0,0,1)`. With `prefers-reduced-motion` everything is instant.

## Honest weaknesses

- **It is the expected fine-dining answer.** Serif on cream is one step from a wedding invitation. What keeps it from becoming one is restraint: one weight, no ornaments, left-aligned, no small caps, no flourishes. Any of those added later will tip it.
- **Newsreader is refined, not distinctive.** At 44px it is handsome, but it isn't *Shijiri*. If the owner's brand face arrives, it should replace Newsreader in the display slot. The sizes would hold.
- **No photograph yet.** The masthead is type only. When a photograph arrives at 3:2 above it, the calendar drops below the first phone screen again; the photo should then be cropped short (about 200px) rather than set at full 4:3.
- **Host density.** At 13–14px, Hanken state lines on a 1180 iPad have not been tested on a real device in a dim room. The night set's state colours may also look loud at low screen brightness. Both need a real service test.
- **Dark control borders.** `--rule-strong` dark is 3.1:1 on paper but 2.8:1 on `--sheet`. Any dark-mode input placed on a sheet needs `--ink-3` borders instead.
- **Small seated tiles.** On the 2-tops, the seated fill is the main open/seated cue after the dial. In the night set it was raised from 10% to 15% after critique and now separates T1 from T6, but is still subtle. The dial and the "left" wording carry it, but it should be checked on the device.
- **Not drawn.** The Timeline tab, the waitlist tab content, the walk-in seat flow, the guest error state ("That seating was just taken. The 5:30 seating still has room.") and the waitlist-ready SMS ("Harper, your table at Shijiri Demo is ready. Please come to the host stand within 10 minutes: [link]") are specified in voice only.
- **Invented demo content.** Guest names not in the current seed or the brief (Ortiz, Chen, Ito), the 3-hour length, the 5:30–9:00 seatings and the December 15 release date are demo content made up for these comps, not owner facts.

## Critique

A design-director pass on 2026-12-11, read against `docs/screenshots/` (current app) and `research/ai-tells-audit.md`. Scores are out of 10.

| | Before | After | Why |
|---|---|---|---|
| (a) Doesn't look AI or generic | 7 | 7.5 | Every tell in the audit is gone: no indigo, no pill rainbow, no icon tiles, no tracked eyebrows, no stock copy. What's left is a newer default: warm cream with a book serif is now the house look of several AI products and of "quiet luxury" templates. The empty framed plate read as a placeholder card and is removed. |
| (b) Premium fine-dining feel | 7.5 | 8 | The type, the paper and the service line are right for a tasting room. The masthead now opens on the place and how the evening runs, not a box. |
| (c) Host usability, busy dim room | 7 | 7.5 | Colour only on exceptions; the Now rail gives one filled action. Fixed: state lines 14 → 15px and party names 13 → 14px; night seated fill 10% → 15% so seated and open separate; three unlabelled header icons become "Find a guest" and "Night" (the bell is gone; the Now rail ends with "2 handled earlier"). Still: 2-top tiles leave the top half empty, and the "Tonight" bars are small. |
| (d) Guest booking clarity on a phone | 7 | 8 | The calendar was below the first screen behind an empty 4:3 box; it is now on it. The selected date was an ink box while the selected seating was oxblood; both now use oxblood. Month arrows added (both off, with labels), so January's release has somewhere to live. |
| (e) Accessibility | 8 | 8.5 | Contrast holds (night seated `--ink-2` is 5.3:1 after the fill change). Every host header control now has a word, not only `aria-label`. The Night button reports `aria-pressed`. Closed Mondays still differ from open days by grey alone, explained only in the note. |
| (f) Internal consistency | 7.5 | 8.5 | One selection colour on the guest side; host header controls all text buttons; admin and host draw the same plan. |
| (g) Buildability in Next/Tailwind tokens | 8.5 | 8.5 | Plain CSS variables, one radius, no shadows, two Google fonts via `next/font`. Maps onto `globals.css` `@theme` directly. |

### Top problems found

1. **`guest-when.html`, plate.** A framed, empty 4:3 sheet with a name at the bottom: the single most placeholder-looking element, and it pushed the calendar off the first screen. *Fixed:* unboxed masthead (`.plate` in `menu-card.css`).
2. **`guest-when.html`, calendar vs seatings.** Two selection languages on one screen (ink outline for the date, oxblood fill for the seating). *Fixed.*
3. **`host-floor.html`, header.** Search, bell and moon were icon-only, against this direction's own "glyph plus a word" rule, and the bell duplicated the Now rail. *Fixed:* "Find a guest", "Night", "New reservation"; bell removed.
4. **`host-floor.html?theme=dark`, seated tiles.** 10% fill made T1/T2/T5/T7 nearly the same as open T6 at arm's length. *Fixed:* 15%.
5. **`host-floor.html`, tile text.** Names at 13px in `--ink-2` are too small for a glance from a step away. *Partly fixed:* 14px; state 15px.
6. **`guest-when.html`, January.** "January opens…" had no control to reach January. *Fixed:* month arrows.

### Remaining weaknesses

- **The cream-and-serif look is itself becoming generic.** It no longer looks like 2024 Tailwind; it can look like 2026 "AI product with taste". The real cure is the owner's brand (face, photograph, one material colour). Until then, keep the restraint rules in "Honest weaknesses" strictly.
- **Host tiles waste their top half.** On 120×124 two-tops, the ID sits top and the state sits bottom with 50px of nothing between. A larger state line or the guest's name at 17px would use it.
- **"Tonight" strip.** Bars are 1–3px wide and the past ones are `--rule-strong`; at night they read as noise. Either make it taller with party-size labels or drop it in favour of the Timeline tab.
- **Not drawn yet:** the waitlist tab, the walk-in flow, the taken-seating error and the closed-Monday state with a word.
