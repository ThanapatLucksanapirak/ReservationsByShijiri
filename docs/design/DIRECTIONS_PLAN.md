# Directions plan: three ways out of "it feels AI"

Written 2026-12-11 by the design lead, in answer to the owner's note: "It looks good for a draft but it feels off, not polished, too generic. The main thing is it feels AI."

Inputs: `docs/design/research/guest-inspiration.md`, `operate-inspiration.md`, `ai-tells-audit.md` and `functional-audit.md`, plus `PRODUCT.md`, `DESIGN.md`, `docs/design/host-admin.md` and the screenshots in `docs/screenshots/`.

On sources: almost every outside specific cited here came from search results, because the sandbox couldn't open most vendor and restaurant pages. Each is marked **(from search, unverified)** in the research files and should be treated that way here. I haven't added any outside fact the research didn't find.

---

## 0. What all three directions share

These hold whichever direction the owner picks. They come straight from the diagnosis, which found that each screen is correct on its own but the whole is the median Tailwind/shadcn app, with nothing in it that says "tasting-menu restaurant".

1. **No indigo.** `#3B4BC8`, `#8592FF` and `#1F2340` all sit at OKLCH hue 271–276°, inside the band of Tailwind's indigo-500/600 (277°) (ai-tells-audit tell 1). All three directions leave the 265–330° band completely, including the focus ring.
2. **Colour for exceptions only at the host stand.** Seated, open and upcoming tables differ by shape, fill and type, not by hue. Colour is spent on late, over turn, conflict and allergy, aiming for 0–2 coloured tables on a normal night (operate-inspiration §5.2, §5.4). There are no dashed borders for real states, so the six-swatch legend can go. Every state is still **glyph + word**, never colour alone (PRODUCT.md, WCAG 1.4.1).
3. **One filled control per region.** One in the guest sticky bar, one in the host top bar (`Walk-in`), and one in the rail: `Seat` on the next actionable row only (Apple HIG guidance, operate-inspiration §5.3).
4. **An evening, not a slot.** The guest flow leads with the experience (its name, length, price per guest and seat count, all supplied by the owner), then the date, then the seating. Fixed seatings are shown when a location runs them. The 15-minute grid stays only for locations that choose it, a model question for the owner (guest-inspiration moves 1–2 and 4; Tock, Sushi Noz and Odette, all from search, unverified).
5. **The service line ships.** The evening is drawn as one horizontal line in both the guest flow and the host timeline, as DESIGN.md already specifies. Each direction draws it differently (see each brief).
6. **The confirmation is a keepsake card, not a receipt.** It carries the wordmark slot, the date in the display face, the seating, party, length and address, plus one line about how the restaurant will reconfirm (Atomix course cards and n/naka's two-day reconfirmation, from search, unverified).
7. **Policy is one sentence plus the kind alternative**, with fees in a small two-row timing table (SingleThread and Noma transfers, TableCheck fee tables, from search, unverified). There are no stacked bold paragraphs.
8. **Brand slots, never invented content.** There is a wordmark slot (live text in the display face, never a drawn logo), a photo slot with a fixed ratio and a typographic stand-in, and owner-supplied facts (seat count, counter material, chef, season) or nothing. Empty slots render as nothing, not as filler copy.
9. **Opaque bars with a 1px rule.** No translucent or blurred chrome (audit tell 14).
10. **One home for alerts:** a "Now" block at the top of the rail with up to 3 one-line items. The bell holds history only, and toasts only confirm the host's own action, with Undo (operate-inspiration §6).
11. **Fewer demo markers.** There is one demo ribbon, the inline "· mock" and "(mock)" labels and dashed chips are removed, and the test card is shown once, on the card step.
12. **Weights:** 400 for body, 500 for labels and names, and 600 for the one title per view at most. Nothing at 700.
13. **Remove** the decorative `h-px w-8` rule under guest titles, the uppercase eyebrows, the sparkles icon, the icon on every detail row, and the icon-in-a-tinted-square tiles on `/`.

---

## 1. Direction A: "Menu Card"

### Idea
The booking reads like the printed card a tasting room hands you at the end of the night: warm uncoated paper, black ink, one serif and generous margins. The evening is set in type, not built from widgets. The guest flow is editorial and unhurried. The host stand is the same paper in daylight and a warm charcoal at service, with ink-drawn tables.

### References (all from search, unverified)
- **Noma / Kontrapunkt:** one owned typeface carries menus, signage and web; dates are written as announcements ("Reservations for August 5 – October 31 will be released on June 24").
- **Atomix:** illustrated wallet-size course cards crediting the ceramicist. This is the basis for the keepsake confirmation card.
- **Bastible and Quince** (roundups): a light ground, black type and large white space.
- **Raffles** (Canela + Akzidenz Grotesk) and **Cento** (Romie + Aktiv Grotesk) on Fonts In Use: one characterful serif for display and a quiet grotesk for UI.
- **TableCheck counters:** fees listed by timing in a small table.

### Typography
- **Display:** **Newsreader** (Production Type, SIL OFL, Google Fonts; variable `opsz` 6–72, `wght` 200–800). Used at **400 only**, with optical size on auto. It appears only in the wordmark slot, the date line, step titles, the confirmation card, the host service name and admin page titles.
- **UI:** **Hanken Grotesk** (SIL OFL, Google Fonts), at 400, 500 and 600. `font-variant-numeric: tabular-nums lining-nums` on every time, count and timer. *Check at build that the loaded subset exposes `tnum`.* If it doesn't, keep the current `--font-numeric` tokens on a system fallback for numerals only.
- Load 2 families and at most 4 files via `next/font/google` with `display: swap`.

| Role | Guest phone (390) | Host iPad (1180) | Admin laptop (1440) |
|---|---|---|---|
| Confirmation date | Newsreader 44/48, tracking −1% | — | — |
| Wordmark / venue name | Newsreader 22/28 | Newsreader 17/22 in top bar | Newsreader 17/22 |
| Step / page title | Newsreader 30/36, −0.5% | service name: Newsreader 22/28 | Newsreader 28/34 |
| Section label | Hanken 15/20 500, sentence case | Hanken 13/16 500 | Hanken 13/18 500 |
| Body | Hanken 16/25 400 | Hanken 15/21 400 | Hanken 15/22 400 |
| Seating time (chosen) | Hanken 20/24 500 tnum | rail time 17/22 500 tnum | — |
| Table label | — | Hanken 17/20 600 | Hanken 15/20 600 |
| Small / meta | Hanken 13/18 400 | Hanken 13/18 400 | Hanken 13/18 400 |

### Colour

**Guest and host, light (paper).**

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `--paper` | `#F7F3EC` | page ground | — |
| `--sheet` | `#FFFDF8` | the one raised surface (confirmation card, rail sheets) | — |
| `--ink` | `#1F1B16` | text and the filled primary button | 15.5:1 on paper |
| `--ink-2` | `#5C554B` | secondary text | 6.7:1 |
| `--ink-3` | `#756C60` | tertiary / meta (text ≥ 13px) | 4.7:1 |
| `--rule` | `#DDD5C8` | hairlines (decorative separators only) | — |
| `--rule-strong` | `#8C8273` | input borders, table outlines | 3.4:1 (non-text ≥3) |
| `--accent` (oxblood) | `#7B2D26` | guest only: the service-line pin, the selected seating, links | 8.5:1 |
| `--accent-tint` | `#F1E4DF` | selected seating background | — |
| `--late` (ochre) | `#8A5300` | late | 5.7:1 |
| `--over` (vermilion) | `#A8261B` | over turn, conflict, errors | 6.4:1 |
| `--allergy` | `#8C2F5E` | allergy marker only | 7.1:1 |
| `--info` | `#2F5C7A` | notified / on the way | 6.5:1 |
| `--ok` | `#3D6B3A` | resolved / kitchen told | 5.7:1 |
| primary button | `#1F1B16` fill, `#F7F3EC` label | | 15.5:1 |

**Host dark (service).**

| Token | Hex | Contrast on bg |
|---|---|---|
| `--paper` (bg) | `#1A1815` warm charcoal, not blue-black | — |
| `--sheet` | `#24211D` · raised `#2E2A25` | — |
| `--ink` | `#EEE8DE` | 14.5:1 |
| `--ink-2` | `#B5AC9F` | 7.9:1 |
| `--ink-3` | `#948B7E` | 5.3:1 (4.8 on sheet) |
| `--rule` | `#3A352E` · `--rule-strong` `#6E665A` | 3.1:1 |
| `--late` | `#E0A84A` | 8.3:1 |
| `--over` | `#F08A7A` | 7.3:1 |
| `--allergy` | `#D99BC4` | 8.0:1 |
| `--info` | `#8FB8D6` | 8.4:1 |
| primary button | `#EEE8DE` fill, `#1A1815` label | 14.5:1 |

The accent is **guest-only**. The host primary is ink, which keeps oxblood from reading as "over turn" red. Desaturate the dark-mode state colours one more step if they look loud at 30% iPad brightness (HIG warns colours read brighter in the dark).

### Surfaces, radii, borders, shadows
- **One ground per screen.** Grey fills are gone; groups are separated by `--rule` hairlines and 24–32px of vertical space.
- **Radii:** 2px on inputs, buttons and the card; full circles only for round tables and count dots. No pills.
- **Borders:** 1px `--rule-strong` on inputs and table shapes, and 1px `--rule` between rows.
- **Shadows:** none in light mode. The confirmation card gets a single `0 1px 0 var(--rule)` plus a 1px border, so it reads as paper on paper, not as floating. In dark mode, raised sheets use only the surface step.
- **Floor:** tables drawn in ink outline at their real shape and size, from Admin `x,y,w,h`. Open is a hollow outline. Seated is an `--ink` 8% fill with a thin progress arc. Held is a fine 45° hatch in `--ink-3`, the only pattern. Late and over add a coloured outline and a glyph plus word.

### Iconography
Keep the in-house `Icon.tsx` set but redraw it at 1.25 stroke with square terminals. Icons appear only on state glyphs (late clock, over-turn mark, allergy mark, VIP star), icon-only buttons, and the location pin on the confirmation card. Guest detail rows get no icons. Admin navigation uses text only.

### Imagery and texture
- No photographs until the owner supplies them.
- The guest step 1 header is a **typographic plate**: a 4:3 `--sheet` area with a 1px rule, the location name in Newsreader 30, and, if supplied, one owner fact beneath ("Counter · 12 seats"). When a photo arrives it takes the same box with a warm grade documented in DESIGN.md.
- No paper-grain noise: the warmth comes from the hex values, not from a texture file.

### Service line
A single 1px ink rule running from opening to close. The seatings are short ticks labelled in Hanken tnum. The chosen seating is an oxblood dot, with the evening's length drawn as a 3px oxblood span ("About 3 hours" set beneath in `--ink-2`). On the host timeline the same rule sits at the top of each table row, and bookings appear as ink spans.

### Motion
- **Guest:** 240ms opacity crossfade between steps (`cubic-bezier(.2,0,0,1)`). The pin slides along the service line in 300ms when a seating is chosen. The confirmation card settles from 8px below over 320ms. Nothing else moves.
- **Host:** state changes are instant, with a 160ms fade on the tile fill.
- `prefers-reduced-motion` turns everything into instant swaps.

### Copy voice
First person plural, present tense, short and factual. Dates are written as announcements. No exclamation marks.
1. **Confirmation headline:** "Your table is set for Friday, Aiko." Under it: "8:45 seating · 2 guests · about 3 hours."
2. **Policy line:** "We hold your table with a card. Cancel by Thursday at 8:45 pm at no charge, or pass the reservation to a friend." The timing table goes beneath it.
3. **Empty state (fully booked night):** "Friday is fully committed. January opens on [date] at 10:00." Then `Join the list for Friday`.
4. **Waitlist-ready SMS:** "Harper, your table at [Location] is ready. Please come to the host stand within 10 minutes: [link]"
5. **Host alert:** "Clark · 4 · 22 min late". Then `Release T4` · `Hold 15`.
6. **Error:** "That seating was just taken. The 5:30 seating still has room."

### AI tells removed
Indigo (1); the system font at bold sizes (3); grey tiles inside grey tiles (4); one radius everywhere and pills (5); the missing service line (6); stock confirmation copy (7); icon-per-row (8); the eleven-hue floor (9); the decorative hairline (12); no sense of place (13, through the typographic plate and owner facts); the frosted bar (14); the neon blue-black host (15).

### Risks
- **It's the most expected "fine dining" answer.** Serif on cream can tip into wedding-invitation pastiche. Discipline is needed: one serif weight, and nothing ornamental.
- **Newsreader is a text-born face.** At 44px it is refined rather than distinctive. If the owner's real brand face arrives, it should replace Newsreader in the display slot without layout change.
- **Hanken at small sizes on the iPad** needs a real-device check in a dim room.
- **The light host theme** may not suit candle-lit service. This is why the dark host token set is a full peer, not an afterthought.

---

## 2. Direction B: "Candlelight"

### Idea
The app is designed for the room at 8 pm. It is dark-first for guests booking in the evening and for the host stand at service, in warm umber and bone with a single brass accent. The date is set large in a high-contrast Didone, as if engraved. This is the theatrical register: fewer things on screen, larger, slower. A bone light theme exists for daytime and admin.

### References (from search, unverified)
- **Frantzén:** a site described with "dark tones, immersive imagery, and a sense of theater", "careful typography and plenty of whitespace".
- **Eleven Madison Park:** Allied Works' 2017 interior took cues from 1930s Art Deco. Short, unhedged sentences about money ("all sales are final"). This direction's geometric sans comes from that Deco lineage.
- **Kasama:** muted gold and charcoal, with an identity that shifts from daytime café to evening. This is the basis for the day/evening theme switch.
- **OpenTable's service view:** their design write-up (about seven years old) chose a focused dark UI for service.
- **Apple HIG Color** (fetched by the operate researcher): colours "appear bright and saturated" in dark environments, so states are desaturated.

### Typography
- **Display:** **Bodoni Moda** (indestructible type, SIL OFL, Google Fonts; variable `opsz` 6–96, `wght` 400–900), at **400** with optical size on auto. Used **only at 24px and above**: the date hero, step titles, the confirmation, the host service name and admin page titles. Never on buttons, labels or anything below 24px, where hairlines break up on dark grounds.
- **UI:** **Jost** (SIL OFL, Google Fonts; a geometric Futura-lineage sans that nods to the Deco room), at 400 and 500. Labels are sentence case with +1% tracking. *Check `tnum` at build.* If Jost's figures aren't tabular in the loaded subset, set times and timers through `--font-numeric` on a system fallback.

| Role | Guest phone | Host iPad | Admin |
|---|---|---|---|
| Date hero (step 1 and confirmation) | Bodoni Moda 52/54, −1.5% | — | — |
| Step / page title | Bodoni Moda 30/34 | service name: Bodoni Moda 24/28 | Bodoni Moda 30/34 |
| Wordmark slot | Bodoni Moda 24/28, +4% tracking | Jost 15/20 500 | Jost 15/20 500 |
| Body | Jost 17/26 400 (one step larger for dark grounds) | Jost 16/22 400 | Jost 15/22 400 |
| Labels / buttons | Jost 15/20 500 | Jost 16/20 500 | Jost 14/18 500 |
| Times | Jost 20/24 500 tnum | rail 18/22 500 tnum, tile 22/24 | — |
| Table label | — | Jost 18/20 500 | Jost 15/20 500 |
| Meta | Jost 14/20 400 | Jost 14/18 400 | Jost 13/18 400 |

### Colour

**Dark (default for guest after 5 pm local and on dinner-only venues; default for the host).**

| Token | Hex | Use | Contrast on bg |
|---|---|---|---|
| `--bg` | `#14110D` umber black | ground | — |
| `--surface` | `#1D1914` · raised `#27221B` | sheets, rail | — |
| `--text` | `#EFE7D8` bone | primary text | 15.3:1 |
| `--text-2` | `#B9AE9B` | secondary | 8.6:1 |
| `--text-3` | `#968A77` | meta | 5.6:1 (5.2 on surface) |
| `--rule` | `#352E25` · `--rule-strong` `#6F6452` | hairlines · control borders | ≈3.2:1 |
| `--brass` | `#C9A66B` | primary button fill, selected seating, pin | 8.2:1 |
| `--brass-pressed` | `#B08E55` | | |
| primary button | `#C9A66B` fill, `#14110D` label | | 8.2:1 |
| `--late` (copper) | `#E8935A` | | 7.8:1 |
| `--over` | `#F2766B` | | 6.8:1 |
| `--allergy` (rose) | `#E59AB0` | | 8.6:1 |
| `--info` | `#9CC0D0` | | 9.7:1 |

**Light (daytime guest before 5 pm, admin, and optional for the host).**

| Token | Hex | Contrast |
|---|---|---|
| `--bg` | `#F3EEE5` bone | — |
| `--surface` | `#FBF8F2` | — |
| `--text` | `#1B1712` | 15.4:1 |
| `--text-2` | `#5E5547` | 6.3:1 |
| `--text-3` | `#716656` | 4.9:1 |
| `--rule-strong` | `#8A7F6D` | 3.4:1 |
| `--brass-text` | `#7A5A22` (brass darkened so it passes as text) | 5.5:1 |
| primary button | `#1B1712` fill, `#F3EEE5` label | 15.4:1 |
| `--late` `#8E4A12` · `--over` `#A3241A` · `--allergy` `#8C2F5E` | | 5.8 · 6.4 · 6.8 |

The theme follows the **service**: dinner is dark and lunch or daytime admin is light, with a manual override in the menu, not a sun toggle in the header. Brass and copper are close cousins, so late states always carry the clock glyph and the word "late". Brass never appears on a table tile.

### Surfaces, radii, borders, shadows
- **Large, flat, dark planes.** At most one raised surface per view.
- **Radii:** 0 on the photo slot and the keepsake card (engraved, rectangular); 6px on buttons and inputs; circles for round tables.
- **Borders:** 1px `--rule` hairlines. Selected items get a 1px brass outline, never a fill slab.
- **Shadows:** none. Depth comes from the surface step only, since shadows vanish on dark grounds.
- **Floor:** tables are bone outlines on umber at real positions. Seated tables are filled `#27221B` with a brass progress arc (the only brass on the host floor besides the primary button). Over-turn tables are outlined in `--over` with the arc turning red and reading "+12". Held tables have a bone hatch.

### Iconography
- **Guest:** no icons except the calendar and map actions on the confirmation.
- **Host:** small **filled** glyphs at 16px (solid shapes read better than strokes on dark at arm's length) for late, over, allergy, VIP, notified and partially seated. The rest is words.
- **Admin:** text navigation.

### Imagery and texture
- **Photo slot:** a full-bleed 3:4 area at the top of guest step 1, designed for one image of the room at service, graded warm and dark. Until the owner supplies one, the slot **collapses**, and the date hero in Bodoni Moda becomes the image. There is no gradient, no blur and no "candle glow".
- **No texture files.** The only "light" in the composition is the brass pin on the service line.

### Service line
A bone hairline on umber. The seatings are small bone circles. The chosen seating is a filled brass circle, and its length is a brass hairline span with the end time in Jost tnum ("8:45 – about 11:45"). On the host timeline the now-line is a brass vertical, the only vertical colour on the screen.

### Motion
- **Slow by default on the guest side:** 320ms fades between steps.
- The date hero fades its numerals in over 400ms on first paint, then never again.
- On confirmation, the card fades up and the brass span draws left to right over 600ms: the one authored moment.
- **Host:** 160ms state fades. A seated party's row slides into its table in 180ms (a shared-element move). Nothing loops or pulses, including alerts.
- Reduced motion makes everything instant.

### Copy voice
Ceremonial but brief, like a maître d': it uses the time of day and the guest's name once per screen. The money lines are short and unhedged (the EMP register).
1. **Confirmation headline:** "Friday evening, Aiko. We'll see you at 8:45." Below it: "2 guests · about 3 hours · [address]."
2. **Policy line:** "Your card holds the table. From Thursday at 8:45 pm, a missed or cancelled evening is $25 per guest."
3. **Empty state (host waitlist):** "No one is waiting. Next arrival: Martin, 2, at 7:30."
4. **Waitlist-ready SMS:** "Harper, your table is ready. We'll keep it for you until 8:10. [link]"
5. **Host alert:** "Martin (VIP) arrives in 20 min · T2 is still on dessert". Then `Hold T3`.
6. **Error:** "We couldn't hold that seating; someone booked it a moment ago. 5:30 is still open."

### AI tells removed
Indigo (1); the system font (3); grey tiles (4); same radius and pills (5); stock copy (7); the rainbow floor (9); the neon blue-black host (15, through warm umber and desaturated states); stock motion (16, through one authored moment); no place (13, through the photo slot and room-led palette). It is also the most visibly *not a SaaS app* of the three.

### Risks
- **Dark-first guest pages** are less common and harder to read in daylight. Auto-switching by service needs a clear override, and some guests book at noon for dinner.
- **Bodoni Moda below 24px**, or on cheap Android screens, can shimmer. The size floor must be enforced in tokens, not left to taste.
- **Luxury pastiche:** brass on black can read as a "premium" template or a cocktail bar. It only works if everything else is restrained.
- **WCAG holds by the numbers** (all text pairs ≥4.5:1), but the host must be tested on a real iPad at low brightness.
- **It drifts furthest from the owner's "Apple-like" ask.**

---

## 3. Direction C: "Counter"

### Idea
This is Apple-like in the real sense: precise, quiet, material, with no decoration. The model is the chef's counter, its seats and the tickets. It uses one well-drawn grotesk in two weights, stone and ash neutrals, and a single moss accent. The room plan itself is the illustration: guests see the actual counter or room drawn from Admin's floor coordinates, with their seat area marked. That is honest, specific and impossible to fake. The host stand is a departure board: dense, one line per party, with countdowns.

### References
- **Sushi Noz** (from search, unverified): a second room with a tamo ash counter for 6 and chef-specific 6:00 and 9:00 seatings. The basis for naming the material and seat count.
- **Odette** (from search, unverified): seating windows (dinner 6:30–8), not quarter hours.
- **Flighty / Apple "Behind the Design"** (fetched by the operate researcher): "one line per flight", small circular progress, always-visible countdowns, "boringly obvious". The basis for the host rail and seated arcs.
- **Linear** (from search, unverified): its theme generated from three base values (background, accent, contrast), cut from 98 variables. The basis for building this palette in OKLCH.
- **Stripe** (from search, unverified): tabular numerals, and colour reserved for status.
- **Height** (from search, unverified): totals in a spreadsheet-style footer.
- **Tock** (from search, unverified): ticket-like booking of a named experience. Its prepaid-ticket origin suggests the confirmation as a ticket stub.

### Typography
- **One family:** **Albert Sans** (SIL OFL, Google Fonts; variable `wght` 100–900), a quiet Scandinavian grotesk. Display uses **500** with tight tracking; text uses 400 and 500. There is no serif: hierarchy comes from size, tracking and space.
- `tabular-nums` on every number. *Check `tnum` in the subset; fall back as in A if missing.*
- Albert Sans is deliberately not Inter, SF or any face on the taste skill's banned list, but it is still sans-only, so the material colours and the room drawing have to supply the warmth.

| Role | Guest phone | Host iPad | Admin |
|---|---|---|---|
| Confirmation date | Albert 40/44 500, −3% | — | — |
| Step / page title | Albert 28/32 500, −2% | service name 20/24 500 | Albert 26/30 500, −2% |
| Wordmark slot | Albert 17/22 600, +2% | Albert 15/20 600 | same |
| Body | Albert 16/24 400 | Albert 15/20 400 | Albert 14/20 400 |
| Rail row (one line) | — | Albert 16/20: time 500 tnum · name 500 · party/table 400 | — |
| Times / countdowns | Albert 18/22 500 tnum | tile countdown 20/22 500 tnum | — |
| Labels / buttons | Albert 15/20 500 | Albert 15/20 500 | Albert 14/18 500 |
| Meta / footer counts | Albert 13/18 400 | Albert 13/16 400 tnum | Albert 13/18 400 |

### Colour
Generated from three bases (ground, moss, contrast) in OKLCH, so light and dark stay in step.

**Light (default for the guest; host daytime and admin).**

| Token | Hex | Use | Contrast on bg |
|---|---|---|---|
| `--stone` (bg) | `#EFEEE9` | ground | — |
| `--surface` | `#FAFAF7` | rail, sheets, ticket stub | — |
| `--ash` (wood) | `#D9CBB5` | **only** the counter and table shapes in the room drawing (decorative fill) | — |
| `--text` | `#1E201C` | | 14.1:1 |
| `--text-2` | `#565A52` | | 6.1:1 |
| `--text-3` | `#676B62` | | 4.7:1 |
| `--rule` | `#D6D5CE` · `--rule-strong` `#82867D` | | 3.2:1 |
| `--moss` | `#3F5A35` | primary button fill, selected seating, pin | 6.6:1 (7.4 on surface) |
| `--moss-tint` | `#E2E8DA` | selected background | — |
| primary button | `#3F5A35` fill, `#FAFAF7` label | | 7.4:1 |
| `--late` `#8A5600` · `--over` `#B42318` · `--allergy` `#93306A` · `--info` `#2E5E85` | | | 5.3 · 5.7 · 6.3 · 5.9 |

**Host dark (service).**

| Token | Hex | Contrast on bg |
|---|---|---|
| `--stone` | `#161715` · `--surface` `#1F211E` · raised `#292B27` | — |
| `--ash` | `#4A4337` (table fill) | — |
| `--text` | `#ECEDE7` | 15.3:1 |
| `--text-2` | `#A9ADA3` | 7.9:1 |
| `--text-3` | `#8A8E85` | 5.4:1 (4.9 on surface) |
| `--rule-strong` | `#676B62` | 3.3:1 |
| `--moss` | `#9DB88A` (button fill with `#161715` label: 8.3:1) | 8.3:1 |
| `--late` `#E3B04B` · `--over` `#F28B7E` · `--allergy` `#E39BC2` · `--info` `#8DBBE0` | | 9.1 · 7.5 · 8.3 · 8.8 |

Moss is the action colour, never a state. "Open" is **not green**: it is a hollow outline, which removes the green/moss clash and the dishonest-green problem in one move.

### Surfaces, radii, borders, shadows
- **Radii:** 4px on everything rectangular (buttons, inputs, sheets, the ticket); circles for round tables and count dots. No pills anywhere.
- **Borders:** 1px `--rule` between rows; 1px `--rule-strong` on inputs.
- **Elevation:** surface steps plus a 1px rule. One shadow is allowed, on the iPad inspector sheet only: `0 8px 24px rgb(0 0 0 / .08)` in light, none in dark.
- **The ticket:** the confirmation and the manage page use a stub with a perforation drawn as a dotted 1px rule. This is the single decorative device in the system, and a deliberate echo of Tock's ticketing origin.
- **Floor:** tables are drawn true to the room from Admin coordinates. Open is a hollow outline. Seated is an `--ash` fill with a 2px neutral (`--text-2`) progress ring; moss never appears on the floor. Over turn turns the ring and label red and reads "+12". Late gets an ochre ring segment plus "late 18". Combined tables are one joined shape with one label. A footer reads "33 covers · 9 to come · 3 waiting".

### Iconography
**State is encoded as shape**, a small set of geometric glyphs drawn for this system:
- open: ○ ring
- due soon: ◔ quarter ring
- seated: ● disc with an arc
- partially seated: ◐ half disc
- resetting: dotted ring
- late: ring plus a clock tick
- over: a ring broken at 12

Each glyph pairs with a word. Allergy and VIP use simple marks (a cross-hatched dot, a star). The general UI icon set is cut to about 12 icon-only buttons. Guest rows have no icons.

### Imagery and texture
- **The room drawing is the image.** Guest step 1 shows a small, quiet plan of the chosen location (the counter, tables and walls as `--ash` shapes on `--stone`) built from the same Admin geometry the host sees, with the seat count beneath ("Counter · 12 seats") when Admin supplies a label. When a seating is chosen, the relevant area (counter or dining room) darkens slightly. No individual table is promised unless the owner allows table choice.
- **Photo slot:** optional, 16:9, below the plan when it exists.
- No gradients, grain or illustration.

### Service line
A horizontal track ruled in hours, with seatings as tick marks. The chosen seating is a moss block whose width is the evening's length. On the host timeline the same track carries every table, as Flighty does for flights. The now-line is a 1px `--text` vertical, and combined bookings are one bracketed block spanning their rows.

### Motion
Fast and functional: 150–200ms with `cubic-bezier(.2,0,0,1)`.
- **Guest:** the moss block slides to the chosen seating in 200ms; steps cross-slide 12px with a fade over 200ms.
- **Host:** a seated row moves into its table in 180ms; countdowns tick without animation. There is one press response (opacity .7), not scale.
- Reduced motion makes everything instant.

### Copy voice
Plain, exact and specific, like a well-written ticket. Facts come first; warmth comes from names and specifics, not adjectives. The house speaks as "we".
1. **Confirmation headline:** "Friday 11 December, 8:45. Counter, 2 guests." Beneath: "Aiko, we'll text you on Wednesday to confirm."
2. **Policy line:** "Free to cancel until Thu 8:45 pm. After that, $25 per guest." The transfer option follows: "Can't make it? Pass this reservation to someone."
3. **Empty state (no bookings tonight, host):** "No reservations tonight yet. Walk-ins and phone bookings appear here." Then `Walk-in`.
4. **Waitlist-ready SMS:** "Harper, table ready at [Location]. Reply 1 if you're on your way, or tap: [link]"
5. **Host alert:** "Nguyen · 2 · waiting 15 min. T3 is ready." Then `Seat at T3`.
6. **Error:** "Not saved: no table fits 6 at 6:30. Try 5:30, or save and choose a table yourself."

### AI tells removed
Indigo (1); the three-card landing (2: `/` becomes a plain index); grey tile inside grey tile (4); the radius soup and pills (5, with no pills at all); the missing service line (6); icon-per-row (8); the rainbow floor (9, with state as shape); equal weight (10); demo noise (11); no place (13, with the real room as the image); stock motion (16).

### Risks
- **Sans-only stays closest to the current look.** If the colours or the room drawing are executed timidly, the owner may still say "generic". This direction depends most on craft in the details: spacing, glyphs and the plan rendering.
- **The room drawing depends on good Admin geometry** for every location. A badly drawn floor in Admin becomes a badly drawn guest page.
- **Moss green as the primary** may read as "available" to some guests. Keep green out of every state for this reason.
- **The ticket stub** must stay a single quiet device, or it tips into a ticketing-app look.

---

## 4. How the three differ at a glance

| | A · Menu Card | B · Candlelight | C · Counter |
|---|---|---|---|
| Type | Newsreader (serif) + Hanken Grotesk | Bodoni Moda (Didone) + Jost (geometric) | Albert Sans only |
| Ground | warm paper / warm charcoal | umber black / bone | stone / dark stone |
| Accent | oxblood, guest only | brass | moss |
| Primary button | ink | brass | moss |
| Default host theme | dark charcoal at service | dark umber | light by day, dark at service |
| Surfaces | paper on paper, no shadow, 2px radius | flat dark planes, 0 or 6px radius | ticket stub, 4px radius, one shadow |
| Image | typographic plate, then photo | full-bleed photo slot, collapses to date hero | the real room plan |
| Density | airy guest, medium host | spacious, large type | compact guest, dense departure-board host |
| Voice | editorial, announcements | ceremonial, maître d' | ticket-plain, facts first |
| Signature | keepsake card | brass span drawn on confirmation | room plan + ticket stub |
| Biggest risk | wedding-invite pastiche | daylight legibility, drifts from "Apple-like" | still reads generic if timid |

**Lead's lean:** C fits the owner's original "Apple-like" brief most closely and fixes the most functional tells. A is the safest route to "this is a restaurant". B is the boldest. The decision is the owner's: build one guest step-1 comp and one host floor comp in each direction before choosing.

---

## 5. Direction-independent functional fixes (implement now in `web/`)

These cover behaviour, copy and logic only: no restyling, nothing that needs Phase 2. Each item lists its audit IDs from `functional-audit.md` and is ranked by impact on trust at the stand.

### 1. Alerts stop covering the top bar; toasts only confirm the host's own actions; Ctrl/⌘+Z only undoes (A4, A5, audit tell 17)
- `features/ops/AlertsCenter.tsx:42`: remove the "N urgent alerts need you" toast on `/host` load and on alert arrival. The Needs-you stack and the bell badge already carry these alerts.
- `components/ui/Toast.tsx:108`: move the viewport from `top-0` to bottom-centre of the main pane (`bottom-0`, safe-area inset), with at most 2 visible.
- `components/ui/Toast.tsx` (~line 230–250): bind the Ctrl/⌘+Z shortcut, `aria-keyshortcuts` and the "Press Control Z…" text **only** to toasts whose action is an Undo (add `action.kind: "undo"`), never to "Open".
- Update `components/ui/__tests__/Toast.test.tsx`.

### 2. Honest floor: green means seatable, held tables are never suggested (H1, H2, H3, S8)
- `lib/domain/status.ts`: `open` only if the gap until the next lock or hold is at least the **shortest turn that fits the table's capacity** (from the turn-time config). Otherwise use `reserved_soon` with "free until 6:30". Do not use `conflictLookaheadMin` here.
- A held table that is free now reads `Open until 8:00 · held after`, not `Held`.
- `features/host/seatModel.ts`, `app/api/tables/suggest/route.ts` and the waitlist "fits" hints (`features/waitlist/SeatOptions.tsx`, `features/host/RailRows.tsx`): exclude tables whose hold starts within the party's turn. If the host taps one anyway, say "Held for owner's guests from 8:00".
- One rule for late bookings: the table stays reserved until the booking is seated, released or marked no-show. Add tests next to `lib/domain` tests.

### 3. One alert per problem, never truncated (A1, A2)
- `features/ops/engine/rules.ts`: key effects by table or booking. A conflict replaces the over-turn alerts for the tables it involves, a combined booking yields one card, and escalation replaces rather than adds.
- `features/ops/AlertCard.tsx` and `NeedsYouStack.tsx`: remove the truncation and wrap to two lines.
- Write titles for the width: "Clark · 4 · 22 min late", not "Clark hasn't arrived…".

### 4. The missing heads-ups (H9, A3, W5)
Add rules in `features/ops/engine/rules.ts` and the copy in `features/ops/engine/text.ts`:
- **Arrived but not seated for more than X min** (new booking rule, default 10): "Nguyen · 2 · waiting 15 min. T3 is ready." with a `Seat at T3` action.
- **VIP or allergy arriving within 30 min:** "Lopez · 4 at 6:30 · shellfish allergy".
- **Smart waitlist:** "T6 fits Harper (2). Notify?"
- Each new rule gets a caption in the existing "· Admin › Booking rules" style.

### 5. Walk-in moves from the centred sheet into the rail, and near-fits seat now (W1, W2, W4, H12; host-admin.md §1.9)
- `features/waitlist/WalkInButton.tsx` currently renders `WalkInSheet` through the centred `Sheet` and dims the floor. On iPad it should push into the rail (replace its content, as the reservation detail does); on laptop it should be a popover anchored to the button. The floor stays visible with the same rank rings as seat mode.
- **Near-fit:** if the best table is within 15 min of a full turn (new booking rule `nearFitMin`, default 15), show it as the primary `Seat at T6 · finish by 8:00` above any waitlist form.
- Undo (8 s) on walk-in seat and `Clear table` toasts.
- Default name "Walk-in · 2 · T6".
- Keys `1–8` and `W` keep working.

### 6. The row action matches the moment (H8, audit functional tell 5)
`features/host/RailRows.tsx` (and `HostDashboard.tsx` wiring):
- `Seat`, the only filled button in the rail, for parties that have arrived or are due within 30 min.
- No button for later rows: they show the time only, and a tap opens the detail.
- Past the no-show grace, the row action becomes `No-show?`, matching the alert.
- `Card hold · mock` (`RailRows.tsx:29–31`) is removed from rows and shown only when a large party has *no* card (H10).

### 7. The night ends properly: business-day rollover (E2, D7)
- `lib/server/queries.ts` / `lib/client/clock.ts` and the service label in `features/host/HostHeader.tsx`: "tonight" lasts until the last service's close plus a grace, or 4:00 AM local, whichever is later.
- The header names the service from its bookings, not from the weekday.
- Unresolved bookings stay visible as "unresolved" rather than vanishing at midnight. Nothing is auto-charged.
- The full End-service sheet waits for the redesign, but the data must not be lost now.

### 8. Party-size edit recomputes, and the host can override (X2)
In the edit flow in `features/host/ReservationSheets.tsx` and `app/api/reservations/[id]/route.ts`:
- Changing the size re-queries availability, so the time list reflects the new size.
- If nothing fits, offer `Save anyway and pick a table` with a warning (host role), rather than "Not changed".
- Replace "busy slot" with plain wording.

### 9. Guest timing honesty and confirmation copy (G1, G6, audit functional tells 2–3, tell 7)
- `features/booking/text.ts:233` `freeCancelReminder`: when the booking was **made** inside the window, say "This booking is inside 24 hours, so the $25 per guest fee applies if you cancel or don't arrive." Never say "ended [a date before the booking]".
- `text.ts:122` `confirmationHeadline`: "Your table is set for Friday, Aiko." (the PRODUCT.md example). Drop "We look forward to welcoming you."
- Show the cancellation window beside the chosen time on step 1 (`WhenPicker.tsx`). The summary bar keeps the date on every step (`parts.tsx`).
- `ManageReservation.tsx`: inside 24 h, still allow adding allergies or notes and *decreasing* party size online.

### 10. Guest context reaches the stand (S7, H13, H14, H15)
- **Seat bar** (`features/host/SeatBar.tsx`): add one line, "Shellfish allergy · tell the kitchen".
- **Seated table detail** (`Detail.tsx`): render the same heads-up strip (tags, allergy, occasion, notes) as the reservation detail.
- **"Kitchen told":** add a one-tap acknowledgment that records who and when in the visit history.
- **De-duplicate:** the allergy appears once (strip), the name once, no `Seed:` history lines, and fix the `vhold-v1` payment label (`Detail.tsx:351`).

### 11. Wait quotes from the floor, by party size (W3, W7, W8)
- `app/api/waitlist/quote/route.ts` and `features/waitlist/model.ts`: count only parties competing for tables that fit this size, and base the quote on when a fitting table frees (seated expected end + reset).
- The host row shows "quoted 20–30 · ~8–18 left" so it matches the guest page wording.
- A notified guest past 2× the reply window gets `Remove · walked away` as the primary action.

### 12. Copy and honesty sweep (D1, D2, D8, A6, S4, S5, G5, G8, audit tells 7, 11)
- `features/admin/sections/FloorSection.tsx:471`: delete "Hosts see this exact layout".
- The no-show confirm in `ReservationSheets.tsx`: the fee checkbox is shown only to manager or owner roles; hosts see "A manager can charge the fee later."
- The Admin nav uses a gear or text, not the sun glyph.
- Seat-bar reasons in host words: "T7 is booked at 6:30, so T6 + T7 only has 49 min". An occupied table reads `T2 is taken`, not a disabled `Seat at T2`.
- The party-of-9+ line appears once.
- Mock SMS: no exclamation marks, and absolute links.
- "calm" is removed from `/`.
- One demo ribbon; the inline "· mock" and "(mock)" labels are removed.
- Check why `10-host-floor-light-tablet.png` renders dark (`components/shell/ThemeScope.tsx`) and fix the light theme on `/host` or the capture.

**Deliberately left for the redesign:** the single floor-based seat flow for waitlist and new-reservation modals (S1, W6, X1); the floor drawn from Admin coordinates (H5); resetting and course states on tiles (H6, H7); the explicit combine chip (S2); the End-service sheet (E1); the pre-service brief (H16); the service line (X4); guest step-1 density and date availability (G2, G3); notify-me (G4); closures (D3); and fee approvals (D4).
