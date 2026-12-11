# Guest-side design inspiration: how premium booking feels crafted, not templated

Research for the guest flow of Reservations by Shijiri. Written 2026-12-11.

## How this was researched

All page fetches failed in this session. The sandbox does not resolve `exploretock.com`, `sevenrooms.com`, `noma.dk`, `the-brandidentity.com` and similar hosts, so no booking page was opened or screenshotted. Everything below comes from web-search result snippets, so **every specific is "from search, unverified"** unless marked otherwise. A few UI observations are marked *(general product knowledge, not verified here)*: confirm those on the live page before copying them.

Where search found nothing (for example the typefaces of EMP, Atomix, SingleThread, Tock, Resy or OpenTable), this file says so rather than guessing. Next step: open these pages in a real browser and screenshot each booking flow at phone width.

The current app was checked against `docs/screenshots/02-book-step1-where-when.png` and `05-book-step3-policy-and-card.png`.

---

## 1. Platforms

### Tock (exploretock.com)
- **Origin explains the shape.** Nick Kokonas built ticketing for Next and Alinea. Guests pay the full meal in advance, often months ahead, and prices can vary by day ("You could say that Saturday is 'surge pricing' or you could say Tuesday is a discount"). The flow is shaped like buying a ticket to an evening, not like grabbing a free slot. Sources: https://en.wikipedia.org/wiki/Nick_Kokonas, https://d3.harvard.edu/platform-rctom/?p=5309, https://andrewzimmern.com/5-questions-nick-kokonas/
- **The experience is the unit of booking.** Guests choose a named *experience* (tasting menu, bar tasting, counter) before a slot, and each has its own page, e.g. `exploretock.com/atomixnyc/experience/554392/bar-tasting-menu-november`. Prices are shown per person (one example: "$150 per person"). Sources: https://www.exploretock.com/atomixnyc/, https://exploretock.com/join/experiences/
- **Policy as a feature, not a threat.** Tock's transfer tool lets the owner keep the booking and change the guest's name, or hand ownership to someone else (who has 24 hours to accept). Restaurants lean on it: SingleThread says payments can't be cancelled or rescheduled, but "a transfer of your reservation … will remain available via your Tock profile"; Noma says "You can always transfer your reservation to another person". The hard policy comes with a humane way out. Sources: https://tock.zendesk.com/hc/en-us/articles/360031260491-Transferring-a-Reservation, https://www.singlethreadfarms.com/bookings, https://noma.dk/reservations-at-the-new-noma/
- **Branding:** the booking page takes the venue's photos, logo and descriptions. Search found no evidence that typefaces can be customised. The embed opens as a modal over the restaurant's own site. Sources: https://exploretock.com/join/reservations/, https://wordpress.org/plugins/tock-widget/
- **Typeface / colour:** not found.
- *(general product knowledge, not verified here)*: a month calendar where unavailable dates are visibly disabled, plus a party-size control above it. Buying runs as a checkout with a short hold on the selected slot. Search did not confirm Tock's hold length. Comparable platforms hold for 5 min (ResDiary, whose hold message can't be customised), 10 min (Moshtix) and 15 min by default (Bookwhen). Sources: https://help-resdiary.theaccessgroup.com/en/articles/14853134-table-hold-to-secure-your-online-bookings, https://support.bookwhen.com/en/articles/2661819-checkout-reservation-periods

### Resy
- **Identity:** a refresh by the NYC studio High Tide, centred on "a modified version of their original box logo and a custom set of illustrations by Jean Jullien", described as playful and celebratory, with red in the palette. Typeface not found. Sources: https://hightidenyc.com/work/resy, https://the-brandidentity.com/project/resy-high-tide
- **Lesson:** a commissioned illustrator gave a booking utility a human hand. The illustrations, not the UI chrome, carry the personality.
- **Notify:** a bell-icon alternative to booking that sits beneath the calendar. The guest picks a time *range*, and alerts come by push and email. A Priority Notify tier exists, and Resy Select prime-time slots are shown "in gold". In one App Store review, tapping an alert sometimes lands on the home page with no explanation of whether the table is gone. That dead end is worth avoiding in our waitlist. Sources: https://helpdesk.resy.com/what-is-notify-and-how-does-it-work-BJrJzPQLu, https://blog.resy.com/2021/09/notify/, https://blog.resy.com/?p=9774, https://apps.apple.com/us/app/resy/id866163372
- **Seating labels:** operators expose table types (Dining Room, Bar, Patio, Chef's Counter) during booking. Time Out found the labels confusing at some venues: "main dining room" and "dining room" were the same room. Lesson: name seats in the guest's words, one name per place. Sources: https://www.timeout.com/newyork/news/let-me-tell-youconfusing-reservation-options-arent-only-in-your-head-110823, https://resy.com/resyos/features/on-premise

### SevenRooms
- **The widget is a sales channel.** "Upgrades" add prepaid extras inside the booking flow: welcome drinks, premium tables, personalised cakes. There is a separate Events widget. Sources: https://sevenrooms.com/blog/drive-revenue-online-payments/, https://sevenrooms.com/newcustomer/marketing/
- **Branding:** sold as a "direct, branded reservation widget" (Sushi Samba is the cited example). A 2025 brand refresh of SevenRooms' own look is "rolling out to the reservation widget". Search did not surface the exact font and colour controls. Sources: https://sevenrooms.com/en/blog/how-to-establish-a-unique-restaurant-identity/, https://sevenrooms.com/blog/2025-brand-refresh/
- Sushi Noz (NYC) now books through SevenRooms, routed from its own site and Instagram bio. Source: https://www.opentable.com.au/r/sushi-noz-new-york
- **Lesson for us:** at most one add-on moment (for example a wine pairing or a celebration note) placed *after* the slot is chosen. Never a carousel of extras.

### OpenTable
- The last full rebrand was in 2015: a red circle mark and "The table is just the start". Search found no named typeface. Sources: https://press.opentable.co.uk/opentable-unveils-rebrand-to-deepen-connection-with-diners-and-restaurants/, https://www.designweek.co.uk/issues/2-8-march-2015-2/open-table-rebrand-shows-openness-and-reliability/
- Changes in 2025 were features, not a visual redesign: a generative-AI "Concierge", a loyalty hub, private-dining instant booking and an Uber tie-in. Sources: https://www.pymnts.com/restaurant-technology/2025/opentable-debuts-ai-powered-concierge-for-diners/, https://tools.prnewswire.com/en-us/live/20813/release/20251027EN07640
- "Seating Options" (2018) lets diners pick a seat type. Source: https://ir.bookingholdings.com/news/news-details/2018/OpenTable-Lets-Diners-Book-Their-Favorite-Seat-in-the-House-08-08-2018/default.aspx
- **Lesson:** OpenTable is the *marketplace* register (red time chips, points, listings). Copying it makes a single restaurant look like a listing, which is the opposite of what we want.

### TableCheck / Japanese counter restaurants
- Counter seats are framed as scarce, ticketed inventory ("Counter Omakase · 8 seats across two seatings"). Lunch and dinner are separated, with counter and table listed under each. Cancellation fees are listed **by timing** in a small table. Lead-time rules are stated plainly ("booking open 60 days out"). Sources: https://www.tablecheck.com/en/shops/aoyamatakano/reserve, https://www.tablecheck.com/en/shops/kappo-atona/reserve, https://tablecheck.com/en/blog/tablecheck-guide-omakase-dining-in-japan/

---

## 2. Restaurants

| Restaurant | What search found (all unverified) | Transferable idea |
|---|---|---|
| **Noma** (Copenhagen) | A custom typeface and full identity (imagery, interiors, menu cards) by Kontrapunkt. The MD credits them with "our very own font". Reservations page speaks in **seasons and release dates** ("Reservations for August 5 – October 31 will be released on June 24 6pm CEST"). A "shared table" option sits in the booking dropdown (no under-12s). Policy covers transfers, plus a resale clause: no resale above face value. Early access through the newsletter. Described as having minimal nav, poetic and sparse. https://www-kontrapunkt-com.netlify.app/work/noma (mirror), https://creativecircle.dk/arbejder/noma-typeface/, https://www.noma.dk/reservations, https://noma.dk/nomas-new-shared-table/ | Dates as editorial announcements. Policy in first person plural ("It is our policy…"). One owned typeface carries everything. |
| **SingleThread** (Healdsburg) | "Your reservation is only confirmed with a prepayment in full." Transfer offered instead of refunds. Release at "9AM PST on the 1st of each month". Waitlists for both dining and inn. https://www.singlethreadfarms.com/bookings | Say the release rhythm out loud. Put the no-refund line right beside the kind alternative. |
| **Eleven Madison Park** | FAQ: "all sales are final and non-refundable… We do not offer cancellation or rescheduling options." No gratuity included. Allied Works' 2017 interior took cues from 1930s Art Deco and Madison Square Park leaves. Web typeface: not found. https://www.elevenmadisonpark.com/faq, https://alliedworks.com/news/Eleven-Madison-Park-Opens-in-NYC | Short, unhedged sentences on money. Visual motifs from the room and the neighbourhood, not from a UI kit. |
| **Atomix** (NYC) | No menu. Each course comes with an illustrated, wallet-size **card** covering the dish's roots, ingredients and the **ceramicist** of the vessel. Guests leave with a packet of cards and a staff note. Guests choose their own chopsticks. Interiors by Studio Writers (Seoul; James Beard design award). Books on Tock, with separate bar-tasting experiences. https://www.timeout.com/newyork/restaurants/atomix, https://joinpearl.co/blogs/atomix-nyc-autumn-tasting-menu-review, https://www.restaurant-hospitality.com/node/41926 | **The confirmation is a keepsake card**, not a receipt. Small credits and provenance details = craft. |
| **Kasama** (Chicago) | Identity (per a DesignRush case study by Lauren Richards): a sun-inspired symbol, a **muted gold and charcoal** palette, restrained type, built around the shift from daytime café to evening dining. Platform and prices vary by source ($245–$325 tasting menu, 45–60-day window). https://www.designrush.com/best-designs/logo/kasama-logo-design, https://www.kasamachicago.com/reservations | **Time of day as a design axis**: the system shifts from day to evening. |
| **n/naka** (LA) | Tock releases on **Sundays at 10am PST**. Booking is confirmed by the restaurant reaching out two days before, or the table is cancelled. Some events take a $100 pp deposit. Not on OpenTable. https://www.exploretock.com/n-naka/, https://www.timeout.com/los-angeles/restaurants/naka | A **personal reconfirmation** two days out is part of the hospitality, not just a no-show tool. |
| **Benu** (SF) | Tock; slots released daily at 10:00, 30 days ahead; "strict cancellation policy". Private dining up to a year ahead. Dinner only, about 3 hours. https://www.opentable.com/r/benu-san-francisco | State the length of the evening (about 3 hours) up front. |
| **Den** (Tokyo) | Reportedly **phone-only**: the line opens at 10:00 JST, with bookings up to 2 months ahead. Menu price set "by the ingredients". https://tablejourney.com/japan/tokyo/fine-dining/den/, https://autoreserve.com/en/restaurants/c1KryxGbL2DCbkZszbXB | Even a web flow can keep a human channel visible ("Or call us"). |
| **Sushi Noz** (NYC) | SevenRooms; a second room with a **tamo ash** counter for 6. Chef-specific seatings at 6:00 and 9:00. Reservations email shown. https://www.opentable.com.au/r/sushi-noz-new-york | Name the material and the seat count. Fixed seatings, not 15-minute grids. |
| **Odette** (Singapore) | National Gallery redirects to Odette's own site to book. Lunch 12–1:15, dinner 6:30–8. https://nationalgallery.sg/sg/en/visit/dine-shop/odette.html | Seating windows, not every quarter hour. |
| **Frantzén** (Stockholm) | Site: "dark tones, immersive imagery, and a sense of theater", "careful typography and plenty of whitespace". 23 seats. https://siiimple.com/frantzen, https://indagare.com/restaurant/frantzen | A dark, theatrical palette is valid for evening service. Our dark mode can be the *primary* evening look. |
| **Alinea** | Pioneered prepaid tickets and day-based pricing (see Tock). The Alinea typeface found in search belongs to a *different* Alinea (a Danish publisher, Kontrapunkt); do not cite it. | Prepayment is honest about value. |

Other sites named in roundups (unverified): Atelier Crenn ("more like an immersive gallery… minimal navigation"), Bastible (light background, black type, generous space), Quince ("huge white space with soft typography"), Fiola ("a single tasteful serif heading family separates upscale from upmarket"). Sources: https://inkbotdesign.com/restaurant-website/, https://www.wix.com/explore/websites/site/bastible, https://www.webflow.com/blog/create-restaurant-website

## 3. Hospitality brands and type in use

- **Aman:** a brand evolution by Colville Walker (typography, layout, colour, materials). The Inviqa website case study cites "classical proportions and new typography to strip out clutter" and a modular system. Typeface not named. https://creativepool.com/colville-walker/projects/aman-brand-identity-evolution-for-aman, https://inviqa.com/case-studies/aman
- **Ace Hotel:** the in-house agency Atelier Ace worked with rehabstudio on a site per property and a **custom booking interface**. Typeface not found. https://lbbonline.com/news/rehabstudio-checks-into-ace-hotel
- **Type actually in use** (Fonts In Use / maxibestof):
  - Cento (LA restaurant): **Romie** for the brand, **Aktiv Grotesk** on the web. https://fontsinuse.com/uses/54032/cento-restaurant
  - Establishment 203: **Romie Bold + Founders Grotesk**. https://www.fontsinuse.com/uses/57204/establishment-203
  - Little Pearl (DC): **Halyard Text + Halyard Micro**. https://www.fontsinuse.com/uses/31454/little-pearl-restaurant-website
  - Raffles: **Canela + Akzidenz Grotesk**. https://maxibestof.one/websites/81625-raffles-hotels-and-resorts
  - The recurring pattern is one characterful serif for display and a quiet grotesk for UI. Fonts In Use also has a "reservations" tag worth browsing: https://fontsinuse.com/tags/16750/reservations
- **Galleries to browse by hand** (not fetchable here): the Awwwards Restaurant & Hotel category (e.g. Jamavar, Galvin "seamless booking", The Cult "bookings"), https://www.awwwards.com/sites/jamavar-restaurants, https://www.awwwards.com/inspiration/bookings-the-cult-japanese-restaurant; Siteinspire and Land-book restaurant/hotel tags; Godly (nothing surfaced in search).

## 4. Why the current app reads as "AI"

Checked against the current screenshots (02 and 05) and the commentary at https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p, https://superdesign.dev/blog/why-ai-design-looks-generic and https://uxdesign.cc/ai-design-isnt-ugly-it-s-fluent-and-that-s-the-problem-131b2f4eb78c.

- **Indigo accent.** `#3B4BC8` sits next to Tailwind's indigo-500/600, which commentators name as *the* AI-default accent. On a full-width filled "Continue" bar it reads as SaaS.
- **System sans for everything.** Model output leans on Inter and system fonts, and here the 34 px bold system-font heading "Choose a date and time" is a form title, not a restaurant speaking.
- **Grey rounded boxes everywhere.** The guest stepper, the date chips, the time chips, the policy checkbox and the card panel all use the same light-grey fill and the same radius. Uniform softness is the "fluent but interchangeable" tell.
- **Wizard copy.** "Step 1 of 3" and "Choose a date and time" are generic. Fine-dining sites speak in seasons, seatings and evenings.
- **15-minute time grid** (8:15, 8:30, 8:45). That is bistro and marketplace logic. Tasting rooms sell *seatings* (Noz: 6:00 and 9:00; Odette: windows).
- **Policy as a wall of bold text plus a checkbox.** Fine-dining houses state the rule in one plain sentence and pair it with the kind alternative (transfer).
- **No sense of place.** No room, no material, no seat count, no chef, no season, no photograph slot. Everything could be any restaurant.
- **The demo chrome is loud** ("Demo", "Test mode" dashed pills, a demo banner). Keep it, but make it quieter than the content.

---

## 5. Transferable moves (premium and human)

1. **Book an evening, not a slot.** Lead with the experience (name, length, price per person, seat count), then the date, then the seating. This is Tock's model.
2. **Sell seatings, not a 15-minute grid.** Show two or three named seatings ("Early seating 5:30", "Late seating 8:45") when the venue runs fixed turns. Keep the grid only for venues that need it.
3. **Name the seat in the guest's words, once.** "Counter — 8 seats, facing the kitchen" or "Dining room". Never two names for one room (the Resy problem).
4. **State the length of the evening** ("About three hours") beside the time. Benu and the 2–4 h turns make this the honest headline.
5. **One owned display face with a quiet UI grotesk.** Use a characterful serif or semi-serif (in the Canela, Romie or GT Sectra class, licensed or a free equivalent) only for the venue name, the date line and the confirmation, with a restrained sans (Halyard, Founders, Aktiv-like) for controls. Noma and Kontrapunkt show how far a single typeface can carry an identity. Keep it to one display weight.
6. **Retire the indigo; take colour from the room.** Use near-black ink on warm paper (off-white, not `#FFF`) and one muted material accent (Kasama's gold and charcoal; ash, clay or brass). Accent on the selected state and the main action text, not as a big filled slab.
7. **Make evening mode first-class.** Frantzén's "dark tones… theater". Consider defaulting the guest flow to a dark, warm palette after 5pm local or for dinner-only venues.
8. **Show date availability as announcements.** "January opens Sunday, December 1 at 10:00." Noma, SingleThread and n/naka make the release itself an event. Show the next release date when the calendar is full.
9. **Calendar with honest scarcity.** Available dates are clear and the rest are quiet (not struck through or greyed into noise). For a full night: "Fully committed — join the list for this night." No fake urgency counters.
10. **Policy in one sentence, in the house voice, followed by the kind alternative.** For example: "We hold your table with a card. If plans change, cancel by Thursday 6pm at no charge — or pass the reservation to a friend." Put the exact amount in a quiet line beneath, not in bold paragraphs. (The SingleThread and Noma pattern.)
11. **Transfer as a first-class action** in Manage reservation: "Pass this reservation to someone" (Tock's change guest / change owner). It turns a strict policy into hospitality.
12. **Timing table for fees.** When fees vary by timing, use a two-row table ("More than 48 hours: no charge / Within 48 hours: $X per guest"). This is TableCheck's pattern and reads faster than prose.
13. **A held-table moment, done calmly.** If we hold inventory during details and card entry, say so quietly ("We're holding 8:45 for you") with a small time-remaining text. No red countdown. Pick the length deliberately (5–15 min is the industry range).
14. **A single, optional "occasion" question**, done well. "Is this for something?" offers a birthday / anniversary / first visit choice and a free-text note. This is the human version of SevenRooms Upgrades; no upsell carousel.
15. **Allergies asked like a kitchen would.** "Anything the kitchen should know?" with a reassurance about lead time. n/naka builds the menu around restrictions, Osechi nights excepted.
16. **The confirmation as a keepsake card** (the Atomix move). Show a centred card with the venue wordmark slot, the date set large in the display face, the seating, the party, the length, the address and one human line ("We'll call two days before to confirm"). It should be screenshot-worthy, with Add to Calendar and directions below.
17. **Personal reconfirmation step.** "We'll text you on Wednesday to confirm" (n/naka). Make it a visible promise on the confirmation and in the manage page.
18. **Waitlist that never dead-ends.** When a table opens, the link lands on the held slot with a clear state: held, claimed or expired with next steps. That fixes the Resy Notify complaint. Let the guest give a time *range*.
19. **Provenance details as texture.** Seat count, counter material, the season's name, the chef's sign-off. One or two real facts per screen, supplied by the owner and never invented. Leave empty slots in the CMS rather than placeholder poetry.
20. **A wordmark slot and a photograph slot, art-directed.** Use a single full-bleed or tall image area per venue (the room at service, or the counter), with a documented crop, warm grade and no stock food. Until assets exist, use a typographic placeholder, not a gradient.
21. **Keep a human channel visible.** "Prefer to call? (212) …" and an email in the footer of every step (Den, Noz). Small, but it says a person is there.
22. **Fewer boxes, more rules and space.** Replace grey filled panels with hairline dividers and generous vertical rhythm (Bastible, Quince). Reserve fills for the selected state.
23. **Summary as a sentence.** "Friday 12 December · Counter · 2 guests · 8:45" in the display face, persistent at the top of later steps, each part tappable to edit (the bus-ticket case-study pattern, https://medium.com/@harshgopal/revamping-the-ticket-booking-flow-to-increase-user-adoption-a-ux-case-study-eb310279c44d).
24. **Motion that mirrors service.** Use slow, short fades (~200–300 ms, ease-out) between steps and a gentle settle when the confirmation card appears. No bouncy springs, confetti or shimmer skeletons. Respect `prefers-reduced-motion`.
25. **Microcopy in first-person plural, present tense, short.** "We'll hold the counter for you." "We look forward to cooking for you." Use the house's own words from the owner once supplied. Avoid exclamation marks and invented poetry.

## 6. What makes a booking flow feel generic or AI-made

1. A Tailwind indigo or violet accent, especially as full-width filled buttons and selected chips.
2. Inter or system sans for every level, with bold 34 px form titles ("Choose a date and time").
3. Every element in the same light-grey rounded container with one radius; cards inside cards.
4. "Step 1 of 3" wizard chrome and generic verbs (Continue, Submit, Reserve table) with no venue voice.
5. A 15-minute time grid for a 30-seat tasting room.
6. Policy as stacked bold paragraphs plus an "I agree" checkbox, with the amount repeated three times.
7. Decorative accent hairlines under headings and dashed "badge" pills.
8. Gradients or blurred blobs standing in for missing photography; stock food imagery.
9. Invented specifics or literary filler ("an intimate journey through the seasons") not supplied by the owner. See `.claude/skills/design-taste-frontend/references/copy-tells.md`.
10. Emoji or icon-per-row decoration (checkmark circles before every line), and arrows after every link.
11. Fake urgency ("Only 2 tables left!", red countdowns). Premium houses state release dates instead.
12. A confirmation that is a receipt (green check, "Success!") rather than a card worth keeping.
13. Upsell carousels and promo banners inside the flow (the marketplace register).
14. Identical spacing everywhere. No rhythm between a dense controls area and an airy editorial moment.
15. Bouncy, uniform micro-animations on every tap, and skeleton shimmer for data that loads instantly.

## 7. Open items to verify in a real browser

- Tock: hold length, calendar visuals, how prepaid vs deposit is labelled at checkout, the typefaces.
- Resy widget: slot grouping by seating type; the typeface.
- SevenRooms widget: the font and colour controls (Help Center "Reservation Widget Settings").
- Noma, EMP, SingleThread, Atomix, Kasama: screenshot each booking page at 390 px; record the web fonts from devtools.
- The Awwwards / Siteinspire / Land-book / Godly restaurant and hotel categories: pick 5 references and pin them in `docs/design/comps/`.
