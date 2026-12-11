# 02 — OpenTable: Restaurant / Operator Side (GuestCenter, Host App)

> Research only, no code. Scope: what OpenTable gives the **restaurant** (GuestCenter web, the OpenTable for Restaurants iPad/iPhone host app, plans, payments, CRM, comms, reports, integrations), and what a single restaurant building its own reservation and waitlist system should copy, improve or skip.
>
> **Method and caveats.** This report is based on web search results gathered in December 2026. Direct page fetches failed because the session's network proxy blocked these hosts: opentable.ca, restaurant.eatapp.co, squareup.com and beancount.io. Everything here therefore comes from search-result summaries of the cited URLs. OpenTable's GuestCenter help center (the step-by-step admin docs) did not appear in any search. Its exact menu names, setting labels and limits are reconstructed from marketing pages, partner documentation (Square, Lightspeed, Hostie), press coverage and general product knowledge. **Statements marked "(unverified)" come from memory or inference, not from a cited source.** A large share of the pricing complaints come from competitors (Tock, SpotOn, Hostme, Eat App, SevenRooms), so they are biased.

---

## 1. Summary

- **What OpenTable is to an operator.** It does two jobs at once:
  1. A **table-management system (TMS)**: floor plan, shifts, pacing, host stand, waitlist and guest CRM.
  2. A **demand marketplace**: the OpenTable diner network, plus Google, Instagram and affiliates.

  Restaurants pay a monthly subscription. They also pay **per-cover fees on "network" bookings**, meaning diners who booked through OpenTable's own site or app or its affiliates.
- **Plans (US list prices quoted by third parties, 2025–26).**

  | Plan | Monthly fee | Per-cover fee |
  |---|---|---|
  | Basic | ~$149 | ~$1.50 per network cover; website covers also billed at ~$0.25/cover or a $49/mo flat fee |
  | Core | ~$299 | ~$1.00–1.25 per network cover |
  | Pro | ~$499 | ~$1.00–1.25 per network cover; adds marketing, automated tags, surveys and premium comms |

  Official US and UK pages say "contact us for pricing". Figures vary by country.
- **Operators' biggest complaints:**
  - Per-cover fees charged on guests who are already the restaurant's own regulars. Tock calls this "buying back your own customers".
  - Disputes over website-versus-network attribution.
  - Having to cancel no-shows manually to avoid being billed for them.
  - Overall cost.
  - Integration rough edges.
  - OpenTable owns the diner relationship. Diners see competing restaurants on OpenTable, and the "four strikes" account bans are applied by OpenTable, not the restaurant.
- **Operators' main praise.** Table management is strong. One reviewer wrote that "the table management controls are the best I've found". The booking flow is streamlined, and the network brings discovery.
- **What this means for a single-restaurant build.** The operational core (floor plan, shifts, pacing by party size, live host view, waitlist, CRM with tags and notes, card-hold no-show protection, automated SMS) is well understood and buildable. The marketplace is the part that cannot be copied, and it is also where the fees come from. A self-built system that keeps **direct bookings free and owned** while still connecting to **Reserve with Google** addresses the main pain point.

---

## 2. Feature inventory

### 2.1 Floor plan and table setup
- **Floor plan editor.** A drag-and-drop canvas of tables, with shapes, rotation, labels and multiple rooms or areas (e.g. Main, Patio, Bar). OpenTable markets this as a "live floor plan" ([OpenTable table management](https://www.opentable.co.uk/restaurant-solutions/?p=21562)). The editor details are (unverified).
- **Table attributes.** Each table has a name or number, min covers, max covers, an online-bookable flag and a table type. The min/max fields are (unverified) as named fields, but they are standard across TMS products ([Resy floor plan editor](https://helpdesk.resy.com/en_us/floor-plan-on-web-SyTdJuBp9), [Wisely](https://getwisely.zendesk.com/hc/en-us/articles/5026226736155)).
- **Table types.** Bar, counter, high-top and patio seats can be made reservable online as separate inventory ([OpenTable availability / table types](https://restaurant.opentable.com.au/products/features/availability-controls/)).
- **Combinable tables.** Predefined combinations (e.g. T4+T5 seats 6–8) count as inventory for larger parties. This is industry-standard ([Tock](https://tock.zendesk.com/hc/en-us/articles/15126385902612), [Libro](https://libroreserve.zendesk.com/hc/en-us/articles/32064244745755), [Oddle](https://help.oddle.me/en/articles/8914838-how-do-i-set-up-table-combinations)). OpenTable's implementation is (unverified).
- **Server sections.** Tables are grouped into colour-coded sections and assigned to servers for each shift, so covers can be balanced across servers ([OpenTable: live floor plan, server sections](https://www.opentable.co.uk/restaurant-solutions/?p=21562), [Wisely server sections](https://getwisely.zendesk.com/hc/en-us/articles/5026140161435-Server-Sections)).
- **Multiple floor plan layouts.** Different layouts per shift, such as brunch versus dinner or a patio-closed layout (unverified).

### 2.2 Shifts, availability and inventory controls
- **Shifts / service periods.** Named periods (Lunch, Dinner, Brunch) have days of week, start and end times, a slot interval (e.g. every 15 min) and effective dates. Different booking rules can apply to the beginning, middle and end of a shift ([OpenTable pacing/shift marketing](https://www.opentable.com/restaurant-solutions/?p=180210)).
- **Pacing.** Caps the covers and/or parties seated per time slot. **Automated pacing rules** adjust pacing when shift thresholds are hit ([OpenTable](https://www.opentable.com.au/restaurant-solutions/?p=74158)).
- **Turn times by party size.** Expected table duration depends on party size (e.g. 2-top = 90 min, 6-top = 150 min). Turn times can also be adjusted **within a shift by time period** ([OpenTable](https://www.opentable.com/restaurant-solutions/?p=180210)). Resy describes the same model ([Resy turn times](https://helpdesk.resy.com/en_us/how-to-setup-flexible-seating-to-maximize-covers-BkL3bvQLO.md)).
- **Large-party rules.** Operators set the maximum online party size (commonly 6 or 8) and choose specific seating times for large groups. One case study raised its cap to 12 and reported about 6,500 extra covers ([OpenTable](https://www.opentable.com/restaurant-solutions/?p=180465), [FSR on GuestCenter updates](https://www.fsrmagazine.com/forward/node/234074)).
- **Online vs. offline inventory.** Operators choose which tables and seats are reservable online and which are kept back for phone bookings or walk-ins ("Put as many or as few seats online as you want") ([availability controls](https://restaurant.opentable.com.au/products/features/availability-controls/)).
- **Holds with auto-release.** Tables can be held offline for private dining, large parties or VIPs and released automatically if still open as the shift approaches ([OpenTable](https://www.opentable.com/restaurant-solutions/?p=180210)).
- **Blocking.** Individual tables or time ranges can be blocked, for example for maintenance or a private event, and whole shifts can be closed for holidays (unverified as named features).
- **Booking window.** Settings for how far ahead guests can book (e.g. 30, 60 or 90 days) and a cutoff before the slot (e.g. no online bookings within 1 hour) (unverified).
- **Overbooking controls.** Hosts can override pacing and table limits manually (phone or in-house bookings can exceed online limits). There are no documented automatic overbooking percentages (unverified).
- **Experiences / special events.** Ticketed or prepaid menus such as a tasting menu, brunch or holiday events, with their own inventory and payment rules ([prepaid experiences mention](https://www.opentable.com/restaurant-solutions/?p=180296)).

### 2.3 Host stand (live service view)
- **Floor view.** The live floor plan shows table status by colour, party name, covers, elapsed time and server section.
- **Timeline / grid view.** Tables on the Y-axis and time on the X-axis, with reservation blocks shown as bars. This is the standard OpenTable host view (unverified in sources; widely known).
- **Reservation list view.** Upcoming, seated and finished reservations, with filters and search.
- **Seat / unseat / finish.** Hosts drag a reservation or walk-in onto a table. They can move parties between tables and mark a party as finished, which frees the table.
- **Table statuses.** A forward-only lifecycle: **Seated → Appetizer → Entrée → Dessert → Paid**, plus manual statuses such as partially seated, check dropped and bussing (the manual ones are unverified). POS integrations drive these automatically:
  - Opening a ticket sets the table to Seated.
  - Coursing maps POS courses to Appetizer, Entrée and Dessert.
  - Paying the full ticket sets it to Paid.

  Sources: [Square–OpenTable help](https://squareup.com/help/us/en/article/7878-opentable-and-square-for-restaurants), [Square seating status](https://squareup.com/help/au/en/article/7920-seating-status-with-square-for-restaurants-and-reservation-integrations), [Lightspeed K-Series](https://k-series-support.lightspeedhq.com/hc/en-us/articles/4415733540379-About-the-OpenTable-integration). The status names "check dropped" and "bussing" did not appear in any source, so treat them as (unverified).
- **Walk-ins.** Hosts add a party directly to a table without a reservation, with optional guest name and phone for the CRM.
- **Waitlist.** Online and in-house waitlist with quoted wait times. Guests get an SMS "your table is ready" instead of a buzzer ([OpenTable waitlist](https://opentable.ca/restaurant-solutions/en/?p=9346)). Whether guests can reply to the waitlist text was not confirmed (see 2.6).
- **Auto-assign vs. manual assign.** The system suggests or auto-assigns the best-fit table from party size, table min/max, combinations and turn time. Hosts can override this by locking a reservation to a table. Exists in OpenTable (unverified detail).
- **Guest pre-orders (Oct 2026 feature drop).** Guests pre-order a first round of drinks and starters by text. The order goes to the POS when the host checks the party in ([Feature Drops](https://www.opentable.com/restaurant-solutions/?p=180296)).
- **Multi-device sync.** GuestCenter on the web, iPad and iPhone shows real-time status across all host stands. The apps show guest profiles with tagged preferences and notes ([OpenTable Pro / GRM](https://opentable.ca/restaurant-solutions/en/?p=8606)).

### 2.4 Guest CRM (Guest Relationship Management)
- **Guest profiles.** Built automatically from reservations and the OpenTable diner network: name, phone, email, visit count, first and last visit, upcoming bookings ([GRM page](https://opentable.ca/restaurant-solutions/en/?p=8606)).
- **Tags.** Preset and custom tags such as VIP, Allergy, Dietary, Regular, Industry and Birthday. OpenTable's marketing image shows Allergy and VIP tags. Tags can be shared across a restaurant group ([OpenTable tags](https://www.opentable.com/restaurant-solutions/?p=179435)).
- **Automated / AI tags (Pro).** Auto-applied from behaviour and POS data, such as drink choices and spend ranges. A host reported that the tags can be "off base". Diners can opt out through a "Point of sale information" privacy setting ([AOL/Fox report](https://www.aol.com/news/restaurant-reservation-platform-opentable-tracks-123036855.html)).
- **Notes.** Guest-level notes persist across visits. Reservation-level notes apply to one booking only, e.g. "anniversary, window seat".
- **Visit history and spend.** POS integration adds check totals, average spend and most-ordered items. Staff can get alerts when a table reaches a spending threshold ([OpenTable](https://www.opentable.com/restaurant-solutions/?p=182560)).
- **Segmentation.** Filters by visit frequency, spend and tags, used for marketing ([GRM](https://opentable.ca/restaurant-solutions/en/?p=8606)).
- **No-show tracking.** No-shows are recorded on each guest's history. Since 2021, restaurants can **flag a potential no-show** based on the diner's past activity and confirm proactively ([Booking Holdings PR](https://www.bookingholdings.com/press-releases/as-restaurants-recover-from-covid-19-no-shows-are-on-the-rise-opentable-announces-new-tool-that-empowers-restaurateurs-to-flag-negligent-diners/)).
- **Platform-level ban.** OpenTable deactivates diner accounts after **4 no-shows in 12 months** ([Restaurant Dive](https://www.restaurantdive.com/news/opentable-launches-initiative-to-combat-diner-no-shows/602034/), [OpenTable UK](https://opentable.co.uk/restaurant-solutions/?p=72470)). Diners complain the ban is opaque ([Trustpilot](https://www.trustpilot.com/review/www.opentable.com?page=3)). A restaurant-level "do not book" or blacklist flag is (unverified).
- **Data ownership caveat.** Profiles are partly OpenTable network data. Exporting them and controlling marketing consent are frequent concerns (unverified).

### 2.5 Policies and payments
- **Credit-card guarantee (hold).** The card is saved or authorised at booking but not charged. The restaurant can charge a no-show or late-cancel fee if the guest breaches the policy ([OpenTable resources](https://restaurant.opentable.com/resources/?p=4156), [OpenTable terms](https://opentable.co.uk/c/?p=20722)).
- **Deposits.** Charged at booking and applied to the bill. They give better protection against chargebacks than holds ([OpenTable resources](https://restaurant.opentable.com/resources/?p=4156)).
- **Prepayment / prepaid experiences.** The full price is paid upfront for ticketed experiences (tasting menus, holidays, brunch).
- **Cancellation policy.** Configurable per shift, party size or experience, with a cancellation cutoff (e.g. 24 or 48 h) and a fee amount per person. Configurable per shift or day (unverified exact granularity).
- **Large-party rules.** Card requirements or deposits apply only above a party-size threshold (unverified as a named setting, but a common pattern).
- **2% service fee (2026).** OpenTable adds a 2% fee on some transactions, including no-show fees, deposits and prepaid experiences. The restaurant can absorb it or pass it to diners ([Inquirer, Jan 2026](https://www.inquirer.com/food/restaurants/opentable-service-fee-no-show-restaurant-reservation-20260114.html), [Beancount guide](https://beancount.io/blog/2026/09/05/opentable-2-percent-service-fee-no-show-deposit-payout-reconciliation-guide.md)).
- **Evidence that this works.** One index found a 0.80% no-show rate with a deposit or card hold versus 2.47% without ([GCN](https://gcn.com/restaurants-deposits-no-show-reservations/22729)).

### 2.6 Communications
- **Automated confirmations and reminders.** Sent by email and SMS. Messages are customisable, and customisable reservation messages are promoted as a way to reduce no-shows ([OpenTable Dec 2024 update](https://opentable.ca/restaurant-solutions/en/?p=76682)). Which plan includes which templates was unclear from the sources.
- **Confirm / cancel by reply.** Guests confirm or cancel from the reminder (unverified mechanism).
- **Two-way direct messaging.** One-on-one SMS conversations with guests before arrival. Read receipts are shown, and every confirmation, reminder and SMS for a reservation appears in one thread. SMS for direct messages is limited to certain plans ([Direct messaging](https://www.opentable.com/restaurant-solutions/products/features/direct-messaging/), [diner blog](https://www.opentable.com/blog/?p=111606)).
- **Waitlist SMS.** A "table ready" text is sent ([OpenTable waitlist](https://opentable.ca/restaurant-solutions/en/?p=9346)). Two-way replies on the waitlist are not confirmed. By comparison, Toast Tables supports them ([Toast](https://support.toasttab.com/en/article/Toast-Tables-The-Guest-Experience)).
- **Marketing emails (Pro).** Campaigns are quick to set up and target lapsed guests and other segments. A drag-and-drop editor was added in Dec 2024 (UK Pro), along with group-level campaigns. "Premium Communications" is included in Pro and is a paid add-on for Core ([OpenTable UK](https://opentable.co.uk/restaurant-solutions/?p=78936), [Dec 2024](https://opentable.co.uk/restaurant-solutions/?p=83678)).
- **Post-dining surveys (Pro).** Custom surveys sent after the visit ([plans](https://opentable.ca/restaurant-solutions/en/plans)).
- **Mailchimp integration.** Syncs guest behaviour data into Mailchimp. Requires Core or Pro ([Mailchimp](https://mailchimp.com/it/integrations/opentable/)).

### 2.7 Reporting and analytics
- **Covers reports.** Covers by shift, day and source, plus shift occupancy, which is recommended for spotting empty seats ([OpenTable no-show guide](https://www.opentable.com/restaurant-solutions/resources/?p=682)).
- **No-show rate.** No-show covers divided by total covers. Example: 15 out of 400 = 4% ([same](https://www.opentable.com/restaurant-solutions/resources/?p=682)).
- **Turn time analysis.** Compares ideal and actual turn times by day and reservation type ([OpenTable](https://www.opentable.com.au/restaurant-solutions/?p=74158)).
- **Booking source.** Breaks down bookings by channel: OpenTable network, restaurant website, Google, phone and walk-in. This is also the basis for billing. OpenTable claims its own diners no-show less than phone or website bookers ([OpenTable](https://www.opentable.com/restaurant-solutions/resources/?p=1504)).
- **Review analytics.** OpenTable diner reviews (verified diners) with ratings for food, service, ambience and value, plus the ability to reply. Covers-and-reviews analysis and monthly performance reports were announced ([Skift](https://skift.com/?p=3096)).
- **Benchmarking.** Compare performance against similar nearby restaurants (unverified current naming).
- **Multi-location rollups.** Combined reporting across a restaurant group ([OpenTable](https://restaurant.opentable.com/?p=95596)). Not relevant for a single restaurant.
- **Conversational reporting (2026, testing).** Natural-language queries over the restaurant's data ([2026 AI suite](https://itbrief.com.au/story/opentable-launches-ai-tools-to-help-restaurants-fill-seats)).

### 2.8 Integrations and channels
- **POS integrations:** Toast, Square for Restaurants, Lightspeed K-Series, Heartland, GoTab, POSitouch and others. They sync table status, coursing and spend ([Square](https://squareup.com/help/us/en/article/7878-opentable-and-square-for-restaurants), [Lightspeed](https://k-series-support.lightspeedhq.com/hc/en-us/articles/4415733540379-About-the-OpenTable-integration), [Heartland](https://heartlandpos.zendesk.com/hc/en-us/articles/38329822937115-OpenTable-User-Guide), [GoTab](https://success.gotab.io/knowledge/opentable-integration-overview), [Capterra integrations list](https://www.capterra.com/p/17313/OpenTable-for-Restaurants/)).
- **Reserve with Google.** Book from Google Search and Maps, and now through Gemini ([Google Maps help](https://support.google.com/maps/answer/6039495), [Gemini](https://support.google.com/gemini/answer/17090712)).
- **Instagram / Meta.** A "Reserve" button on the restaurant's profile, launched in 2019 ([OpenTable UK press](https://press.opentable.co.uk/opentable-integration-arrives-on-instagram-diners-can-now-book-a-table-direct-from-a-restaurant-profile/)). Whether it still works in 2026 is unconfirmed.
- **Website widget.** An embeddable booking widget. Google and Meta Ads conversion tracking can be connected to it ([OpenTable CA](https://www.opentable.ca/restaurant-solutions/en/?p=83013)). Widget mis-coding can cause website bookings to be billed as network covers (see Pain points).
- **Phone / AI voice.** More than 20 voice-AI partners. "Sadie" AI host answers calls and takes reservations 24/7 ([OpenTable CA](https://www.opentable.ca/restaurant-solutions/en/?p=81272), [IT Brief](https://itbrief.com.au/story/opentable-launches-ai-tools-to-help-restaurants-fill-seats)). Hostie is an example of a third-party voice integration ([Hostie](https://knowledge.hostie.ai/how-to-set-up-a-hostie-user-in-opentable-opentable-setup)).
- **Other integrations:** Tripleseat (events), Yelp, Google Calendar, Mailchimp and Klaviyo ([Klaviyo](https://help.klaviyo.com/hc/en-us/articles/23113172847259.md)).
- **Diner-side AI Concierge (2025).** Answers diner questions about the restaurant on the OpenTable listing ([PYMNTS](https://www.pymnts.com/restaurant-technology/2025/opentable-debuts-ai-powered-concierge-for-diners/)).

### 2.9 Staff roles, security and devices
- **User accounts and roles.** Named users are assigned roles, for example "Front of house" and "Relationship Management". Admin roles include Organization Manager, Organization Representative and Manager ([Hostie setup guide](https://knowledge.hostie.ai/how-to-set-up-a-hostie-user-in-opentable-opentable-setup)).
- **Security guidance.** OpenTable recommends role-based permissions and not sharing logins ([OpenTable data & security](https://restaurant.opentable.com/?p=80424)).
- **PIN-based quick switching on a shared iPad.** No source found (unverified).
- **Group-level user management.** Available for restaurant groups ([Hospitality Net](https://www.hospitalitynet.org/news/4090370.html)).
- **Devices.** GuestCenter web, plus the iPad host app and iPhone app, with real-time sync.

### 2.10 Pricing tiers (as reported)

| | Basic | Core | Pro |
|---|---|---|---|
| Monthly (US, third-party) | ~$149 | ~$299 | ~$499 |
| Per network cover | ~$1.50 | ~$1.00–1.25 | ~$1.00–1.25 |
| Website or direct bookings | Billed ($0.25/cover or $49/mo flat) | Free | Free |
| Key extras | Reservations and basic table management | Full TMS, waitlist, POS integration, guest profiles | Adds automated email campaigns, automated or AI guest tags, custom surveys, premium comms and SMS messaging |

Sources: [Capterra pricing](https://www.capterra.com/p/17313/OpenTable-for-Restaurants/pricing/), [Tekpon](https://tekpon.com/software/opentable/pricing), [Eat App](https://restaurant.eatapp.co/blog/opentable-pricing), [OpenTable CA plans](https://opentable.ca/restaurant-solutions/en/plans), [OpenTable UK plans](https://www.opentable.co.uk/restaurant-solutions/plans/).

Older figures were about $600 setup + ~$200/month + $1 per reservation ([Hostme](https://hostmeapp.com/blog/the-true-cost-of-opentable)). An older Capterra UK review cites $249 for Core and $449 for Pro. The 2% payments fee (2026) comes on top of these.

**Why restaurants complain about the fees:**
- **Paying for regulars.** The fee applies to anyone who books through the OpenTable app or site, including the restaurant's existing regulars who simply prefer the app. Tock calls this "buying back your own customers" ([Tock/Medium](https://medium.com/tock/opentable-is-making-restaurants-buy-back-their-own-customers-over-and-over-and-over-again-c778abbbe135)).
- **Attribution errors.** Tock's CEO claimed about 40% of restaurants had mis-coded website widgets and were overpaying (a competitor claim) ([Skift](https://table.skift.com/2017/07/11/tock-ceo-nick-kokonas-says-can-prove-many-restaurants-overpaying-opentable)).
- **Billed no-shows.** Operators must manually mark no-shows, or they are billed for them ([Hostme](https://hostmeapp.com/blog/foe-to-restaurant-owners)).
- **Diverted demand.** OpenTable shows diners alternative restaurants, so it "competes with your restaurant and charges you for it" ([SpotOn](https://spoton.com/blog/the-3-ways-opentable-competes-with-your-restaurant-and-charges-you-for-it)).
- **Unpredictable cost.** Variable fees scale with success, so a busy month means a big bill ([Inc.](https://www.inc.com/clarissa-cruz/is-opentable-bad-for-restaurants.html)). Reviewers say it is "far too expensive" ([G2](https://www.g2.com/products/opentable/reviews)).

---

## 3. Data entities implied

| Entity | Key fields |
|---|---|
| **Restaurant** | id, name, timezone, address, phone, currency, default policies, booking window days, online cutoff minutes, max online party size |
| **Area / Room** | id, name (Main, Patio, Bar), sort order, is_outdoor, active |
| **FloorPlanLayout** | id, name, area ids, active shifts/dates (lets brunch and dinner differ) |
| **Table** | id, label, area_id, layout_id, min_covers, max_covers, table_type (standard/bar/counter/high-top/patio), shape, x, y, rotation, is_online_bookable, priority (for auto-assign), active |
| **TableCombination** | id, table_ids[], min_covers, max_covers, is_online_bookable |
| **ServerSection** | id, name, colour, table_ids[], shift_id/date, staff_id |
| **Shift (ServicePeriod)** | id, name, days_of_week, start_time, end_time (last seating), slot_interval_min, effective_from/to, layout_id, policy_id |
| **PacingRule** | shift_id, time_range (or per slot), max_covers, max_parties, online_only flag, auto-adjust thresholds |
| **TurnTimeRule** | shift_id (or default), party_size (or range), duration_min, optional time-of-shift override |
| **AvailabilityOverride / Block** | id, date/time range, scope (restaurant / area / table), type (closed, blocked, hold), auto_release_at, reason |
| **Experience / Event** | id, name, description, price, prepay required, inventory, date/time windows, party size limits, policy_id |
| **Policy** | id, type (card_hold / deposit / prepay / none), amount per person or flat, cancellation cutoff hours, no-show fee, applies-to (party ≥ N, shift, experience), guest-facing text |
| **Reservation** | id, guest_id, party_size, date, time, duration_min, shift_id, table_ids[] (assigned or locked), status (booked, confirmed, arrived/partially arrived, seated, appetizer, entrée, dessert, check dropped, paid, finished, cancelled, no-show), source (web widget, Google, Instagram, phone, walk-in, staff), reservation notes, occasion, tags, payment_intent_id, created_by, timestamps (booked, confirmed, arrived, seated, finished, cancelled) |
| **WaitlistEntry** | id, guest_id (or name and phone), party_size, quoted_wait_min, added_at, notified_at, seated_at, status (waiting, notified, seated, left, removed), notes, seating preference |
| **Guest** | id, first/last name, phone (E.164), email, tags[], guest notes, allergies/dietary, birthday/anniversary, marketing consent (email/SMS), visit_count, no_show_count, late_cancel_count, total/avg spend, first/last visit, blocked flag + reason, source |
| **Tag** | id, name, category (VIP, dietary/allergy, preference, internal), colour, is_auto, rule |
| **Visit / CheckLink** | reservation_id, pos_check_id, subtotal, total, tip, items summary, paid_at |
| **Payment** | id, reservation_id, type (hold, deposit, prepay, no-show charge, refund), amount, processor ref, status, fee |
| **Message** | id, guest_id, reservation_id/waitlist_id, channel (SMS/email), direction (out/in), template_id, body, status (sent, delivered, read, failed), timestamp |
| **MessageTemplate** | id, type (confirmation, reminder, table-ready, cancel, thank-you/survey, custom), channel, body with merge fields, send offset |
| **Campaign** | id, segment query, template, schedule, stats |
| **Review / Survey** | id, guest_id, reservation_id, ratings (food/service/ambience/value), text, reply, created_at |
| **StaffUser** | id, name, role (owner, manager, host, server, read-only), PIN or login, permissions[], active |
| **AuditLog** | actor, action, entity, before/after, timestamp (helps with "who cancelled this?" disputes) |
| **Device / Session** | id, staff_user, last_seen. Used for real-time sync over websockets |

---

## 4. Pain points and opportunities

| Pain point (operator) | Evidence | Opportunity for own system |
|---|---|---|
| Per-cover fees on guests who are already the restaurant's own regulars | Tock, Hostme, SpotOn, G2 | Zero per-cover fees. Every direct booking belongs to the restaurant. |
| Unclear booking-source attribution (website vs. network) and billing disputes | Skift / Tock claim | Booking source is transparent because the restaurant controls every channel. |
| Must manually cancel no-shows, or they are billed | Hostme | Auto-mark no-show after X minutes past the slot (with host confirm). No billing consequence anyway. |
| High fixed cost ($149–499/mo) plus 2% payment fee on top of processor fees | Capterra, Inquirer | Use Stripe or Square directly. Pay only processor fees. |
| OpenTable owns the diner relationship. Diners are shown competitors. Bans are decided by OpenTable. | SpotOn, Trustpilot | Restaurant owns the CRM. Restaurant-level "do not book" list with reason, and the restaurant decides. |
| Integration and POS issues | G2, Capterra | Integrate only with the POS the restaurant actually uses (e.g. Square or Toast APIs). Keep it simple. |
| Limited customisation of reports and integrations | Capterra | Simple exportable data (CSV) and a few focused reports. |
| AI auto-tags sometimes "off base" | AOL/Fox | Manual tags first. Any auto-tags must be transparent rule-based ones (e.g. "Regular = 5+ visits"). |
| Fewer guest reviews than a previous system | G2 | Own post-visit thank-you SMS/email linking to the Google review page. |
| Waitlist two-way texting unclear in OpenTable | Search gap | Make two-way waitlist SMS first-class ("running 5 min late", "can we sit outside?"). |
| Opaque diner bans and no-show strikes hurt guest goodwill | Trustpilot | Gentle approach: reminder → confirm-required → card hold for repeat no-shows. |
| Help docs and settings are complex | General (unverified) | A single restaurant needs far fewer knobs. Use sensible defaults with an "advanced" panel. |

**What OpenTable does well (copy these):**
- **Turn time by party size plus pacing per slot.** This combination is the core of a good availability engine.
- **POS-driven status progression.** Hosts can predict which tables are about to free up.
- **Online/offline inventory split, with holds that auto-release.**
- **Complete reservation history in one place.** Confirmations, reminders and two-way messages all appear in one thread.
- **Card holds or deposits for prime-time and large parties.** These are proven to reduce no-shows (about 0.8% vs. 2.5%).

---

## 5. Recommendation for a single-restaurant system

### Must-have (MVP)
- **Floor plan.** Areas, tables with min/max covers, table types, an online-bookable flag and predefined combinations.
- **Shifts.** Days and times, slot interval, **turn time by party size** and **pacing (max covers and/or parties per slot)**.
- **Booking rules.** Max online party size (bigger parties go to "call us" or a request form), booking window, same-day cutoff.
- **Blocks and closures.** Block a table, a time range or a whole date, for holidays and private events.
- **Host stand.**
  - Timeline/grid view and floor view.
  - Reservation list.
  - Seat, move, finish.
  - Manual statuses: Booked → Confirmed → Arrived → Seated → (optional course statuses) → Paid/Finished.
  - Walk-ins.
  - Real-time sync across devices.
- **Table assignment.** Auto-assign suggestion with manual override.
- **Waitlist.** Quoted wait, SMS "table ready", and ideally two-way SMS replies.
- **Guest CRM.** Profile keyed on phone number, tags (VIP, Allergy, Regular, plus custom), guest notes vs. reservation notes, visit history, no-show and late-cancel counts, a "do not book" flag.
- **Messaging.** Automated confirmation and reminder by SMS and email, with confirm/cancel links. Editable templates.
- **Card guarantee for no-shows.** Card on file / hold through Stripe or Square, with a cancellation policy (cutoff and fee per person). Apply it at least to large parties and peak shifts.
- **Booking channels.** Direct booking page and embeddable website widget, plus a shareable link for Instagram and Google Business Profile "Book" links.
- **Staff access.** Owner/manager vs. host roles and an audit log.
- **Basic reports.** Covers by shift and day, no-show rate, booking source, average turn time vs. target.

### Nice-to-have (phase 2+)
- Reserve with Google integration. This requires becoming, or using, an approved booking partner, which is a significant hurdle (unverified complexity).
- **POS integration** (Square or Toast). Automatic Seated/Paid statuses and spend added to guest profiles.
- **Deposits / prepaid experiences.** Tasting menus, holidays, events.
- **Automated pacing rules and holds that auto-release** before the shift.
- Two-way SMS inbox for reservations as well as the waitlist.
- Post-visit thank-you or survey message with a Google review link.
- **Simple email marketing.** Segments such as lapsed guests or birthdays, with consent tracking, or an export to Mailchimp.
- Server sections with cover balancing.
- Multiple floor-plan layouts per shift.
- Online waitlist join ("add me to the list" from the website).
- Rule-based auto-tags (e.g. Regular after N visits, High spender).
- Guest pre-ordering.

### Skip (for a single restaurant)
- Diner marketplace, discovery and network features, including the AI Concierge for diners.
- Per-cover billing or any network-attribution machinery.
- Multi-location or group rollups, group-level user management and benchmarking against other restaurants.
- AI voice host, at least initially. A third-party voice-AI service can be added later if phone volume justifies it.
- AI auto-tagging and conversational reporting.
- A platform-wide "four strikes" diner ban. Replace it with a restaurant-level blocklist and card holds.
- A complex drag-and-drop email campaign builder. Use an existing ESP instead.

---

## 6. Sources

**Network note:** direct fetches of opentable.ca, restaurant.eatapp.co, squareup.com and beancount.io were blocked by the session's network proxy. These hosts would need to be allowed in the session's network settings to read the pages in full. All citations below were used through web-search summaries.

**OpenTable (official / marketing)**
- https://www.opentable.co.uk/restaurant-solutions/plans/
- https://opentable.ca/restaurant-solutions/en/plans
- https://www.opentable.com.au/restaurant-solutions/plans/
- https://www.opentable.co.uk/restaurant-solutions/?p=21562 (table management: live floor plan, server sections, waitlist)
- https://restaurant.opentable.com.au/products/features/availability-controls/
- https://www.opentable.com/restaurant-solutions/?p=180210 (pacing, turn times within shift, holds auto-release)
- https://www.opentable.com.au/restaurant-solutions/?p=74158
- https://www.opentable.com/restaurant-solutions/?p=180465
- https://opentable.ca/restaurant-solutions/en/?p=8606 (Guest Relationship Management)
- https://www.opentable.com/restaurant-solutions/?p=179435 (tags)
- https://www.opentable.com/restaurant-solutions/?p=182560
- https://www.opentable.com/restaurant-solutions/products/features/direct-messaging/
- https://www.opentable.com/blog/?p=111606
- https://opentable.ca/restaurant-solutions/en/?p=9346 (waitlist)
- https://opentable.co.uk/restaurant-solutions/?p=78936 (email campaigns)
- https://opentable.co.uk/restaurant-solutions/?p=83678 and https://opentable.ca/restaurant-solutions/en/?p=76682 (Dec 2024 feature drop)
- https://www.opentable.com/restaurant-solutions/?p=180296 (Feature Drops)
- https://www.opentable.ca/restaurant-solutions/en/?p=81272 (AI host "Sadie")
- https://www.opentable.ca/restaurant-solutions/en/?p=83013 (website widget, ads)
- https://www.opentable.com/restaurant-solutions/resources/?p=682 (no-show rate)
- https://www.opentable.com/restaurant-solutions/resources/?p=1504
- https://restaurant.opentable.com/resources/?p=4156 (card holds vs deposits)
- https://opentable.co.uk/c/?p=20722 (terms)
- https://opentable.co.uk/restaurant-solutions/?p=72470 (no-show policy)
- https://restaurant.opentable.com/?p=80424 (data & security)
- https://restaurant.opentable.com/?p=95596 (multi-location reporting)
- https://press.opentable.co.uk/opentable-integration-arrives-on-instagram-diners-can-now-book-a-table-direct-from-a-restaurant-profile/

**Partner / integration docs**
- https://squareup.com/help/us/en/article/7878-opentable-and-square-for-restaurants
- https://squareup.com/help/au/en/article/7920-seating-status-with-square-for-restaurants-and-reservation-integrations
- https://k-series-support.lightspeedhq.com/hc/en-us/articles/4415733540379-About-the-OpenTable-integration
- https://heartlandpos.zendesk.com/hc/en-us/articles/38329822937115-OpenTable-User-Guide
- https://success.gotab.io/knowledge/opentable-integration-overview
- https://knowledge.hostie.ai/how-to-set-up-a-hostie-user-in-opentable-opentable-setup
- https://mailchimp.com/it/integrations/opentable/
- https://help.klaviyo.com/hc/en-us/articles/23113172847259.md
- https://support.google.com/maps/answer/6039495
- https://support.google.com/gemini/answer/17090712

**Comparable TMS docs (for features OpenTable did not document publicly)**
- https://helpdesk.resy.com/en_us/how-to-setup-flexible-seating-to-maximize-covers-BkL3bvQLO.md
- https://helpdesk.resy.com/en_us/floor-plan-on-web-SyTdJuBp9
- https://tock.zendesk.com/hc/en-us/articles/15126385902612
- https://libroreserve.zendesk.com/hc/en-us/articles/32064244745755
- https://getwisely.zendesk.com/hc/en-us/articles/5026226736155
- https://getwisely.zendesk.com/hc/en-us/articles/5026140161435-Server-Sections
- https://help.oddle.me/en/articles/8914838-how-do-i-set-up-table-combinations
- https://support.toasttab.com/en/article/Toast-Tables-The-Guest-Experience

**Pricing, reviews, critiques, press**
- https://www.capterra.com/p/17313/OpenTable-for-Restaurants/pricing/
- https://www.capterra.com/p/17313/OpenTable-for-Restaurants/reviews/
- https://www.g2.com/products/opentable/reviews
- https://tekpon.com/software/opentable/pricing
- https://restaurant.eatapp.co/blog/opentable-pricing
- https://medium.com/tock/opentable-is-making-restaurants-buy-back-their-own-customers-over-and-over-and-over-again-c778abbbe135
- https://table.skift.com/2017/07/11/tock-ceo-nick-kokonas-says-can-prove-many-restaurants-overpaying-opentable
- https://spoton.com/blog/the-3-ways-opentable-competes-with-your-restaurant-and-charges-you-for-it
- https://hostmeapp.com/blog/foe-to-restaurant-owners
- https://hostmeapp.com/blog/the-true-cost-of-opentable
- https://www.inc.com/clarissa-cruz/is-opentable-bad-for-restaurants.html
- https://www.inquirer.com/food/restaurants/opentable-service-fee-no-show-restaurant-reservation-20260114.html
- https://beancount.io/blog/2026/09/05/opentable-2-percent-service-fee-no-show-deposit-payout-reconciliation-guide.md
- https://gcn.com/restaurants-deposits-no-show-reservations/22729
- https://www.bookingholdings.com/press-releases/as-restaurants-recover-from-covid-19-no-shows-are-on-the-rise-opentable-announces-new-tool-that-empowers-restaurateurs-to-flag-negligent-diners/
- https://www.restaurantdive.com/news/opentable-launches-initiative-to-combat-diner-no-shows/602034/
- https://www.trustpilot.com/review/www.opentable.com?page=3
- https://skift.com/?p=3096 (GuestCenter business insights)
- https://www.fsrmagazine.com/forward/node/234074
- https://www.hospitalitynet.org/news/4090370.html
- https://www.aol.com/news/restaurant-reservation-platform-opentable-tracks-123036855.html
- https://itbrief.com.au/story/opentable-launches-ai-tools-to-help-restaurants-fill-seats
- https://www.pymnts.com/restaurant-technology/2025/opentable-debuts-ai-powered-concierge-for-diners/
