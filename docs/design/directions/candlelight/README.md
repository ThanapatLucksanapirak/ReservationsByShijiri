# Direction B: Candlelight

These are static, high-fidelity comps. Open any `.html` file in a browser. The shared styles are in `candlelight.css`, and `node shoot.js` re-shoots every PNG (Playwright, deviceScaleFactor 2, reduced motion on, so each PNG shows the end state of any animation).

| File | Size | Screenshots |
|---|---|---|
| `guest-when.html` | phone 390×844 | `guest-when.png`, `guest-when-full.png`, `guest-when-photo.png` (`?photo=1`, with the photo slot open) |
| `guest-reserve.html` | phone 390×844 | `guest-reserve.png`, `guest-reserve-full.png`, `guest-reserve-error.png` (`?state=error`) |
| `guest-confirmed.html` | phone 390×844 | `guest-confirmed.png`, `guest-confirmed-full.png` |
| `host-floor.html` | iPad 1180×820 | `host-floor.png` (evening, the default), `host-floor-day.png` (`?theme=light`, the lunch theme or the override) |
| `admin.html` | laptop 1440×900 | `admin.png` |

**Fonts.** Bodoni Moda and Jost load from fonts.googleapis.com through the sandbox proxy. Playwright reported Bodoni Moda 400 and Jost 400/500 as loaded, so there is no local fallback. **Jost's figures are proportional by default.** At 20/500, "1111" measures 37.9px and "0000" measures 50.0px. With `tabular-nums` both measure 48.0px. So every time, count and price carries the `.num` class (`tnum` and `lnum`). This rule has to be enforced in the build. It cannot be left optional.

## The idea

The app is set for the room at 8 pm. The ground is umber-black, the text is bone, and there is one accent, brass. The date is set large in a Didone, like an engraved card. The screens hold fewer things, set larger. Three elements carry the direction from guest to host:

1. **The date hero.** Bodoni Moda at 52/54 ("Friday / 18 December", and "8:45" on the confirmation card). When the owner has no photograph, the hero *is* the image.
2. **The service line.** This is a bone hairline from 5 pm to 11 pm. On the guest side, each open seating is a small hollow circle, the chosen seating is a brass dot, and a brass span shows how long the table is yours. The gap in the circles shows the shape of the evening ("6:30 to 8:00 is fully booked"). On the host side, the same line sits under the floor, with arrivals as bone dots (party size above) and the now-line in brass.
3. **Brass only where something is chosen or alive.** That means the primary button, the selected date/time/tab (a 1px brass outline, never a fill slab), the pin, and the progress arcs on seated tables. The tables themselves carry no other brass.

The voice is a maître d'. It is brief, it uses the guest's name once, and the money lines are unhedged: "Your card holds the table. From Thursday at 8:45 pm, a missed or cancelled evening is $25 per guest."

## What changed vs the current app

| Current (docs/screenshots) | Candlelight |
|---|---|
| Indigo #3B4BC8 everywhere: chips, links, buttons | One brass accent, and in the day theme the primary button is ink. Links are bone with a hairline underline. |
| System font, bold sans headings ("Choose a date and time") | Bodoni Moda 400 only at 24px and above; Jost 400/500 for everything else |
| Grey filled tiles for dates, times and the stepper | Unfilled: times are numerals in 1px hairline cells, dates are plain numerals, and the selection is a brass outline |
| Pills on every row ("Card hold · mock" ×8) | Words with filled 16px glyphs, shown only when they mean something. The card hold is not repeated on rows. |
| "Step 1 of 3" + eyebrow + headline + lede | The date is the headline. There is no step counter on a two-screen flow. |
| Rainbow floor (green/yellow-dashed/blue/red) on blue-black | Bone outlines on umber. Seated tables are a raised plane with a brass arc. Late is copper with a clock, over-turn is red with a red arc, held is hatched with a lock, and notified is pale blue with a bubble. |
| Floor auto-grid that differs from the admin layout (audit H5) | Host and admin draw the **same room at the same coordinates**, including area outlines and the entrance |
| Toasts over the top bar, truncated "Clark hasn't arriv…" (A1, A2) | A Needs-you stack of two cards, titles written for the width, wrapping and never truncated. Each card states the decision ("Grace ended 7:05. Harper, 2, has waited 40 min; T4 fits.") and offers the two actions. |
| `Arrived` button on every row (H8) | `Seat` only for parties that are due or late, and `Seat 2` for the rest of a partly seated party. Later rows show the time only. |
| T6 "Open" with 50 minutes free (H1) | T6 reads "8:00 booked · Reyes · 5 · with T5". A table too short for any turn is never shown as open. |
| No course signal (H7) | T2 reads "Kim · dessert", which drives the VIP heads-up "Martin (VIP) arrives in 20 min · T2 is still on dessert." |
| Over-turn and conflict produce separate alerts (A1) | One card per problem: T2's over-turn appears inside Martin's VIP card, not as a second alert |
| No partial seating | T8 shows a half-filled glyph with "4 of 6 here", and the rail offers `Seat 2` |
| Booking error was a stock toast | Inline, in the voice, with a way forward: "We couldn't hold that seating; someone booked it a moment ago. 5:30 is still open." Buttons: `Take 5:30` / See other times |
| Admin: icon nav, "Draw the room the way your hosts see it." | Text nav and a Bodoni title. The canvas is the host's room. There is an unsaved state ("You moved T8. Not saved yet.") and a full combinations list. |

The content follows the seed in `web/src/lib/server/seed.ts`: Shijiri Demo, T1–T8 + P1–P2, the turns (2h for 1–2 guests, 2.5h for 3–4, 3h for 5–6), the $25-per-guest card hold with a 24h window, P2 held for the owner's guests from 8:00, and the Nguyen, Clark, Brown, Lopez (shellfish), Patel (birthday, 6), Martin (VIP, anniversary), Reyes (5, T5+T6), Walker, Rossi, Kim, Quinn and Harper parties. The host scene is moved to **7:10 pm** with some times adjusted so that the Friday is plausible. Clark (6:45) is 25 min late, Brown (7:00) is 10 min late, T2 is 10 min over, and T8 is partly seated. "Aiko Tanaka" comes from the plan's voice sample. The address is the seed's mock address.

## Tokens

### Type
| Role | Guest phone | Host iPad | Admin |
|---|---|---|---|
| Date hero | Bodoni Moda 400, 52/54, −1.5% | — | — |
| Title | Bodoni Moda 30/34 (36 on the confirmation) | Service name Bodoni Moda 24/28 | Bodoni Moda 30/34 |
| Wordmark slot | Bodoni Moda 24/28, +4% (text only, no logo) | Jost 15/20 500 | Jost 15/20 500 |
| Body | Jost 17/26 400 | Jost 16/22 | Jost 15/22 |
| Labels / buttons | Jost 15–17 500 | Jost 15–16 500 | Jost 14–15 500 |
| Times | Jost 20/24 tnum | Rail 18/22 500 tnum · tile 22/24 500 tnum | — |
| Table label | — | Jost 18/20 500 | Jost 15/20 500 |
| Meta | Jost 14–15 | Jost 14/18 | Jost 14/20 |

Floor: nothing is under 14px, and Bodoni is never under 24px.

### Colour
| Token | Evening (dark) | Day (light) |
|---|---|---|
| `--bg` | `#14110D` | `#F3EEE5` |
| `--surface` | `#1D1914` | `#FBF8F2` |
| `--raised` | `#27221B` | `#EAE3D6` *(new, derived)* |
| `--text` | `#EFE7D8` (15.3:1) | `#1B1712` (15.4:1) |
| `--text-2` | `#B9AE9B` (8.6:1) | `#5E5547` (6.3:1) |
| `--text-3` | `#968A77` (5.6:1) | `#716656` (4.9:1) |
| `--rule` | `#352E25` | `#DDD4C5` *(derived)* |
| `--rule-strong` (control borders) | `#6F6452` | `#8A7F6D` |
| `--brass` / selection | `#C9A66B` | `#7A5A22` (as text and outline) |
| primary button | `#C9A66B` fill, `#14110D` label (8.2:1) | `#1B1712` fill, `#F3EEE5` label |
| `--late` | `#E8935A` | `#8E4A12` |
| `--over` | `#F2766B` | `#A3241A` |
| `--allergy` | `#E59AB0` | `#8C2F5E` |
| `--info` (notified) | `#9CC0D0` | `#2F5F73` *(derived)* |
| seated arc | `#C9A66B` on `#6F6452` | `#9A7631` on `#D3C9B8` |

The theme follows the service: dinner is dark, and lunch and admin are light. There is an override in the host **Menu**, not a sun toggle.

### Radius, spacing, surfaces, motion
- Radius: **0** on the photo slot, the confirmation card, room areas and alerts on the guest side. **6px** on buttons, inputs, time cells and table tiles. Round tables are circles. The only exception is the 4px checkbox.
- Spacing: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64. The phone gutter is 24. The host gutter is 24.
- Surfaces are flat, with **no shadows** anywhere. Depth is one surface step (bg → surface → raised).
- Buttons are 52px on the guest side, 44px in the host top bar, and 36–40px for host row and alert actions.
- Motion: 320ms fades between guest steps. The hero numerals fade in over 400ms on first paint. **The one authored moment** is on confirmation: the brass span draws left to right over 600ms (`@keyframes draw`, delayed 320ms). On the host, state changes take 160–180ms. The seat move (a row slides into its table) is specified, not shown statically. Nothing loops or pulses. Reduced motion makes everything instant.
- Glyphs: the host uses filled 16px glyphs for late (clock), over (triangle), allergy (drop), VIP (diamond), notified (bubble), partly seated (half disc), booked (bookmark), held (lock) and occasion (four-point star). Each one sits beside a word or a number with its unit. On the guest side the only icons are calendar and directions.

## Honest weaknesses

1. **It is the furthest from "Apple-like".** It is theatrical and dark-first, and the owner asked for Apple's simple language. It earns its place only if the owner wants the booking to feel like the room.
2. **Daylight legibility.** The guest pages pass AA by the numbers, but a dark booking page read at noon on a phone in the sun is harder going. The service-based theme switch needs a visible override, and some guests book dinner at lunchtime.
3. **The photo slot fights the task** (partly fixed in the critique pass: now 3:2, and the date steps down to one line when a photograph is present). `guest-when-photo.png` shows that a full 3:4 photograph at 390 wide pushes the date, guests and times below the fold. If the owner supplies a photograph, the slot should become 4:3 or sit on the confirmation instead. As specified, it costs the core screen.
4. **Brass on black can read as a cocktail bar** or a "premium" template. It only holds if everything else stays restrained: no gold gradients, no glow, no second accent.
5. **Bodoni's hairlines.** At 24px on the host top bar ("Friday dinner") it holds on a 2x screen. On a 1x display or a cheap Android screen, the thin strokes of the 52px hero numerals may break up. Test on real devices.
6. **Brass and copper are cousins.** The seated arc (brass) and late (copper) are told apart by glyph and word, not colour. In the day theme the arc (`#9A7631`) and late (`#8E4A12`) are closer still.
7. **The host has to be tested on a real iPad at low brightness.** `--text-3` on `--raised` (about 4.9:1) is the weakest text pair on the floor, and the hatch on P2 is faint by design.
8. **Partly resolved in the critique pass:** the Arriving tab now lists Clark (marked "In Needs you"), so the count of 6 matches. Before, it counted 6 but listed 5, because Clark sits in Needs you. The build should either show the count as "5 + 1 above" or keep Clark's row. The Timeline view and walk-in flow are not drawn.

## Critique

A design-director pass on 2026-12-11. I looked at every PNG here, the current app in `docs/screenshots/`, and `docs/design/research/ai-tells-audit.md`. I fixed the most important problems directly in the HTML and CSS and re-shot every PNG with `node shoot.js` (Playwright, deviceScaleFactor 2, reduced motion). The pre-fix comps are not kept in the repo.

### Scores (1–10)

| | Before | After |
|---|---|---|
| (a) Does not look AI or generic | 6 | 6.5 |
| (b) Premium fine-dining feel | 8 | 8 |
| (c) Host usability in a busy, dim room | 6 | 7.5 |
| (d) Guest booking clarity on a phone | 6 | 8 |
| (e) Accessibility (contrast, icon plus word, targets) | 6 | 7.5 |
| (f) Internal consistency | 7 | 8 |
| (g) Buildability in the Next/Tailwind token system | 8 | 8 |

### Top problems found, and what was done

1. **The host's Needs-you card said "Grace ended 7:05."** (`host-floor.html`, the Clark alert). At a glance, "Grace" reads as a guest's name, in the very card that's about guests' names. **Fixed:** "T4 was held 20 min, until 7:05. Harper, 2, has waited 40 min and fits T4."
2. **Tile times used `0:10 late` / `+0:10 over` / `0:40 left`.** `h:mm` for a duration reads like a clock time ("ten past midnight?"), and the hosts must parse it in a second. **Fixed:** minutes under an hour (`10 min late`, `40 min left`), and hours above (`2 h left`, `2 h 55 left`). The number stays large and the unit is small.
3. **Host touch targets under 44px.** The Floor/Timeline segment and the list tabs were 36px, row `Seat` buttons 36px, and alert actions 40px, on an iPad used one-handed while carrying menus. **Fixed:** all 44px, with row buttons at least 64px wide.
4. **The guest reserve screen had no input fields.** It showed a returning guest's details with "Edit" links, so the first-time path (most fine-dining guests) wasn't designed. **Fixed:** Name, Mobile (with why: confirmation and the day-before text), Occasion (optional), and Allergies or dietary needs (optional, "The kitchen reads this before you arrive."), as 52px bordered fields that match the Square card field. The address moved up under the time.
5. **The booking error offered 5:30 for a lost 8:45.** That's three hours earlier, the least helpful alternative. **Fixed:** "8:45 went to another table a moment ago. 9:00 is still open, and so is 8:30." with `Take 9:00`.
6. **The selection was a 1px brass outline only.** The selected time and date differed from the others by hue and a hairline, which is weak on a dim phone and for colour-blind guests. **Fixed:** a 2px outline (an inset shadow, so no layout shift), plus brass and 500 weight on the selected numeral. Still no fill slab.
7. **The week links "This week / Following week"** were ambiguous, since the shown week *is* the following week. **Fixed:** "← 7–13 Dec" and "21–27 Dec →" with full aria-labels.
8. **The confirmation said 8:45 three times** (headline, line, card). **Fixed:** the headline is the PRODUCT.md voice line, "Your table is set for Friday, Aiko.", and the card keeps the big 8:45. The Address row is stacked so it no longer jams against its label.
9. **Arriving counted 6 and listed 5** (README weakness 8). **Fixed:** Clark's row is in the list, in copper, marked "In Needs you".
10. **The night line on the host floor skipped "8"**, the evening's busiest hour. **Fixed:** the 8 tick is back. 7 stays hidden under the 7:10 now-label on purpose.
11. **Header counts mixed units** ("16 seated · 15 to come · 3 parties waiting"). **Fixed:** "16 guests seated · 15 due · 3 parties waiting". The top bar's "Reservation" now reads "New reservation".
12. **The photo slot at 3:4 swallowed the first screen.** **Fixed in part:** now 3:2, and the hero becomes one 36px line when a photograph is present. The time cells still start just below the fold on a 390×844 phone (see below).

### Remaining weaknesses (not fixed; they're direction-level)

- **Umber, brass and a Didone is itself a "luxury template" look.** Dark ground, gold accent, Bodoni with a geometric sans (Jost is a Futura revival): this is the pairing generic "premium" generators reach for. What keeps it from reading as AI is the authored parts: the service line, the specific maître d' copy, and the host decisions. Strip those and it is a cocktail-bar template. That's why (a) stays at 6.5. If the owner's brand arrives with its own face or colour, swap the brass first.
- **It is still the furthest from the owner's "Apple simple" brief**, and dark-first guest pages at noon remain a risk. The service-based theme needs real-device testing in daylight.
- **The guest service line duplicates the time grid.** It explains the gap, but it is a picture, not a control. In the build, either make it tappable (and drop the grid on wide screens) or keep it smaller.
- **With a photograph, the times are one scroll away on a 390×844 phone.** A 16:9 slot, or a photo on the confirmation only, would recover it.
- **The day theme's brass arc and copper "late" are close** (README weakness 6). Glyph and word carry the difference, so it passes the icon-plus-word rule, but at a glance on a bright iPad the two still merge.
- **T1 and T4 look like seated tiles in copper**, but they're empty tables awaiting late parties. A "waiting for" state (outline only, no raised fill) exists, but it's subtle. Consider writing "Empty · Brown 7:00".
- **Admin is the least worked screen.** The black iOS switch and the grey-filled seat inputs are stock. The combination connectors are drawn only for T1+T2 and T5+T6, while the list names six combinations.
- **Build rule that has to be enforced:** every number carries `.num` (tnum and lnum on Jost), and Bodoni is never under 24px. Add both to lint or component props, not to guidance.
