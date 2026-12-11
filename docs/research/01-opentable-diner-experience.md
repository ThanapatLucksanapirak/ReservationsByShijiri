# 01 — OpenTable: The Diner-Facing Experience

*Research date: 2026-12-11. Scope: what a **diner** sees and does on OpenTable.com, the OpenTable app, the restaurant-website booking widget, and Reserve with Google. Restaurant-side (GuestCenter) features appear only where they shape what the diner sees.*

> **About the sources:** Direct page fetches to opentable.com, tastingtable.com, inquirer.com and similar hosts were **blocked by this session's network proxy**. Everything below comes from web-search result snippets, which quote OpenTable's terms, blog, press and marketing pages, Google help pages, news coverage, and review sites. Details marked **(unverified)** come from the researcher's general knowledge of the product, not from a source found here. Check them against a live booking before treating them as spec.

---

## 1. Summary

- **The core flow is short and well established:** party size, date, time, a grid of available time "chips", optional seating type, contact details plus occasion and special request, then confirm. Accounts are **optional** for a standard reservation. You need one for payment features such as deposits, prepaid experiences and card holds.
- **Seating Options (2018):** the restaurant tags tables as *Standard / Bar / High-top / Outdoor / Counter*, and the diner chooses among them as a separate bookable inventory. Most restaurants still say a note asking for bar or patio "does not guarantee" it, which confuses diners.
- **Policy-driven monetization:** each restaurant sets its own cancellation policy, card hold, deposit or prepayment. OpenTable may place a temporary authorization on the card. If you don't cancel at least **30 minutes** before, you can be marked a no-show, and **four no-shows in 12 months suspend the account**. In January 2026 a reported **2% service fee** began applying to some transactions, including no-show fees, which the restaurant can absorb or pass on.
- **Filling sold-out slots:** "**Notify Me**" (availability alerts) sends a push or email when a matching slot opens. A paid "Priority Notify" tier has been reported. OpenTable also has a **remote waitlist** for walk-in queues, but it is mainly a restaurant product surfaced in the widget. Google's own **"Join waitlist"** in Maps/Search is the more visible diner path.
- **After the meal:** **verified-diner-only reviews** (Overall plus Food / Service / Ambience, with Value used in awards), and loyalty points, relaunched in Oct 2025 as **"OpenTable Regulars"** (100 pts per completed reservation, up to 1,000 on select slots, redeemable toward checks in the US).
- **Newer layers:** two-way **direct messaging** with the restaurant, an **AI Concierge** (July 2025, Q&A about menus and restaurants inside the app and site), and integrations with Google Maps/Search/Gemini, ChatGPT, Copilot and Perplexity.
- **Top pain points:** phantom or limited availability ("app says full, phone says open"), card holds and no-show fees, SMS "reply to confirm" messages that some carriers billed at premium rates, failed phone verification codes, CAPTCHA loops, weak customer support, and devalued points. Trustpilot averages about 1.5/5, while Capterra reviewers praise ease of booking.

---

## 2. Feature inventory

### 2.1 Discovery & entry points
- **OpenTable.com / app search**: find restaurants by location, date, time and party size. Results show available time chips inline.
- **Restaurant profile page**: photos, menu, price band, cuisine, reviews, an AI review summary (seen on some pages), and the booking module.
- **Filters**: cuisine, price, neighborhood, and **seating type** (bar, outdoor, etc.).
- **Restaurant-website widget**: an embeddable booking module (button, tall, wide or standard formats are believed to exist **(unverified)**) that runs the same flow inside the restaurant's site.
- **Reserve with Google**: "Find a table" / "Reserve a table" in Google Maps and Search, fulfilled by OpenTable (US listing must participate). Changes and cancellations go through links in the OpenTable confirmation email.
- **AI / third-party agents**: OpenTable Concierge (in-app and web, July 2025), Gemini, ChatGPT, Copilot and Perplexity integrations; voice-AI partners for phone bookings.
- **Editorial lists**: Diners' Choice, Top 100, and "best outdoor dining" lists, built from verified reviews.

### 2.2 Booking flow
- **Party size selector**: dropdown, typically 1–20; larger parties are pushed to "contact restaurant" or a private-dining or large-party path **(unverified exact limit, set by restaurant)**.
- **Date picker**: calendar limited by the restaurant's booking window (how far ahead it accepts bookings).
- **Time selector**: the diner picks a target time and sees a row of nearby available slots (about ±1–2.5 h) as tappable chips **(unverified exact window)**.
- **Alternate suggestions**: if the requested time is full, nearby times or other dates are shown, along with similar nearby restaurants on OpenTable.com (not in the restaurant's own widget) **(unverified)**.
- **Seating Options**: Standard / Bar / High-top / Outdoor / Counter shown as distinct choices when the restaurant has tagged tables, each with its own availability.
- **Experiences in the flow**: tasting menus or events can appear as alternative slot types next to the standard reservation.
- **Slot hold / countdown**: after picking a slot, the table is held for a few minutes while the diner completes details **(unverified)**.
- **Details form**: first and last name, phone, email (pre-filled if signed in); **Occasion** dropdown (Birthday, Anniversary, Date night, Business meal, Celebration, etc.); **Special request** free text; marketing opt-ins for the restaurant and OpenTable.
- **Dietary / allergy notes**: there is no confirmed structured diner-side field. Diners use the special-request box or direct messaging. OpenTable's privacy policy treats allergy or dietary data as *sensitive personal information* and says it is not used for marketing. Restaurants store it on the guest profile.
- **Restaurant-defined questions / policy text**: the restaurant can display a booking message, for example "patio is first-come-first-served" or "parties of 6+ have an 18% gratuity" **(partially verified via restaurant listings)**.
- **Credit card step (conditional)**: shown only when the restaurant requires a card hold, deposit or prepayment for that slot, party size or date.

### 2.3 Identity, account & verification
- **Guest booking without an account**: allowed by the Terms ("may (but are not required to) create an account"). An account is **required for Payment Services**.
- **Account sign-in**: email or phone with a one-time code (passwordless). Social sign-in such as Apple or Google is believed to exist **(unverified)**.
- **Phone verification via SMS code**: reviews report codes not arriving or being rejected, which blocks booking.
- **Bot protection**: CAPTCHAs during booking. One review reported more than 7 puzzles before giving up.
- **Saved profile**: contact info, saved cards, dining history, favorites/saved restaurants, notification preferences **(unverified for full list)**.

### 2.4 Confirmation & reminders
- **Instant on-screen confirmation**: shows restaurant, date and time, party, and the policy recap, with **Add to calendar**, **Modify** and **Cancel** next to the reservation details.
- **Confirmation email**: includes Change and Cancel links that work without logging in (the documented path for Google-originated bookings).
- **Reminders**: by email, SMS and in-app. Restaurants can **customize content and timing**. A common pattern is a text the day before **(timing reported in reviews)**.
- **"Confirm your reservation"**: the diner confirms from the reminder email or text, either with a button or by replying "1". Reply-to-confirm texts caused complaints about premium SMS charges in the UK. OpenTable says it doesn't charge and that carrier rates may apply.
- **Direct messaging**: two-way thread with the restaurant tied to the reservation. Used for requests, dietary info, questions, running late, and modify or cancel.

### 2.5 Modify / cancel
- **Modify**: from the reservation details, choose Modify, change date, time or party size, then "Find a new table", pick a slot and complete. Close-in changes are subject to policy.
- **Cancel**: Cancel, then a confirm dialog, then a cancellation confirmation email.
- **No-show threshold**: per the Terms, not cancelling at least **30 minutes** before means you may be marked a no-show, and OpenTable makes the final call.
- **Four-strike rule**: **4 no-shows in 12 months suspends the account** (widely reported; long-standing).
- **Restaurant-specific cancellation policy**: shown at booking. The diner is bound by the policy displayed at booking time. Typical windows are 24–48 h for refunds or fee waivers.
- **Card hold**: a temporary authorization to verify the card, typically released within a few days. A fee is charged only on a no-show or late cancellation.
- **Deposits**: either applied to the check or refunded when you dine.
- **Service fee (2026)**: a reported 2% fee on some transactions, including no-show fees, which the restaurant can pass on to the diner.
- **Known bug class**: one review says an app cancellation didn't reach the restaurant (anecdotal).

### 2.6 Experiences, events, large parties, private dining
- **Experiences**: restaurant-created offerings (tasting menus, holiday menus, classes, wine dinners). Two kinds:
  - *Table-assigned*: tied to shifts and table inventory.
  - *Ticketed*: not tied to tables, and can be held off-site.
  Payment can be **prepaid**, a deposit, or **pay at restaurant**. Each experience has its own booking policy and T&Cs.
- **Ticket refund default**: "except as otherwise stated, all tickets are non-refundable and non-cancelable." Refund questions go to the restaurant.
- **Large parties (restaurant-chosen mode)**:
  - *Instant Book*: the diner books immediately with a card deposit.
  - *Request to Book*: the card is held while the restaurant reviews and approves. On approval the guest signs and pays the deposit in one step and it becomes a reservation.
  - *Custom Inquiry*: for complex events.
- **Private dining page (paid add-on, about $129/mo)**: photos, menus, policies, and a custom inquiry form. OpenTable says private-dining inquiries through the platform more than doubled in the past year.
- Many restaurants still route large parties to their own forms (Google Forms, Jotform, Tripleseat) or email.

### 2.7 Sold-out slots / waitlist
- **Notify Me / Availability Alerts**: on a restaurant with no matching slot, tap "Notify Me" and set date, time window and party size. You get an alert when a slot opens, and more alerts if someone else grabs it first.
- **Priority Notify Me**: a reported paid-tier feature that alerts subscribers ahead of others (details and pricing unverified).
- **Online / remote waitlist (walk-in queue)**: restaurants can let guests join the same-day waitlist remotely from OpenTable or the restaurant website. Remote guests land on the same list as in-house guests, and the restaurant can pause online joining or choose when it's offered. On the diner side you get SMS updates and a "your table is ready" text **(unverified detail)**.
- **Google "Join waitlist"**: in the Maps/Search knowledge panel. The diner enters a phone number, then sees the **current wait time and number of parties ahead**. This works through Google's waitlist partner API, so any booking system can integrate it.

### 2.8 Post-dining
- **Review request**: email or push after a seated (completed) reservation. **Only verified diners** can review.
- **Rating dimensions**: Overall, plus Food, Service and Ambience (1–5 stars); **Value** is also used in Diners' Choice. Optional tags (for example "Good for groups", "Romantic") and a noise level appear on some profiles **(unverified as a structured field)**. Free-text review and **photo upload** **(photos unverified)**.
- **Restaurant public replies** to reviews **(unverified)**.
- **AI review summary** on some restaurant pages.
- **Loyalty, "OpenTable Regulars" (Oct 2025)**: free, 100 pts per completed reservation, up to 1,000 on select ones, and a loyalty hub in the app and web. Points can go toward experiences, and in the US toward the check. Status tiers with "enhanced benefits". Points only accrue for bookings made directly through OpenTable.
- **Receipts / pay-at-table**: OpenTable has offered "Pay with OpenTable" in the app at some restaurants **(unverified current status)**. For prepaid experiences, a receipt or confirmation is emailed.
- **Visa Dining Collection and similar card-perk programs**: exclusive tables and experiences for cardholders.

### 2.9 Platform, accessibility, language, time zone
- **Accessibility**: the US accessibility statement claims alignment with **WCAG 2.2 Level AA**, full keyboard operation without keyboard traps, and accessibility testing built into QA. A UK statement is dated June 2025.
- **Language and locale**: country-specific domains (.com, .co.uk, .ca with English and French, .de, .jp, .com.mx, .ae, etc.) and a `?lang=` parameter exist. Exact language list not verified.
- **Time zones**: times are always shown in the **restaurant's local time** **(unverified but standard)**. Calendar invites carry the correct zone.
- **Channels**: iOS and Android apps, web, the widget, Google, and AI assistants.

---

## 3. Notable UX details worth copying (or avoiding)

1. **Time chips, not a free-form time field.** The diner picks an approximate time and immediately sees about five real bookable slots. One tap moves straight to details, so there are no dead ends.
2. **Seating type as distinct inventory, not a note.** Bar, patio and high-top are bookable only if a table of that type is free. This avoids the "I asked for patio and didn't get it" complaint. Restaurants that also say "notes don't guarantee seating" show the confusion when both mechanisms exist.
3. **Policy shown at the point of commitment.** The cancellation or no-show policy and the card requirement appear on the details step before confirming, and are repeated in the confirmation. Legally, the diner is bound by the policy *as displayed at booking*, so snapshot the policy text on each reservation.
4. **Magic-link manage-booking.** The confirmation email lets diners change or cancel without logging in. This is critical for guest checkout and Google-originated bookings.
5. **Reminder with one-tap confirm.** Reduces no-shows, but **avoid "reply 1 by SMS"**. Use a link or button: it avoids carrier billing issues and is easier to track.
6. **Occasion dropdown plus special-request box.** A structured occasion lets staff prepare (dessert candle, etc.). Free text covers everything else. Dietary information goes in free text on OpenTable; this is an opportunity to structure it.
7. **Two-way messaging tied to the reservation** cuts phone calls ("running 10 minutes late", "can we add one more").
8. **Notify Me** turns a "sold out" dead end into a lead, and fills late cancellations.
9. **Large-party "Request to Book"** with a card hold, then approval, then deposit, handles bookings the restaurant wants to vet without forcing a phone call.
10. **Google waitlist shows position and ETA** (parties ahead plus minutes). Diners value transparency more than a precise number.

---

## 4. Pain points & opportunities

| Pain point (diner) | Evidence | Opportunity for a single-restaurant system |
|---|---|---|
| "Online says full, phone says open" / slots disappear at checkout | Capterra and Trustpilot reviews | Put **100% of inventory online** (or label held-back tables clearly); short slot holds with a visible countdown; show "Call us for parties of X+" honestly |
| Card holds and no-show fees feel punitive; disputes and chargebacks | Terms, news, owner quotes | Use holds only for peak slots and large parties; explain in plain language; **send a free-cancellation-window reminder** before the cutoff; one-tap cancel |
| New 2% platform fee passed to diners | Inquirer (Jan 2026) | Owning the system removes the middleman fee, which is a selling point to put in copy |
| SMS "reply to confirm" billed at premium rates | Trustpilot (UK) | Confirm through a link; standard-rate transactional SMS only; easy STOP handling |
| Verification codes fail, CAPTCHA loops | Trustpilot | Guest checkout with **no mandatory account**; verify phone only when needed (e.g., waitlist or high-risk slot); invisible bot protection |
| Booking feels long-winded, too many personal questions | Trustpilot | Minimal form: name, phone, email, party, time. Everything else optional and progressive |
| Cancellation in app didn't reach restaurant | App Store review | Single source of truth; send a cancellation confirmation to both diner and staff |
| Weak support, account lockouts | Trustpilot, Smart Customer | Direct line to the restaurant itself; the guest talks to the people who can fix it |
| Points devalued, rewards only for platform bookings | Trustpilot; Regulars terms | Simple house loyalty (visit count leading to a perk) or skip it; reward direct bookings |
| Patio/bar note "not guaranteed" | Restaurant listings | Book seating areas as real inventory, or show "first-come-first-served" before booking |
| Large-party requests leave OpenTable for email or forms | Restaurant listings | Built-in large-party request with an approval workflow and deposit |

**What diners love** (from reviews and coverage): speed (book in seconds, any hour), seeing real-time availability across times, easy modify and cancel, reminders, Notify Me for hard-to-get tables, trustworthy verified reviews, points (historically), and booking from Google Maps without installing anything.

---

## 5. Recommendation for a single-restaurant reservation + waitlist system

### Must-have
- **Booking widget on the restaurant's own site** (mobile-first; party, then date, then time chips, then details, then confirm). Also usable as a standalone link or QR code.
- **Guest checkout** (name, phone, email); no account required.
- **Time-chip availability** with nearby alternates when the requested time is full, plus a clear "call us" path for parties above the online maximum.
- **Occasion dropdown plus special-request text**, and a **structured dietary/allergy field** (checkboxes plus free text), which is an improvement on OpenTable.
- **Confirmation page plus email (and SMS)** with **Add to calendar (.ics plus Google link)** and a **magic link to modify or cancel**.
- **Reminder** (e.g., 24 h and/or same-day) with a **one-tap confirm or cancel link**; configurable timing.
- **Self-service modify and cancel**, with policy text shown before confirming and a snapshot stored per reservation.
- **Configurable cancellation policy** (cutoff hours), displayed at booking and in every message.
- **Same-day walk-in waitlist with remote join** (scan a QR code or use the website link), showing position and estimated wait, with a "table ready" SMS. This is the Yelp-style piece and pairs with the reservation book.
- **Restaurant-local time zone** handling everywhere, including .ics files.
- **Accessibility at WCAG 2.2 AA** (keyboard and screen-reader-friendly widget, large touch targets, sufficient contrast).

### Nice-to-have
- **Seating areas as bookable inventory** (Indoor / Bar / Patio / High-top). This is high value if the restaurant has a patio or bar.
- **Card hold / no-show fee** only for chosen dates, slots or party sizes (via Stripe or Square). **Deposits / prepaid experiences** for special events (tasting nights, holidays).
- **Notify-me / waitlist for a full reservation slot**, auto-texting the next person when a cancellation frees a slot (with a short claim window).
- **Large-party request-to-book** with staff approval and an optional deposit; a **private-event inquiry form**.
- **Two-way SMS / messaging** tied to a reservation ("running late").
- **Reserve with Google** (reservations and waitlist). Requires becoming or using a Google Actions Center partner, which is a significant integration and approval effort for one restaurant. Consider using a lightweight partner or deferring it.
- **Post-visit feedback email** (private rating to the owner, with an optional nudge to Google or Yelp for happy guests).
- **Multi-language widget** (start with English plus one language if the clientele warrants it).
- **Guest profile memory** (recognize a returning phone number, pre-fill details, show visit count to staff).

### Skip (for a single restaurant)
- Marketplace discovery, search, cross-restaurant recommendations, editorial lists.
- A **public review platform** (verified reviews only make sense at network scale; rely on Google and Yelp).
- **Platform-wide loyalty points**, priority-notify subscriptions, card-perk programs.
- **AI concierge / LLM chat** (low value for one menu; maybe later for FAQ).
- **Platform-level no-show strikes and account suspension** (the restaurant can simply flag guests internally).
- Native iOS/Android apps (a responsive web widget plus SMS is enough).

---

## 6. Sources

*(Fetching opentable.com and most news hosts directly was blocked by the network proxy; the following were consulted via search-result content.)*

**OpenTable (terms, blog, press, product pages)**
- OpenTable Terms of Use (account optional; card holds; 30-min no-show; payment services): https://www.opentable.com/c/?p=18768 , https://opentable.co.uk/c/?p=20722 , https://www.opentable.com/c/?p=18822
- Seating Options launch: https://www.opentable.com/blog/?p=64952 , https://ir.bookingholdings.com/news/news-details/2018/OpenTable-Lets-Diners-Book-Their-Favorite-Seat-in-the-House-08-08-2018/default.aspx , https://www.opentable.com/blog/dining-areas/ , https://thetakeout.com/opentable-now-lets-you-choose-seats-in-a-restaurant-1828255414
- Direct messaging: https://www.opentable.com/blog/?p=111606 , https://www.opentable.com/restaurant-solutions/products/features/direct-messaging/
- Notify Me / availability alerts: https://www.opentable.com/blog/?p=52458 , https://opentable.co.uk/blog/?p=15020 , https://apps.apple.com/app/id296581815
- Online waitlist (restaurant product): https://www.opentable.co.uk/restaurant-solutions/?p=22570 , https://www.opentable.com/restaurant-solutions/?p=178104
- Experiences: https://opentable.com/restaurant-solutions/products/features/experiences , https://opentable.co.uk/restaurant-solutions/resources/?p=4956
- Large parties / Request to Book / private dining: https://www.opentable.com/restaurant-solutions/?p=182135 , https://restaurant.opentable.ca/en/products/extras/private-dining/ , https://www.opentable.com/blog/?p=149911
- Deposits explained to diners: https://opentable.com.au/blog/?p=3586 , https://www.opentable.com/blog/?p=75012
- Reminders/confirmations (restaurant-configurable): https://www.opentable.ca/restaurant-solutions/en/?p=80406
- Loyalty "OpenTable Regulars": https://www.nasdaq.com/press-release/opentable-unveils-revamped-loyalty-program-opentable-regulars-featuring-new-savings , https://www.restaurantdive.com/news/Opentable-revamps-loyalty-program-reservations/803845/ , https://www.fsrmagazine.com/industry-news/opentable-launches-revamped-loyalty-program/
- AI Concierge: https://www.pymnts.com/restaurant-technology/2025/opentable-debuts-ai-powered-concierge-for-diners/ , https://www.restaurantonline.co.uk/Article/2026/07/22/opentable-expands-its-ai-dining-assistant-concierge/ , https://www.cityam.com/opentable-launches-ai-concierge-but-do-we-really-need-a-bot-to-book-dinner/
- Reviews / Diners' Choice: https://www.opentable.com/lists/top-100-us-2022 , https://www.opentable.co.uk/restaurant/profile/70288
- Privacy policy (dietary data as sensitive): https://www.opentable.com/legal/privacy-policy
- Accessibility statements: https://www.opentable.com/c/?p=31090 , https://www.opentable.co.uk/c/?p=26256
- "Top features diners love": https://opentable.com.au/restaurant-solutions/resources/top-features-diners-love/
- Ticketed experience refunds (Visa Dining terms): https://www.opentable.com/legal/terms-and-conditions/visa-dining-program?lang=en-US

**Google**
- Make OpenTable reservations in Google Maps: https://support.google.com/maps/answer/6039495
- Join the waitlist (Google): https://support.google.com/reserve/answer/9240445
- Google waitlist partner docs: https://developers.google.com/actions-center/verticals/reservations/waitlists/overview , https://developers.google.com/maps-booking/verticals/dining/guides/waitlist/waitlist-partner-guidelines
- Reserve with Google partners: https://www.google.com/maps/reserve/partners

**Widget embeds (third-party docs)**
- https://support.leadpages.com/hc/en-us/articles/360018792212--Classic-Builder-The-OpenTable-embed-widget
- https://support.b12.io/en/adding-opentable-to-your-b12-website
- https://jetpack.com/de/support/jetpack-blocks/opentable-block/
- https://learn.thryv.com/hc/en-us/articles/360027708952-Integrate-OpenTable-Reservations-with-your-Thryv-Website

**Modify/cancel walkthroughs (third-party)**
- https://www.docsie.io/tutorials/opentable/change-a-reservation/ , https://www.docsie.io/tutorials/opentable/cancel-a-reservation/

**News, fees, no-shows**
- https://www.inquirer.com/food/restaurants/opentable-service-fee-no-show-restaurant-reservation-20260114.html (2% service fee)
- https://www.tastingtable.com/1179757/the-opentable-reservation-penalty-youll-want-to-avoid (no-show penalty / 4 strikes)
- https://www.cbsnews.com/news/restaurant-reservation-fee-cancellation
- https://www.startribune.com/reservation-fees-restaurant-cancellation-fee-no-show-tock-open-table/601220037
- https://www.bookingholdings.com/press-releases/as-restaurants-recover-from-covid-19-no-shows-are-on-the-rise-opentable-announces-new-tool-that-empowers-restaurateurs-to-flag-negligent-diners/
- https://medium.com/@nickkokonas/fake-reservations-are-just-an-ot-appetizer-e5b143fb751a

**Diner reviews / complaints**
- Trustpilot: https://www.trustpilot.com/review/www.opentable.com?page=3 , https://www.trustpilot.com/review/www.opentable.com?page=6 , https://www.trustpilot.com/review/www.opentable.com?page=8 , https://ca.trustpilot.com/review/www.opentable.com?page=5
- Capterra: https://www.capterra.com/p/17313/OpenTable-for-Restaurants/reviews/?page=2
- Smart Customer: https://www.smartcustomer.com/reviews/opentable.com?page=7

*Gaps to close with a hands-on test booking: exact party-size max and time-chip window, slot-hold duration, default reminder timing, social sign-in options, photo uploads in reviews, current pay-at-table availability, and supported widget languages.*
