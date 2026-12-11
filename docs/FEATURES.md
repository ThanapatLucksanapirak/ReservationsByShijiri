# Reservations by Shijiri: Feature List

> **Status:** research complete, **no code written yet**. The framework and stack will be decided in the next session.
>
> **Confirmed by owner (Dec 11):** the system runs on the restaurant's own **Debian Linux server**. Guests click **Book** on the restaurant website and reach the booking page through **Cloudflare Tunnel**, so **online booking is in the MVP**. The POS is **Square**, and it will be integrated. The owner wants **every OpenTable operator feature**, including smart/automatic ones (auto table combining, time-based releases, etc.).
> **Goal:** one reservation and waitlist system for **one restaurant**. It takes the best of OpenTable (reservation book, operator tools, policies) and Yelp (waitlist, flat-cost model, simplicity). The restaurant **owns its guest data** and pays **no per-cover fees**.
>
> **Operating profile (Dec 11, overrides anything below):** a small group of **2–5 locations**, about **30 seats each**, **2–4 hour turns** (configurable per location), reservations + walk-ins/waitlist. Stack: **Next.js + Supabase self-hosted on the Debian server + Square** (card holds and deposits) + Twilio + Postmark, behind Cloudflare Tunnel. Build order: the **3 phases in [`PLAN.md`](./PLAN.md)**. Sales version: [`SALES_FEATURES.md`](./SALES_FEATURES.md).
>
> Built from the 10 research reports in [`docs/research/`](./research). See [`THOUGHT_PROCESS_MAP.md`](./THOUGHT_PROCESS_MAP.md) for how these decisions were reached.

---

## How to read this

**Priority**

| Tag | Meaning |
|---|---|
| **MVP** | Needed to replace the paper book and phone. Target: usable in about week 1–2 of build. |
| **v1** | Protects revenue and starts retention (payments, notify-me, feedback). Weeks 2–8. |
| **v2** | Growth and differentiation (marketing, POS, prepaid events, smart pacing). |
| **Skip** | Deliberately not building (marketplace and network features that make no sense for one restaurant). |

**Source tags** (which research report backs each feature)
`OT-D` OpenTable, diner side (01) · `OT-R` OpenTable, restaurant side (02) · `Y` Yelp Reservations / Guest Manager (03) · `W` Waitlists (04) · `C` Competitors and gaps (05) · `S` Stripe (06) · `L` Local data (07) · `N` SMS & email (08) · `SQ` Square (09) · `AI` OpenTable smart automation (10) · ★ = **our improvement** over both incumbents

---

## Best of both worlds at a glance

| Take from **OpenTable** | Take from **Yelp** | Take from **others** | ★ **Our own edge** |
|---|---|---|---|
| Shifts, turn times by party size, pacing per slot | Walk-in and remote waitlist with "table ready" SMS (ex-Nowait) | Resy: Notify-me cancellation list, numeric SMS replies (1/9) | One table inventory for walk-ins **and** reservations, so wait quotes are accurate |
| Floor plan with table combinations | Flat cost, no per-cover fees | Tock: per-date deposit or prepay rules, prepaid experiences | Structured dietary and allergy field (neither incumbent has one) |
| Host timeline view and floor view | Kiosk self check-in | SevenRooms: auto-tags, private post-visit feedback | Sequential-hold Notify-me (fairer than first-to-claim) |
| Guest profile with tags, notes, visit history | Simple guestbook filterable by tags | Google: "N parties ahead + range" wait display | Confirm and cancel by **link**, not paid SMS replies |
| Card guarantee and cancellation policy | Live queue status page for guests | Toast/Square: POS-driven table status | Full data ownership, CSV export, no lock-in |
| Separate online and offline inventory, auto-release holds | Two-way texting inbox | | Restaurant-owned block list instead of platform bans |
| Smart Assign, Table Automations, flexible turn controls, POS-driven status | | Square: deposit as gift card on the bill | Plus combos suggested from floor-plan adjacency (v2) |

---

## A. Guest booking (diner-facing)

| # | Feature | Priority | Source |
|---|---|---|---|
| A1 | **Direct booking page**: mobile-first, standalone URL and QR code, no account needed (guest checkout: name, phone, email) | MVP | OT-D, Y, C |
| A2 | **Booking flow**: party size → date → time "chips" around the requested time → details → confirm | MVP | OT-D, Y |
| A3 | **Alternate times** shown when the requested time is full (±slots, and nearby days) | MVP | OT-D |
| A4 | **"Call us / request" path** for parties above the online maximum | MVP | OT-D, OT-R |
| A5 | **Occasion** dropdown (birthday, anniversary, business…) + **special requests** text | MVP | OT-D |
| A6 | ★ **Structured dietary and allergy field** (checkboxes + free text) and an accessibility-needs field | MVP | OT-D, C |
| A7 | **Policy shown before confirm** (cancellation cutoff, fees). A snapshot of the policy is stored with each reservation. | MVP | OT-D, S |
| A8 | **Confirmation page + email + SMS** with **Add to calendar** (.ics + Google link) | MVP | OT-D |
| A9 | **Magic link to modify or cancel** (no login) | MVP | OT-D, Y |
| A10 | **Separate consent checkboxes**: reservation SMS (transactional) vs marketing (unchecked by default) | MVP | C, W |
| A11 | **Embeddable website widget** (iframe/script) + Instagram / Google Business Profile "Book" link | MVP | OT-R, Y |
| A12 | **Accessible** to WCAG 2.1 AA minimum (target 2.2 AA): keyboard, screen reader, contrast, large touch targets | MVP | C, OT-D |
| A13 | **Restaurant-local time zone** everywhere (UI, emails, .ics), with DST handled | MVP | OT-D, L |
| A14 | **Seating areas as bookable inventory** (Dining room / Bar / Patio / High-top), not just a note | v1 | OT-D |
| A15 | **Card guarantee step** in the flow when the policy requires it (Stripe Checkout, setup mode) | v1 | S |
| A16 | **Notify me** for a full date/time: guest picks a date and time window and gets offered openings | v1 | OT-D, Y, W, C |
| A17 | **Large-party request-to-book** (staff approval, optional deposit) + private-event inquiry form | v1 | OT-D |
| A18 | **Prepaid experiences / ticketed events** (tasting menu, wine dinner, holiday prix fixe) | v2 | C, S |
| A19 | **Reserve with Google** button (requires an approved Google partner, so integrating through a partner is likely) | v1–v2 | OT-D, C |
| A20 | Multi-language booking page | v2 | OT-D |
| A21 | Transferable reservations, gift cards | v2 | C |

## B. Waitlist (walk-in + remote): the "Yelp half"

| # | Feature | Priority | Source |
|---|---|---|---|
| B1 | **Host quick-add**: name, phone, party size, seating preference, notes, tags (under 10 seconds) | MVP | W, Y |
| B2 | **Table-aware wait quote**: uses turn times by party size, parties ahead, and **tables held for upcoming reservations**; host can override | MVP | W ★ |
| B3 | Display as **"N parties ahead · about 20–30 min"** (a range, not a single number) | MVP | W (Google) |
| B4 | **Confirmation SMS with live status page link** (position, range, "leave list" button) | MVP | W, Y |
| B5 | **"Table ready" SMS** + configurable **grace period** → auto no-show | MVP | W |
| B6 | **Two-way SMS with numeric replies** (1 = on my way, 9 = leave). STOP/HELP and other opt-out words honored. | MVP | W |
| B7 | **Self-join by QR at the door / website**, with on/off, **snooze** (30/60/90 min), and party-size cap | MVP | W |
| B8 | **"On the way" remote state + "I'm here" check-in** (tap link or reply) | MVP | W |
| B9 | **Log quoted vs actual wait** for every party (feeds accuracy metrics and better quotes) | MVP | W |
| B10 | "You're next" pre-notification; "running late" reply extends grace once | v1 | W |
| B11 | Automatic **re-quote SMS** when the estimate shifts by 10 minutes or more | v1 | W |
| B12 | **Kiosk mode** on a second tablet for self check-in | v1 | Y, W |
| B13 | Public **"current wait" badge** on the website | v2 | W |
| B14 | Calibrated estimates per daypart from history, with confidence ranges | v2 | W |
| B15 | Google "Join waitlist" (partner required) | v2 / maybe | W |

## C. Availability engine (shifts, tables, pacing)

| # | Feature | Priority | Source |
|---|---|---|---|
| C1 | **Shifts / service periods**: days, open–close, slot interval (15 min) | MVP | OT-R, Y |
| C2 | **Turn times by party size** (e.g. 2 people = 75 min, 4 = 90, 6+ = 120), overridable per shift | MVP | OT-R, Y |
| C3 | **Pacing**: max covers and/or parties per slot | MVP | OT-R, Y |
| C4 | **Booking rules**: max online party size, booking window (days ahead), same-day cutoff | MVP | OT-R, Y |
| C5 | **Tables**: name, min/max covers, area, type, online-bookable flag | MVP | OT-R |
| C6 | **Blocks & closures**: block a table, time range, or whole date (holidays, private events) | MVP | OT-R, Y |
| C7 | **Hold back tables for walk-ins** (offline-only inventory) | MVP | OT-R, Y |
| C8 | **Table combinations** (predefined, e.g. T4+T5 = 8 covers) | v1 | OT-R |
| C9 | **Visual floor plan editor** (drag tables, areas/sections) | v1 | OT-R, C |
| C10 | **Holds that auto-release** X minutes before the shift | v1 | OT-R |
| C11 | Copy shift / calendar view for schedule setup; special-date overrides | v1 | Y |
| C12 | Multiple floor-plan layouts per shift (e.g. brunch vs dinner) | v2 | OT-R |
| C13 | Smart pacing / controlled overbooking learned from no-show history | v2 | C |

## D. Host stand (live service)

| # | Feature | Priority | Source |
|---|---|---|---|
| D1 | **Today's book**: reservation list by time, with search | MVP | OT-R, C |
| D2 | **Timeline / grid view** (tables × time) | MVP | OT-R |
| D3 | **Floor view** with live table status colors and drag-to-seat | MVP (simple) → v1 (visual) | OT-R, Y |
| D4 | **Actions**: arrive, seat, move table, finish, no-show, cancel, add phone booking, add walk-in | MVP | OT-R, C |
| D5 | **Auto-assign table suggestion** with manual override | MVP | OT-R |
| D6 | **Waitlist panel** on the same screen as reservations (one inventory) | MVP | W, Y ★ |
| D7 | **Real-time sync** across host tablet, manager laptop, kiosk | MVP | OT-R, L |
| D8 | **Visit / table status**: seated → ordered → mains → dessert → check dropped → paid → cleared (manual; POS-driven later) | v1 | OT-R, Y |
| D9 | **Printable shift sheet** fallback | MVP | Y |
| D10 | Server sections + cover balancing | v2 | OT-R |

## E. Guest profiles (CRM): owned by the restaurant

| # | Feature | Priority | Source |
|---|---|---|---|
| E1 | **Auto-created profile**, deduplicated by phone/email | MVP | OT-R, C |
| E2 | **Tags**: VIP, Regular, Allergy, + custom; filterable guestbook | MVP | OT-R, Y |
| E3 | **Guest notes** (permanent) vs **reservation notes** (one visit) | MVP | OT-R |
| E4 | **Visit history**, no-show count, late-cancel count | MVP | OT-R, Y |
| E5 | ★ **Restaurant-owned block list / "require card" flag** (instead of platform-wide bans) | MVP | OT-R, OT-D |
| E6 | **Returning-guest recognition**: pre-fill details, show visit count to host | v1 | OT-D |
| E7 | **Auto-tags** (Regular after N visits, Lapsed, Birthday month, No-show risk, Big party) | v1 | C |
| E8 | Spend per guest (via POS) and spend-based tags | v2 | OT-R |
| E9 | **Full CSV export** of guests and bookings, any time | MVP | C, Y |

## F. Communications (SMS + email)

> **Recommended stack (report 08):** **Twilio** SMS via a Messaging Service (or **Telnyx**, about half the price), behind a provider-agnostic interface. One local **10DLC** number with a Standard brand + Low-Volume Mixed campaign (about $61 one-time, $1.50–10/mo, **2–4 weeks to register, so start early**). **Postmark** for email from a subdomain with SPF/DKIM/DMARC. Never send mail directly from the Debian server. Estimated **about $140–230/month** at 3,000 reservations + 2,000 waitlist parties/month.


| # | Feature | Priority | Source |
|---|---|---|---|
| F1 | **Confirmation** (email + SMS) | MVP | all |
| F2 | **Reminder** (e.g. 24 hours before and/or same day) with **one-tap confirm/cancel link** ★ (links, not paid reply codes) | MVP | OT-D, C |
| F3 | **Editable message templates** with variables | MVP | OT-R |
| F4 | **Message log per reservation** (one thread for everything sent and received) | MVP | OT-R |
| F5 | **Transactional-only content** in reservation and waitlist SMS (no promotions) | MVP | W, C, N |
| F5a | **Signed, single-use, expiring tokens** for confirm/cancel links; links open a page with a button (link previews and email scanners must not trigger a cancel) | MVP | N |
| F5b | **Short links on the restaurant's own domain** (never bit.ly etc.) | MVP | N |
| F5c | **Every queued message has an expiry**, so a "table ready" text never goes out late after an outage | MVP | N |
| F5d | Reply "CANCEL" = **both** an SMS opt-out **and** a reservation cancellation request; handle both | MVP | N |
| F5e | Quiet hours for non-urgent messages (state mini-TCPA laws) | MVP | N |
| F6 | **Two-way SMS inbox** for reservations (e.g. "running 10 min late") | v1 | Y, OT-R |
| F7 | **Private post-visit feedback** (1–2 hours after), manager alert on low scores; neutral review link for **all** respondents (no gating; never ask for Yelp reviews) | v1 | C, Y |
| F8 | Birthday / anniversary / win-back email automation (separate marketing consent) | v2 | C |
| F9 | Missed-call text-back → later, an AI phone agent (buy, don't build) | v2 | C, Y |

## G. Payments & table holding: **decided: Square** (Stripe notes kept for reference)

> **New finding (report 09):** because the restaurant runs Square, **Square can do the same card-on-file + no-show-fee pattern** (Cards API with 3DS, later charge with `customer_id`), with **no dispute fee**. Card-on-file charges are 3.5% + 15¢ and online payments 2.9–3.3% + 30¢. Deposits show up in Square reporting, and a deposit can be issued as a **Square digital gift card** that the server redeems on the bill. **Stripe** has better hosted consent/setup tooling (Checkout `mode=setup`). **Owner decision: Square.** The card form is Square's Web Payments SDK with 3DS (`verifyBuyer` STORE), the card is saved with the Cards API, and fees are charged with `CreatePayment(card_id, customer_id)` after manager approval. The features below apply as written. Stripe object names are kept for reference.


| # | Feature | Priority | Source |
|---|---|---|---|
| G1 | **Policy engine**: per shift / date / party size choose **None · Card guarantee · Deposit · Prepay** | v1 | S, C |
| G2 | **Card guarantee (default)**: save card at booking via **Stripe Checkout `mode=setup`** (SetupIntent, `off_session`) | v1 | S |
| G3 | **No-show / late-cancel fee** charged off-session **only after manager approval**, idempotency key per reservation, within about 7 days | v1 | S |
| G4 | **Deposit** for large parties / peak nights; applied to the bill. With Square: **issue the deposit as a digital gift card** redeemed as a normal tender (fallback: "Other" tender; never a discount, which breaks tax and reporting). Refund per policy | v1 | S, SQ |
| G5 | **Full prepayment** for ticketed experiences (Checkout `mode=payment`), transferable / reschedulable | v2 | S |
| G6 | **Phone bookings**: text the guest a Stripe-hosted link. Staff **never** type in card numbers (keeps PCI at SAQ A). | v1 | S |
| G7 | **Consent capture**: unchecked box + versioned policy text + timestamp + IP saved with the reservation (dispute evidence) | v1 | S |
| G8 | **Handle `authentication_required`** failures by emailing the guest a pay link | v1 | S |
| G9 | **Webhooks**: setup_intent.succeeded, payment_intent.succeeded / payment_failed, charge.refunded, charge.dispute.created, checkout.session.completed/expired | v1 | S |
| G10 | **Dispute evidence pack** export (policy, consent, reminders sent, cancel log, staff no-show mark) | v1 | S |
| G11 | Auto-escalate repeat no-shows to "require card / deposit" | v1 | C |
| G12 | Authorization holds (`capture_method=manual`), only an option for bookings under 5 days out; **not default** | Skip/optional | S |
| G13 | Stripe Terminal / Tap to Pay at host stand | Skip (for now) | S |
| G14 | Stripe Connect | **Not needed** (single merchant) | S |

## N. Smart automation (the "OpenTable brain"): owner wants all of it

> OpenTable documents *what* these do (Smart Assign, auto-releasing holds, Table Automations, flexible turn controls, POS-driven status) but not *how*. The designs below are our own algorithm sketches from research report 10. Rules default to **suggest + host confirms**; automatic actions are opt-in.

| # | Feature | Priority | Source |
|---|---|---|---|
| N1 | **Smart table assignment**: score every table/combo (wasted seats, prefer single tables over combos, requested area, keep big tables for big parties, avoid unusable gaps, server balance, VIP/priority tables) and pick the best; host can override | MVP | AI, OT-R |
| N2 | **Automatic table combining** from **predefined combos** (owner defines which tables join); combos checked against pacing and conflicts | MVP | AI, OT-R |
| N3 | **Only offer times that can really be seated** (feasibility check against tables, turn times, pacing), not just "covers remaining" | MVP | AI |
| N4 | **Time-rule engine ("knows the time")**: one clock-driven engine running all time rules: | MVP | AI |
| | · release held/blocked tables at T−X min before shift or slot | MVP | AI, OT-R |
| | · release walk-in holds at shift start (configurable) | MVP | AI |
| | · same-day online cutoff (e.g. stop online booking 1 hour before) | MVP | AI |
| | · late-arrival alert at +X min; **assisted no-show** (host confirms) at grace end | MVP | AI |
| | · over-turn-time alert; upcoming-conflict alert ("T12 is booked at 8:00 but still occupied") | MVP | AI |
| | · large tables accept only big parties early, **loosen minimums** as service nears (OpenTable "Table Automations") | v1 | AI |
| | · auto-cancel unconfirmed bookings; fully automatic no-show | v1 (opt-in) | AI |
| N5 | **Walk-in seating suggestion**: best table that's free now *and* until the next booking | MVP | AI |
| N6 | **Turn-time countdown** on each seated table | MVP | AI |
| N7 | **VIP / allergy arrival alerts** to host | MVP | AI |
| N8 | **Re-optimiser**: reshuffle unseated bookings across tables to open space for new requests ("Tetris") | v1 | AI |
| N9 | **Pacing rules by occupancy**; **slot shaping** / minimum-turns-per-table targets (OpenTable flexible turn controls) | v1 | AI |
| N10 | **Learned turn times**: median of actual turns by party size × day-part, shown as *suggestions* (better with Square "paid" times) | v1 | AI, SQ |
| N11 | **Waitlist quotes simulated from the live floor** (predicted table-free times) + auto "table ready" prompt | v1 | AI, W |
| N12 | **No-show risk score** (rule-based: history, lead time, unconfirmed, party size) → require card / reminder escalation | v1 | AI, C |
| N13 | **Combos suggested from floor-plan adjacency** | v2 | AI |
| N14 | ML turn-time model (with guard-rails), conservative **overbooking** from predicted no-shows | v2 | AI |
| N15 | Course-level statuses and spend alerts (only if Square open-ticket events prove available) | v2 | AI, SQ |
| N16 | Infra prerequisites: **NTP on, restaurant time zone set, DST-safe scheduler**; serialised booking writes | MVP | AI, L |

## O. Multi-location (light, 2–5 locations)

| # | Feature | Priority | Source |
|---|---|---|---|
| O1 | `location_id` on every operational record (tables, areas, combos, service periods, turn-time rules, booking/payment rules, reservations, waitlist, visits, messages, audit) | Phase 1 (mock) / Phase 2 (DB) | owner |
| O2 | **Admin → Locations**: add/edit name, address, phone, time zone, hours & service periods, table layout, turn times (2–4 h defaults), booking rules, deposit / card-hold rules, Square location link | Phase 1 | owner |
| O3 | **Guest location picker** (skipped when a location's own link is used) | Phase 1 | owner |
| O4 | **Host/admin location switcher**; staff see only their assigned locations (Row-Level Security) | Phase 1 / Phase 2 | owner |
| O5 | **Guests shared across the group**; visit history shows the location | Phase 2 | owner |
| O6 | Each location → its own Square location; optionally its own SMS number | Phase 3 | SQ, N |
| O7 | **Not building:** brand/franchise hierarchies, regions, cross-location analytics suites, central call center | Skip | owner |

## H. Reporting

| # | Feature | Priority | Source |
|---|---|---|---|
| H1 | Covers by shift/day, booking source, no-show rate, cancellations | MVP (basic) | OT-R, C |
| H2 | Waitlist: quote accuracy, walk-away rate, conversion | v1 | W |
| H3 | Turn time actual vs target, seat delays | v1 | OT-R, Y |
| H4 | No-show fees collected / disputed; deposit totals | v1 | S |

## I. Staff, admin & security

| # | Feature | Priority | Source |
|---|---|---|---|
| I1 | **Roles**: Owner / Manager / Host (fee charging = manager+) | MVP | OT-R, Y |
| I2 | Per-staff login or PIN on shared tablet | MVP | OT-R |
| I3 | **Audit log** (who seated, cancelled, charged, edited) | MVP | OT-R, L |
| I4 | **Restaurant settings**: hours, blackout dates, party limits, policy text, time zone | MVP | C |

## J. Data & infrastructure (local-first for now)

| # | Feature | Priority | Source |
|---|---|---|---|
| J1 | **One on-prem server: the restaurant's Debian Linux box** running **self-hosted Supabase** (Postgres + Auth + Realtime) for **all locations**, with UPS + **4G/5G failover internet**; tablets and laptops are browsers on the restaurant network | MVP | L, owner |
| J2 | **Live updates** pushed to all screens (SSE or WebSocket) | MVP | L |
| J3 | **Postgres-ready schema**: UUIDs, money in cents, UTC timestamps + restaurant time zone + `service_date`, check-constrained enums, `location_id` everywhere (plus one organization) | MVP | L |
| J4 | **No double-booking**: transactional writes, optimistic version column, idempotency keys | MVP | L |
| J5 | **Works when the internet drops**: book and waitlist keep working on the restaurant network; SMS/email/Stripe actions go into an **outbox queue** and send on reconnect | MVP | L |
| J6 | **Never store card data**, only Stripe IDs (customer, payment method, intent) | MVP | S, L |
| J7 | **Encrypted, automatic, off-machine backups** + periodic restore test; full-disk encryption on the server | MVP | L |
| J8 | Seed / fake data generator for development | MVP | L |
| J9 | Privacy: retention policy, guest deletion via anonymisation | v1 | L, C |
| J10 | **Cloudflare Tunnel** (`cloudflared` on Debian) exposes the public booking page + webhook endpoints (Stripe/Square/SMS). **Cloudflare Access** protects the staff/admin UI; webhook paths stay public but signature-verified, excluded from Access and **Bot Fight Mode off** (it can't be bypassed per-path). WebSockets/SSE work through the tunnel. No inbound ports opened. | MVP | owner, L, N, SQ |
| J11 | Health monitoring + alert if the server or tunnel goes down (guests can't book then); static "call us" fallback page on Cloudflare | MVP | owner |

## K. Integrations

| # | Feature | Priority | Source |
|---|---|---|---|
| K1 | SMS provider (**Twilio** or Telnyx) with **10DLC** registration; email via **Postmark** | MVP | W, C, N |
| K2 | Stripe | v1 | S |
| K3 | Google Business Profile "Book" link | MVP | C |
| K4 | Reserve with Google (via partner) | v1–v2 | C |
| K5 | **Square: guest sync**: match Square Customers ↔ our Guests by phone/email; write our tags/fields onto Square profiles (custom attributes). Keep SMS/marketing **consent in our system** (Square doesn't expose it) | v1 | SQ |
| K5a | **Square: "Paid" + spend** via `payment.updated` / `order.updated` webhooks → mark Visit paid, table-free-soon, spend to guest profile | v1 | SQ, AI |
| K5b | **Order ↔ Visit matching**: Square customer ID, check-name convention ("T12 Smith"), deposit gift card, or a host one-tap **"unmatched checks" tray** | v1 | SQ |
| K5c | **Limits:** Square's public API has **no tables, floor plan, course or check-dropped status**, and we can't push a check onto the POS. Seated comes from our host app; cleared is a host tap or timer. Every automation keeps a **manual button**. | — | SQ |
| K5d | Square auth: personal access token for MVP → **OAuth with minimal scopes** for v1; webhook HMAC verified against the **exact registered URL** (not rebuilt behind the tunnel); duplicate-event handling + **reconciliation poller** | v1 | SQ |
| K5e | **Offline POS**: payments may upload up to 72 hours late, so never infer no-show/unpaid from missing Square data | v1 | SQ |
| K5f | Square Loyalty for reservation guests; Gift cards to sell experiences | v2 | SQ |
| K6 | Email-marketing export (e.g. Mailchimp) | v2 | OT-R |

## L. Compliance checklist

- **Accessibility:** WCAG 2.1 AA booking page (food service was about 21% of 2025 ADA web lawsuits). (C)
- **SMS:** transactional texts have separate consent from marketing texts; STOP/CANCEL/REVOKE/etc. honored (FCC 2025 rule, **narrowed by a Sept 2026 FCC order**: an opt-out from informational texts covers only that category; verify the effective date); 10DLC registered; no promotions inside waitlist/reservation texts; quiet hours. (W, C, N)
- **Email:** SPF, DKIM, DMARC; one-click unsubscribe on marketing email (Gmail/Yahoo sender rules). (N)
- **Reviews:** no review gating; never solicit Yelp reviews. (C)
- **Payments:** PCI SAQ A (Stripe-hosted fields only); clear policy disclosure + stored consent. (S)
- **Privacy:** privacy notice; CCPA/GDPR-style access/delete handling; retention limits. (C, L)

## M. Deliberately skipped

Diner marketplace and discovery · public review platform · platform loyalty points · per-cover billing · enterprise chain features (multi-location is in, but kept light; see O) · native iOS/Android apps (PWA + SMS is enough) · custom ML wait model (revisit after ~6 months of data) · GPS geofencing · paid "skip the line" · marketing SMS blasts · building our own AI phone agent · drag-and-drop email campaign builder.

---

## Phased roadmap summary

```
MVP  ─ Replace the paper book & phone (online booking via Cloudflare Tunnel from day one)
       booking page + widget · shifts/pacing/turn times · tables + predefined combos
       smart table assignment · time-rule engine (releases, cutoffs, late/no-show alerts)
       host view (list + timeline + countdowns) · walk-in & remote waitlist with SMS
       confirmations/reminders with signed links (Twilio + Postmark) · guest profiles
       roles + audit log · CSV export · Debian server + live sync + outbox · backups · health alerts

v1   ─ Protect revenue, start retention
       card guarantee / deposits / fee charging (Square or Stripe) · Notify-me (sequential hold)
       Square: guest sync, Paid + spend webhooks, deposit gift cards · re-optimiser
       learned turn times · live-floor waitlist quotes · no-show risk score · occupancy pacing
       visual floor plan + combinations · seating areas · auto-tags · private feedback
       two-way SMS inbox · kiosk · reports

v2   ─ Grow
       prepaid experiences · adjacency combos · ML turn times · overbooking · marketing automation
       Reserve/Join with Google · phone AI (bought) · multi-language
```

## Open decisions: mostly resolved Dec 11 (see [`PLAN.md`](./PLAN.md) §2 and §6)

**Decided:** TypeScript / Next.js · Supabase (self-hosted on Debian, Postgres) · Square for holds and deposits · table locks in the DB (exclusion constraint) · 3-phase build.

<details><summary>Original list</summary>


1. **Stack language:** Node/TypeScript vs Python (both fit the data plan).
2. **SQLite or Postgres on the Debian server?** Online booking is in the MVP via Cloudflare Tunnel, which pushes toward **Postgres from day one** (native on Debian, stronger overlap constraints for no-double-booking).
3. ~~Is online guest booking in the MVP?~~ **Decided: yes, via Cloudflare Tunnel to the Debian server.**
4. **Table model:** assign a table at booking (strict) vs pacing-only, assigning at arrival.
5. **Default no-show protection:** card guarantee for all, or only large parties / peak nights?
6. **Notification budget:** about $140–230/mo estimated (see F).
7. ~~Server hardware~~ **Decided: the restaurant's Debian server.**
8. ~~POS~~ **Decided: Square.** Still open: **Square vs Stripe** for card holds and deposits. The research leans **Square** (one processor, no dispute fee, deposit-as-gift-card on the bill).
9. **Twilio or Telnyx** for SMS (Telnyx saves about $75–90/mo; Twilio has better docs and tooling). **Start 10DLC registration early** (2–4 weeks).
10. **Which smart automations run fully automatically** vs "suggest, host confirms" (default: suggest).

</details>
