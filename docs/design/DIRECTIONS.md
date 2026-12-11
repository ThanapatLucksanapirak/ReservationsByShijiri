# Three looks for Reservations by Shijiri

*Written 11 December 2026, for the owner.*

You said the first version "looks good for a draft, but it feels off, not polished, too generic. The main thing is it feels AI." We agree, and we found why. Each screen was fine on its own, but together they looked like the default look of thousands of apps: the same indigo blue, the same bold system font, grey rounded boxes inside grey rounded boxes, little coloured "pill" labels everywhere, and nothing that said *tasting-menu restaurant*.

So we drew three different directions. Each one covers the same five screens:

1. a guest choosing a date and seating on a phone
2. a guest entering their details
3. the confirmation
4. the host stand on an iPad during service
5. the admin page where you lay out the room

**All three drop the indigo, the pills and the icon on every row.** All three also fix the same working problems:

- The host stand now shows one place for alerts, not pop-ups covering the screen.
- "Open" only appears when a table really is free for a full meal.
- Held tables are never suggested to a guest.
- One button per area is filled in, so the next action is obvious.
- The host floor is drawn from the same plan you edit in Admin.

These are static designs, not the working app yet. The names, times and prices in them are demo content, not your real details. No logo has been drawn: where your logo will go, the comps just set "Shijiri" in type.

To see everything at once, open the contact sheet for each direction. It shows the three phone screens, the host stand at night and by day, and admin, side by side.

---

## A · Menu Card

![Menu Card overview](directions/menu-card/overview.png)

**The feel:** the printed menu card a tasting room gives you at the end of the night.

**What it looks like:**
- Warm off-white paper and near-black ink.
- One classic book serif (Newsreader) for names, dates and titles, and a plain sans (Hanken Grotesk) for everything else.
- One deep oxblood red, used only on the guest side to mark what you've chosen.
- Square corners, no shadows, lots of margin.
- The booking opens on the restaurant's name and one sentence about how the evening runs.
- The confirmation is a card with the date set large and a thin line showing the evening from 5 pm to midnight, with your three hours marked on it.
- The host stand is the same paper by day and a warm charcoal at service. Only problems get colour: late, over time, allergy.

**Best for:** a guest experience that feels calm, warm and personal, closest to "polished and minimal with a hint of warmth".

**Trade-offs:**
- Cream paper with a serif is the expected "fine dining" answer. Lately it has also become a common look for tasteful AI products. Your own logo, typeface or photograph is what will make it unmistakably Shijiri.
- The host tiles for two-person tables are a little empty, and the small "Tonight" bar chart at the bottom of the floor is hard to read in a dark room.
- Not drawn yet: the waitlist tab, the walk-in flow and the "that time was just taken" message.

**Screenshots:**
- `directions/menu-card/guest-when.png`
- `directions/menu-card/guest-reserve.png`
- `directions/menu-card/guest-confirmed.png`
- `directions/menu-card/host-floor-night.png`
- `directions/menu-card/admin.png`

The day version of the host stand is `directions/menu-card/host-floor.png`.

---

## B · Candlelight

![Candlelight overview](directions/candlelight/overview.png)

**The feel:** the room at 8 pm, dark, warm and a little theatrical.

**What it looks like:**
- A near-black brown background, bone-coloured text and one brass accent.
- The date is set very large in an elegant high-contrast serif (Bodoni Moda), like an engraved invitation. The rest is in a geometric sans (Jost) with an Art Deco feel.
- Few things on screen, set large.
- The host stand speaks like a maître d', for example "Martin (VIP) arrives in 20 min · T2 is still on dessert", and puts the two choices right under it.
- A light "day" version exists for lunch and admin.

**Best for:** if you want booking to feel like walking into the room in the evening, and the restaurants are dinner-first and dramatic.

**Trade-offs:**
- It is the furthest from the "Apple-simple" look you originally asked for.
- Dark pages are harder to read in daylight, and many guests book at lunchtime.
- Dark plus gold plus a Didone serif is also a well-worn "luxury template" look. The specific wording and host decisions are what keep it from feeling generic.
- On the iPad's day theme, the brass and the orange "late" colour are close.
- The admin page is the least finished of the three.

**Screenshots:**
- `directions/candlelight/guest-when.png`
- `directions/candlelight/guest-reserve.png`
- `directions/candlelight/guest-confirmed.png`
- `directions/candlelight/host-floor.png`
- `directions/candlelight/admin.png`

Also see `host-floor-day.png`, `guest-when-photo.png` (with a room photograph) and `guest-reserve-error.png`.

---

## C · Counter

![Counter overview](directions/counter/overview.png)

**The feel:** Apple-plain and precise, like a chef's counter and a well-printed ticket.

**What it looks like:**
- Soft stone grey, a single clean sans (Albert Sans) and one moss-green button colour.
- No decoration. The one "picture" is your actual room plan, drawn from Admin, under the seating times.
- The confirmation is a ticket stub with a perforated edge.
- The host stand is the strongest of the three. It works like an airport departure board: one line per party with time, guest, party size, table and status. Each table's state is a small shape plus a word (open, due soon, seated, partly seated, resetting, late, over). There is a "Now" box with at most three things that need the host, and a running total at the bottom ("40 covers · 4 done · 12 seated · 24 to come · 3 waiting").

**Best for:** the busiest host stand, and the closest match to "Apple-simple".

**Trade-offs:**
- The guest pages are clear and correct but anonymous. Without your brand, photos or the name of the experience, they read as "tasteful default" rather than "this restaurant". That's close to the very problem you raised.
- Small text on the host tiles at night needs to be larger.
- The seating times are still a 15-minute grid rather than set seatings. That depends on your answer to question 2 below.
- The host top bar still says "Reservation" where the others say "New reservation".

**Screenshots:**
- `directions/counter/guest-when.png`
- `directions/counter/guest-reserve.png`
- `directions/counter/guest-confirmed.png`
- `directions/counter/host-floor.png`
- `directions/counter/admin.png`

Also see `host-floor-day.png`, `host-timeline.png`, `host-empty.png` and `guest-reserve-error.png`.

---

## Side by side

Scores are out of 10, from the design review after fixes.

| | A · Menu Card | B · Candlelight | C · Counter |
|---|---|---|---|
| In one phrase | Printed menu card | The room at 8 pm | Chef's counter and ticket |
| Background | Warm paper; charcoal at night | Near-black brown; bone by day | Stone grey; dark stone at night |
| Type | Book serif + plain sans | Engraved Didone + Deco sans | One clean sans |
| Accent colour | Oxblood (guest side only) | Brass | Moss green |
| Closest to "Apple-simple" | Close | Furthest | Closest |
| Warmth and personal touch | Most | Strong, dramatic | Least |
| Doesn't look AI or generic | 7.5 | 6.5 | 7 |
| Feels like fine dining | 8 | 8 | 6 |
| Host stand in a busy, dim room | 7.5 | 7.5 | **8** |
| Booking on a phone is clear | 8 | 8 | 8 |
| Accessibility | **8.5** | 7.5 | 8 |
| Consistency across screens | **8.5** | 8 | 8 |
| Easy to build in the current app | **8.5** | 8 | 7 |
| Biggest risk | Can look like a tasteful template until your brand is in | Hard to read by day; far from Apple-simple | Guest side still feels anonymous |

## Our recommendation

**Go with A, Menu Card, for everything guests see and for the overall look. Bring in C (Counter)'s host-stand layout for the iPad.**

Why:

1. **It answers your actual complaint best.** You said it feels generic and AI. Menu Card scores highest on not looking generic, and it is the only direction with real warmth: the paper, the serif and the sentence about how the evening runs. That matches "polished and minimal with a hint of warmth and personal touch". Counter is the most Apple-like, but its guest pages are the ones most likely to get the same "generic" reaction again.
2. **It is still simple.** One serif at one weight, no shadows, square corners and almost no colour. Apple itself pairs a serif with a sans for reading. Restraint is what keeps it from tipping into a wedding invitation.
3. **It is the most consistent and the easiest to build well.** It has the highest scores for consistency, accessibility and buildability. It is plain colour values, one corner radius and two free Google fonts.
4. **But the host stand is where Counter is clearly better.** In Menu Card's colours and type, take these from Counter's host stand:
   - the departure-board list, with time, guest, party, table and status columns
   - the small state shapes, each paired with a word
   - "Resetting" as a table state
   - the inline "Seat Nguyen 2 at T3" bar
   - the running totals footer, which replaces Menu Card's hard-to-read "Tonight" bar chart

   Also take two small things from Candlelight:
   - durations written as "10 min late" and "2 h 55 left", never "0:10"
   - alerts that state the decision and offer both choices ("T4 was held 20 min… Harper fits T4" → `Seat Harper at T4` / `Mark no-show`)

Candlelight is the most atmospheric. Choose it instead only if you want booking to feel like the dining room at night more than you want it to feel simple.

Whatever you choose, the single biggest lift will come from your real brand: logo, typeface, a photograph of the room and the name of the experience. All three directions have empty, clearly marked places waiting for them.

## Three questions to finalise

1. **What brand assets can you share?** For example your logo or wordmark, any typeface or colours you already use, your website, and one or two photographs of each room at service. These replace the stand-ins and are the strongest cure for "generic".
2. **How does each location sell its evenings?** Do you run fixed seatings (for example 5:30 and 8:45), or can guests pick any quarter hour? What is each experience called, how long does it last, and what is the price per guest? This decides whether guests see two or three seatings or a grid of times.
3. **What is the host stand like during service?** How dark is the room, and will it be an iPad on a stand or carried around? This decides how dark the night screen should be and how large the host text needs to be.
