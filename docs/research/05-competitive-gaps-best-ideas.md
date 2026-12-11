# 05: Competitive Gaps and Best Ideas from the Wider Market

*Research only. No code. Prepared 2026-12-11.*

> **Method and limits.** Built from web searches run in Dec 2026. Direct page fetches were blocked by the session's network proxy (restaurantdive.com, exploretock.com and spectrumnews1.com all failed to resolve), and the search tool refuses reddit.com. That means **no Reddit threads were read directly**. The "owner wishlist" section relies on trade press, G2/Capterra reviews, and news coverage. Most numbers come from **vendor marketing** (Tock, SevenRooms, Toast, Eat App, Hostie and others), which has an obvious bias, and they are flagged where it matters. Anything written from general knowledge without a source this session is marked **(unverified)**.

---

## 1. Summary

1. **The "best of both worlds" is mostly about owning the guest relationship.** OpenTable sells discovery but charges per network cover. Yelp sells a flat-fee tool attached to its review and discovery audience. Neither gives an independent restaurant full, unconditional control of its guest list. The biggest structural opportunity is a **direct-booking system the restaurant owns**, connected to discovery channels (Google Reserve, the restaurant website, Instagram) rather than dependent on a marketplace.
2. **The market is shifting toward lock-in, which makes ownership more valuable.** OpenTable's client terms updated **April 16, 2026** ask restaurants to make OpenTable their "system of record" for reservations, tables and guests. Coverage reports operator anxiety, a complaint to the Washington AG, and claims about OpenTable data ownership. Separately, **Amex merged Tock into Resy** (announced Feb 24, 2026), sunsetting the Tock consumer app. Fewer, larger, card-network-aligned platforms mean less leverage for a single independent restaurant.
3. **Deposits and prepayment are by far the strongest no-show lever.** Tock's self-reported Dec 2023 to Mar 2024 no-show rates were 0.9% prepaid, 1.7% deposit and 3% card hold, against an industry baseline commonly cited at 10 to 15%. SMS reminders help more modestly. The one sourced figure with a sample size is about 16% lower no-shows (observational). Fees nobody enforces don't work.
4. **Features worth stealing, in priority order for a single independent restaurant:** a self-serve cancellation waitlist (Resy Notify), optional deposits or prepaid "experiences" for special nights (Tock), auto-tags plus a simple guest CRM (SevenRooms), a combined walk-in waitlist with SMS "table ready" (Toast Tables, Yelp), and a free **Reserve with Google** button through a partner integration.
5. **Compliance traps to design around from day 1:** WCAG 2.1/2.2 AA booking flow (food service was about 21% of 2025 ADA digital lawsuits per UsableNet); separate SMS consent for transactional and marketing messages, plus 10DLC registration; **no review gating** (Google policy, plus FTC Consumer Review Rule risk); and **never ask for Yelp reviews** (Yelp solicitation penalties).
6. **Recommended path:** a week-1 MVP that replaces the paper book and phone (direct booking page, host view, walk-in waitlist with SMS, confirmations and reminders, guest notes, CSV export). Then v1 for revenue protection and retention (card holds and deposits, Notify-style waitlist, auto-tags, private post-visit feedback, Reserve with Google). Then v2+ for marketing and experiences.

---

## 2. Comparison Table: OpenTable vs Yelp Guest Manager

Pricing is volatile and the sources conflict. **Get written quotes.** OpenTable's own pricing page reportedly showed "Contact us" instead of prices in Oct 2026.

| Dimension | OpenTable (for Restaurants) | Yelp Guest Manager (Yelp for Restaurants) |
|---|---|---|
| **Core product** | Reservations, table management, guest CRM, marketing email, reviews, "Experiences" and deposits | Reservations, waitlist (in-house and online), table management, guest comms, Kiosk, **Yelp Host** AI phone assistant |
| **List price (reported)** | Basic about $149/mo, Core about $299, Pro about $499 (aggregators). Older captures show Basic $39 and Core $249. | Basic about $99/mo (up to 500 booked covers), Plus about $299/mo (adds Olo integration) per G2. FitGap lists $129 including an iPad. |
| **Per-cover fees** | Yes, on **network** covers (diners found via OpenTable site, app or affiliates): about $1 to $1.50 per seated cover depending on plan. Own-website covers are free on Core/Pro and about $0.25 on Basic (or a $49/mo flat add-on). Possible 2% fee on deposits and prepaid since early 2026 (unconfirmed). | Reported as **no cover fees**. Yelp's own comparison contrasts itself with "$1 to $1.50 per network cover" (Yelp marketing). |
| **Discovery** | Largest dedicated diner reservation network in the US (unverified as a ranking). Diner points and loyalty program (unverified). Verified-diner-only reviews. | Yelp's review and search audience. "Reserve" and "Join Waitlist" buttons on the Yelp listing. Yelp Host answers phone calls. |
| **Reviews** | Verified diners only. Diners can leave **private feedback** visible only to the restaurant, answerable only by private reply (per Marqii's guide and an older OpenTable release). | Public Yelp reviews. Yelp **forbids businesses from soliciting reviews**. |
| **Waitlist** | Waitlist exists (details covered by other agents). | Strong: online waitlist, real-time diner progress (including iPhone lock screen), auto-removal of unresponsive parties. |
| **Data ownership** | Says restaurant-entered data is owned by the restaurant (AU page). EU/UK: restaurant is controller, OpenTable is processor. **2026 terms** add a "Global Data Appendix", and some coverage claims customer data is owned by OpenTable. New restaurants reportedly get 7 days to verify IP addresses or guest data is obscured. | No public Yelp documentation found on Guest Manager data export or ownership. **Unknown; ask Yelp in writing.** |
| **Contracts** | 2026 terms: **auto-renewing 12-month term** for new agreements, plus the "system of record" requirement. | Monthly subscription reported (unverified). Bundled suite pricing. |
| **Integrations** | Square POS (two-way sync), Toast and others (unverified), Yelp Host now syncs with OpenTable. | Olo (Plus tier), Punchh loyalty, OpenTable sync via Host. |
| **Best for** | Restaurants that need marketplace discovery and can absorb per-cover fees. | Walk-in-heavy and waitlist-heavy restaurants that want flat pricing and already get Yelp traffic. |

**Takeaway for this build:** OpenTable's value is its **network**. Yelp's value is **flat pricing plus waitlist plus Yelp audience**. A self-owned system can match the operator tooling of both for a fraction of the cost. It can't match either network, so it should **plug into free discovery** (Google Reserve, the website, Instagram link, QR codes) and keep a marketplace listing optional.

---

## 3. Data Ownership: Why Owning Your System Matters

**What each platform says**
- **OpenTable:** "Any data entered by a restaurant into their OpenTable system is owned by the restaurant." The restaurant can create, change, delete, share or export it (OpenTable AU page). The UK/EU framing is controller (restaurant) and processor (OpenTable). OpenTable shares guest email and opt-in status with US restaurants, and diners opt out of restaurant marketing via the email or the restaurant.
- **The catch:** diners who book through the OpenTable **network** are also OpenTable's customers. The 2019 client agreement tightened control over that data, which led to a dispute with SevenRooms and a reported $250/restaurant/month fee for running both systems (NRN, Fortune, WSJ via Restaurant Dive). The **April 2026** update requires the "system of record" designation, citing scraping and "replicating bookings". Coverage reports operator concern about cost, multi-platform conflicts, and claims that OpenTable owns customer data even when the booking came through another platform (Spectrum News headline as summarized by search; the article itself could not be fetched).
- **Yelp:** no public statement found on export or ownership for Guest Manager. Treat it as **unknown** until a contract clause says otherwise.
- **SevenRooms, Toast, Resy** all market "your data stays yours". Resy publishes data-transfer instructions. Toast has a "Guestbook" guest report export.

**Why it matters for a single independent restaurant**
1. **Portability:** a guest list locked in a vendor makes switching vendors painful. That is leverage the vendor uses at renewal time, and the new auto-renewing 12-month terms make it worse.
2. **Marketing rights:** platform-sourced guests may carry opt-ins that belong to the platform, not the restaurant. A self-owned system records **first-party consent** per guest, per channel, with timestamp and source.
3. **No "steering":** marketplaces can show your diners other restaurants (a common vendor and competitor claim, e.g. Hostme's blog; treat as sales messaging).
4. **Data is the asset:** visit history, spend (via POS), preferences and allergies, and occasions are what make the "regulars" experience possible.

**Design principles for this build**
- One-click **full CSV/JSON export** of guests, visits, tags and consents. Make it a feature, not a support ticket.
- Store consent records (channel, purpose, timestamp, source page, IP or user agent) separately from contact info.
- If a marketplace is ever added, keep a clear field for "source channel" and honor that channel's terms for those guests.

---

## 4. Best Ideas to Steal (by Competitor)

Ratings: **Must** = high value for a single independent restaurant. **Nice** = worth it later. **Skip** = enterprise or group-oriented.

### Resy / ResyOS (Amex; now absorbing Tock)
- **Notify (Must):** a self-serve "future waitlist". Guests pick a date and time range and get alerted (app or email) when a matching slot opens from a cancellation. Staff can add guests manually (Resy requires an email). This directly fills cancellations. Our version: **SMS and email, first-to-claim with a short hold window.**
- **Priority Notify for cardholders:** Amex-specific. The steal-able idea is **"regulars get first dibs"**: notify tagged VIPs N minutes before everyone else.
- **Tiered experiences and prepaid bookings** are moving into Resy from Tock.
- Pricing (reported, unverified): Platform about $249/mo, Platform 360 about $399/mo (Capterra CA).

### Tock (being merged into Resy, 2026)
- **Prepaid "tickets" and experiences (Must for special nights):** sell tasting menus, holiday seatings, wine dinners and chef's counter seats like event tickets. Tock's reported no-show rates: 0.9% prepaid, 1.7% deposit, 3% card hold (Dec 2023 to Mar 2024, self-reported).
- **Deposit sizing heuristic:** 10 to 15% of predicted check average (Tock guidance).
- **Flexible per-date policy:** prepay on Valentine's and NYE, card hold on Fridays, nothing on Tuesdays. Make the policy a property of the **shift or date**, not a global setting.
- **Transferable reservations (Nice, unverified for Tock):** let a guest transfer a booking to a friend instead of cancelling.
- Tock commission on prepaid reportedly about 2% (vendor blog). A self-built system pays only processor fees.

### SevenRooms
- **Auto-tags (Must):** rule-based tags applied automatically, e.g. "VIP: 5+ visits", "Big spender: avg check > $X", "Lapsed: no visit in 90 days", "Birthday this month", "Positive reviewer", "No-show x2". This is the cheapest way to make hosts look like they remember everyone.
- **Guest profiles linked from direct booking:** every booking auto-merges into a profile (match on phone or email).
- **Behavior-triggered email:** welcome after first visit, win-back after N days, birthday. Vendor case studies (self-reported) claim large incremental revenue from automated emails.
- **Direct booking channels:** booking from website, Instagram, Google. "No cover fees" is SevenRooms' pitch against OpenTable.
- Too heavy for a single venue overall (G2 reviewers call it expensive for small restaurants), but the **ideas** are the right ones.

### Toast Tables
- **Waitlist plus reservations in one host app**, with SMS notify, tablet host app, and web admin (Plus tier).
- **Flat monthly pricing with zero per-cover fees** (reported $50 to $75/mo basic, $199/mo Plus; conflicting figures elsewhere).
- **POS linkage (Nice):** seat a table and the POS check is associated with it, so spend flows back to the guest profile. Worth a v2 integration if the restaurant runs Toast or Square.
- Online waitlist and booking links **surface on Google**.

### Square
- Square Appointments is **not** a restaurant table system. Square restaurants use OpenTable or SevenRooms integrations (needs Square for Restaurants Plus/Premium for SevenRooms). The idea to steal: **POS ticket auto-created when a party is seated**, and spend synced back to the guest. If the owner runs Square, the Square API is a natural v2 integration.

### Reserve with Google
- **Must (v1):** the "Reserve a table" button on Google Search and Maps, with real-time availability. **Google charges no per-booking fee**, but you must go through an approved **partner** (TouchBistro, Tableo, resmio, CoverManager and others). Some partners have free tiers (Tableo: 100 free covers/mo; resmio: 30-day free).
- **Implication:** a self-built system **cannot directly** become a Google Reserve partner without meeting Google's Actions Center partner integration requirements (onboarding, feeds, booking server API; generally aimed at platforms). **Options:** (a) link the Google Business Profile "Reservations" URL to the own booking page (simple; unverified as still supported in all regions), (b) use a cheap partner only as a feeder that syncs into the owned system, (c) apply to the Actions Center later.

### Eat App
- Free tier (30 to 100 covers depending on source), paid from about $119/mo (dated). Steal-able: **simple, mobile-first host UI**, and a **free tier for tiny volumes**, which signals that the core tooling is commodity.

### Tablein
- Built for small restaurants. About $49 to $177/mo, or per-reservation overage of €0.30. **Email and SMS reminders included on every plan.** Floor plan editor with unlimited areas. Steal: **reminders are table stakes, not an upsell**, and the floor plan editor is simple.

### Yelp (beyond the comparison)
- **Waitlist auto-removal of unresponsive parties**, **live position tracking** for diners (lock screen, Live Activities), and **Yelp Host** AI phone answering (1M+ calls; captures requests, texts a waitlist link). An AI phone agent is a v2+ idea. The MVP version is "text me a booking link" auto-reply for missed calls (unverified as a best practice, but low cost).

### OpenTable (beyond the comparison)
- **Private feedback channel** visible only to the restaurant, which doesn't affect the public rating, with private reply. This is the model for our post-visit survey.

---

## 5. No-Show Reduction Tactics and Measured Effectiveness

Industry baseline no-show rate: **commonly cited 10 to 15%** (Globe and Mail), sometimes over 20% (Business Insider). Treat as rough.

| Tactic | Reported effect | Evidence quality | Notes for our build |
|---|---|---|---|
| **Prepayment / tickets** | 0.9% no-show (Tock, Dec 2023 to Mar 2024). Basecamp exec reported 0.13% after switching to Tock (2017). | Vendor self-report | Best for set menus and events. Friction lowers conversion for everyday dining. |
| **Deposits** | 1.7% (Tock). HIDE + SEEK no-shows down 50% with deposits (Tock case study). | Vendor self-report | 10 to 15% of expected check. Apply to the bill. Refundable up to a cutoff. |
| **Card hold / card on file + no-show fee** | 3% (Tock). About 22% of US venues charge cancellation fees, averaging $52 (SevenRooms). | Vendor | **Enforcement gap:** owners rarely charge (Business Insider 2015), cards on file fail (Philadelphia report), and charging has a reputational cost. A $75 fee still saw 6 to 8 NYE no-shows (Star Tribune). Use **Stripe SetupIntent / saved payment method** to charge later (unverified implementation detail). |
| **SMS reminders** | About 16% lower no-show with a delivered SMS reminder (46,884 reservations, 257 restaurants; observational; primary URL not retrieved). Vendor claims run 27% to 70% and are unverifiable. Zonal: 36% of no-shows say a reminder would have brought them. | Mixed | **Must in MVP.** Send 24h before and 2 to 3h before. |
| **Two-way confirmation** ("Reply C to confirm, X to cancel") | Not separately quantified in sources | (unverified) | Turns silent no-shows into **early cancellations** that feed the Notify waitlist. Highest leverage pairing. |
| **Easy one-tap cancel/modify link** | Not quantified | (unverified) | Reduces "too awkward to call" no-shows. |
| **Notify / waitlist backfill** | Doesn't reduce no-shows but recovers the revenue | Resy feature | Pairs with confirmations. |
| **Blacklists / no-show flags** | Tock's founder publicly argued **against** shared blacklists (Medium) | Opinion | **Internal-only** flag ("2 no-shows: require card"). No shared or public lists (privacy and defamation risk, unverified). |
| **Overbooking / pacing buffer** | Not quantified | (unverified) | v2: per-shift overbook allowance learned from history. |

**Recommended default policy engine:** per shift or date, choose `none | card hold | deposit | prepay`, with a cancellation cutoff (e.g. 24h), a fee amount, and an auto-escalation rule (a guest flagged "no-show x1" needs a card hold next time).

---

## 6. Guest Communications and Marketing

**Transactional (MVP):**
- Booking confirmation (email plus SMS), 24h reminder with confirm/cancel, same-day reminder, "running late?" reply handling, modification and cancellation receipts, and waitlist "table ready" SMS.

**Relationship and marketing (v1 to v2):**
- **Birthday and anniversary:** capture an *optional* date at booking ("Celebrating something?") and send a message about 2 weeks before inviting a booking. Search found **no outcome data** on birthday emails; it is widely used (Punchh, Birdeye, SevenRooms) but effect sizes are unverified.
- **Occasion prep for staff:** the occasion flag shows on the host view and chit ("Anniversary: comp dessert?").
- **Post-visit private feedback:** send 1 to 2h after the meal (Olo guidance). Short survey (1 to 5 rating plus a comment) **sent to every guest**. Low scores alert the manager for service recovery.
- **Public review prompts: be careful.**
  - **Google:** soliciting reviews is allowed, but **"selectively soliciting positive reviews" (review gating) is prohibited**. Ask *everyone* or no one. Never route only happy guests to Google.
  - **FTC Consumer Review Rule** (effective Oct 21, 2024): prohibits review suppression. Law-firm analysis of the Dec 2025 FTC warning letters calls review-gating tools "high-risk". Vendors acting on your behalf create liability for you.
  - **Yelp:** **do not ask for Yelp reviews at all**, including links in surveys or emails. Penalties include search-ranking demotion and Consumer Alerts. "Find us on Yelp" stickers are OK.
  - **Safe design:** the survey thank-you page offers a Google review link to **all** respondents regardless of score. Private feedback is a parallel channel, never a gate. No Yelp link.
- **Re-engagement:** auto-tag "Lapsed 60/90 days" and send a win-back email. Also "new menu" or "patio open" broadcasts to opted-in guests only.
- **Notify alerts for regulars first** (see Resy).

---

## 7. Compliance Basics (not legal advice; confirm with counsel)

### Accessibility (ADA / WCAG)
- No final DOJ **Title III** web rule for private businesses. DOJ's Title II rule (state and local governments) uses **WCAG 2.1 AA** and is the de facto benchmark. Commentators advise targeting 2.1 AA or 2.2 AA.
- **Litigation risk is real:** UsableNet counted 5,114 digital accessibility lawsuits in 2025, **21% food service**. EcomBack counted restaurants and F&B at 30.5% of H1 2025 federal suits. Repeat defendants are common.
- **Booking-flow specifics** (from WCAG generally; unverified as litigation-specific):
  - Accessible date picker (keyboard operable, plus a text-entry fallback)
  - Time slots as real buttons with labels
  - Visible focus
  - Color contrast at least 4.5:1
  - Errors announced to screen readers
  - No CAPTCHA without an alternative
  - Timeouts on card holds announced and extendable
  - 44px touch targets
  - Works at 200% zoom
- Include an "accessibility needs" field (wheelchair, high chair, step-free) and a seating attribute on tables. This is useful operationally too.
- Don't rely on accessibility overlay widgets (unverified; commonly criticized).

### Privacy (CCPA / GDPR basics)
- **CCPA/CPRA** applies if a business has **over $26.625M in annual gross revenue** (2025 CPI-adjusted, worldwide revenue), OR buys/sells/shares personal information of **100k+ consumers/households**, OR gets 50%+ of revenue from selling or sharing PI. A single restaurant is **likely out of scope** on revenue. Still adopt the practices: a privacy notice, deletion on request, no selling data, and care with ad pixels, since "sharing" for ads counts (unverified nuance).
- **Other US state laws** (Colorado, Virginia, Texas and others) have their own thresholds (unverified specifics).
- **GDPR** (if serving EU/UK guests or located there) (unverified summary): lawful basis per purpose (contract for bookings, consent for marketing), data minimization, retention limits, access and erasure rights, and a processor agreement with each vendor (SMS, email, payments).
- **Card data:** never store card numbers. Use a processor's tokenization (Stripe or Square) to stay in the lowest PCI scope (SAQ A) (unverified detail).
- **Sensitive fields:** allergies and accessibility needs can be health-adjacent. Restrict who sees them and don't use them for marketing (unverified best practice).

### SMS and email
- **TCPA:** transactional and informational texts (confirmations, reminders) need **prior express consent**. Providing a number while booking has been held sufficient by at least one court (JD Supra summary). **Marketing texts need prior express *written* consent.** Keep marketing content **out of** transactional texts.
- **Separate opt-ins:** "Text me about my reservation" (required for SMS reminders) vs "Send me offers and news" (optional, unchecked by default).
- **10DLC:** register the brand and **separate campaigns** for transactional and marketing traffic with your SMS provider (Twilio or similar). Carriers can block unregistered or mixed traffic even if TCPA consent is fine.
- Honor STOP/HELP keywords. Distinguish STOP-all from opting out of marketing only. Respect quiet hours (commonly 8am to 9pm recipient local time; some states stricter) (unverified).
- **CAN-SPAM (email)** (unverified summary): working unsubscribe, honored within 10 business days; physical postal address; no deceptive subjects. Transactional emails are exempt from most of these but shouldn't carry heavy promotion.

---

## 8. Owner Wishlist and Frustrations

*Reddit was inaccessible to both search and fetch in this session. The following comes from trade press, review sites, and vendor "problems" posts. Direct Reddit and forum validation is a recommended follow-up (e.g. ask the owner to share threads, or interview 3 to 5 local owners).*

**Top frustrations (sourced)**
1. **Per-cover fees on busy nights.** "Prohibitive fees" drove restaurants away from OpenTable (Houston Press, Atlanta Magazine, Toronto via blogTO, Philadelphia Inquirer). A G2 reviewer calls OpenTable "expensive, particularly for a small independent restaurant". The sharpest complaint: **paying network fees for diners who were already looking for you** (vendor claim).
2. **Loss of control over guest data**, and now the **2026 "system of record" mandate**: cost, labor, conflict with multiple platforms, and a short IP-verification window.
3. **Lock-in contracts:** new 12-month auto-renewing terms.
4. **No-shows**, plus fees that are hard to enforce and reputationally costly.
5. **Double bookings** from sync delays across channels and manual entry (Eat App blog). This argues for **one source of truth**, which a self-owned system provides if every channel writes into it.
6. **Complexity and cost of "enterprise" tools** for small venues (SevenRooms G2: "too expensive... lacks flexibility for smaller establishments"; ResDiary Capterra: "overcomplicated", "unintuitive").
7. **Feature-gating:** basic things like remote access, reminders and export locked to higher tiers (Toast remote access is Plus-only; general "lower-tier export" complaints).

**Inferred wishlist** (synthesis; partly unverified):
- Flat, predictable cost with **zero per-cover fees**
- **Own and export** the guest list anytime
- A dead-simple host screen that works on an iPad during a slammed Friday, with **walk-ins and reservations in one view**
- Text reminders and "table ready" texts included
- A deposit or card hold toggle for big nights only
- Fill cancellations automatically
- Know regulars and allergies at a glance
- A Google "Reserve" button
- Fewer phone calls (online modify and cancel; missed-call text-back)
- No contract lock-in

---

## 9. Phased Roadmap Recommendation

Guiding principle: **replace the paper book and phone first, protect revenue second, grow repeat business third.** Every phase must keep one source of truth and a full export.

### MVP (usable in week 1)
- **Direct booking page** (mobile-first, WCAG 2.1 AA): party size, date and time slots, name, phone, email, notes (occasion, allergies, accessibility), two separate consent checkboxes (reservation SMS; marketing, unchecked).
- **Capacity model:** simple. Shifts, slot interval, max covers per slot or pacing, plus a table list with sizes. No drag-and-drop floor plan yet.
- **Host view** (tablet): today's book by time, seat / no-show / cancel / complete buttons, add phone bookings, **walk-in waitlist** with quoted time and SMS "your table is ready".
- **Automatic comms:** confirmation (email and SMS), 24h reminder with **reply-to-confirm/cancel**, one-tap cancel/modify link.
- **Guest records:** auto-created and deduped by phone/email; visit count; notes; manual tags; no-show count.
- **Admin:** hours and blackout dates, party-size limits, cancellation-policy text.
- **CSV export** of guests and bookings.
- **Compliance basics:** privacy notice, 10DLC transactional registration, STOP handling.
- *Out of scope:* payments, marketing, integrations.

### v1 (weeks 2 to 8): protect revenue and start retention
- **Card hold / deposit / prepay policy engine**, set per date or shift, via Stripe or Square tokenization. Auto-escalate for repeat no-shows.
- **Notify-style cancellation waitlist:** guests pick a date and time range, get alerted on openings with a first-to-claim hold window, and VIPs get alerted first.
- **Auto-tags:** VIP, regular, lapsed, birthday month, no-show risk, big party, allergy.
- **Private post-visit feedback** to every guest, with manager alert on low scores. Neutral Google review link for all respondents. Never Yelp.
- **Reserve with Google** via Business Profile link (and evaluate a partner feeder).
- **Remote/web admin**, basic reports (covers, no-show rate, source channel, waitlist conversion).
- **Visual floor plan** with table combining.
- Guest-facing **live waitlist position** page (Yelp-style).

### v2+ (later): growth and differentiation
- **Marketing automation:** birthday/anniversary, win-back for lapsed guests, new-menu broadcasts (written-consent SMS campaign plus email). Segment builder over tags.
- **Prepaid experiences / ticketed events** (tasting menus, wine dinners, holidays) à la Tock.
- **POS integration** (Square or Toast): auto-open check on seat, spend back to profile, spend-based tags.
- **Smart pacing / overbooking** learned from historical no-show rates; turn-time predictions per party size.
- **AI or automated phone handling** (missed-call text-back first, then voice agent à la Yelp Host).
- **Optional marketplace syndication** (OpenTable/Yelp/Resy) only if discovery demand justifies it, with careful reading of "system of record" terms. This may be incompatible with OpenTable's 2026 terms.
- Transferable reservations, gift cards, loyalty perks for regulars.
- Multi-language booking page; full WCAG 2.2 AA audit.

---

## 10. Sources

**Pricing and comparison**
- Capterra OpenTable vs Yelp: https://www.capterra.com/compare/17313-130358/OpenTable-for-Restaurants-vs-Yelp-Reservations
- G2 OpenTable vs Yelp Guest Manager: https://g2.com/compare/opentable-for-restaurants-vs-yelp-guest-manager
- G2 Yelp Guest Manager pricing: https://g2.com/products/yelp-guest-manager/pricing
- FrontDeskReview Yelp Guest Manager pricing: https://frontdeskreview.com/software/restaurant-reservation/yelp-guest-manager.md
- FitGap Yelp Guest Manager: https://us.fitgap.com/products/yelp-guest-manager
- GetApp Yelp Guest Manager: https://www.getapp.com/all-software/a/yelp-guest-manager/
- Eat App, Yelp vs OpenTable: https://restaurant.eatapp.co/blog/yelp-vs-opentable
- Eat App, OpenTable alternatives: https://restaurant.eatapp.co/blog/opentable-alternatives
- Hostme, OpenTable alternatives 2026: https://www.hostmeapp.com/blog/6-best-opentable-alternatives-for-restaurants-in-2026
- SevenRooms, OpenTable alternatives: https://sevenrooms.com/blog/opentable-alternatives/

**Data ownership and 2026 OpenTable terms**
- OpenTable Guest Data & Security: https://restaurant.opentable.com/?p=80424
- NRN, OpenTable tightens control (2019): https://www.nrn.com/restaurant-operations/opentable-tightens-control-on-consumer-information
- Fortune (2019): https://www.fortune.com/2019/03/15/opentable-data
- Hospitality Tech, data ownership debate: https://hospitalitytech.com/debate-who-owns-restaurants-data-heats-opentable-makes-changes
- Restaurant Dive, restaurants respond to OpenTable terms (fetch blocked; via search): https://www.restaurantdive.com/news/restaurants-respond-opentable-client-agreement-updates-concerns/817594/
- Restaurant Dive, primary table management: https://www.restaurantdive.com/news/open-table-client-agreement-updates-primary-table-mangement/815706/
- Restaurant Business, OpenTable will require primary system: https://www.restaurantbusinessonline.com/technology/opentable-will-require-restaurants-make-it-their-primary-reservations-system
- Spectrum News, OpenTable new terms (fetch blocked; via search): https://spectrumnews1.com/ca/la/business/2026/07/14/opentable-new-terms
- Yahoo/Seattle coverage: https://finance.yahoo.com/economy/policy/articles/opentable-rules-seattle-business-leader-110037258.html
- QSR.pro analysis: https://qsr.pro/articles/opentable-system-of-record-mandate-reservation-wars-doordash-resy-2026
- Hostme, reservation system handing guests to competitors: https://www.hostmeapp.com/blog/your-reservation-system-may-be-handing-your-guests-to-your-competitors
- Resy data transfer: https://helpdesk.resy.com/en_us/data-transfer-instructions-BkD17zouu.md
- Toast Guestbook export: https://support.toasttab.com/en/article/Access-Your-Guest-Data-with-the-Guest-Report

**Competitors**
- Resy Notify: https://helpdesk.resy.com/what-is-notify-and-how-does-it-work-BJrJzPQLu
- ResyOS revenue features: https://resy.com/resyos/restaurant-solutions/maximize-your-revenue/
- Capterra CA ResyOS: https://www.capterra.ca/software/197806/resyos
- Restaurant Business, Resy and Tock merging: https://restaurantbusinessonline.com/technology/reservation-services-resy-tock-are-merging
- Fast Company, Amex reservation wars: https://www.fastcompany.com/91496951/amex-resy-tock-restaurant-reservation-wars
- Upgraded Points, Resy and Tock merger: https://upgradedpoints.com/news/resy-merges-with-tock-adds-25k-venues/
- Tock, eliminate no-shows: https://exploretock.com/join/resources/eliminate-no-shows-3-tock-tools/
- Tock HIDE + SEEK case study: https://www.exploretock.com/join/resources/case-study-hide-and-seek-no-shows/
- Tock deposits: https://exploretock.com/join/resources/deposit-for-restaurant-reservation-booking/
- Tock blacklist post (Medium): https://medium.com/tock/tick-tock-times-running-out-to-tackle-restaurant-no-shows-but-dimmi-s-blacklist-is-not-the-25cd74ac97ee
- Reservaii Tock review: https://reservaii-blog.vercel.app/tock-review
- SevenRooms auto-tags: https://sevenrooms.com/blog/how-to-elevate-your-hospitality-and-drive-repeat-revenue-with-auto-tags/
- SevenRooms marketing automation: https://sevenrooms.com/platform/retain/marketing-automation
- SevenRooms CRM: https://sevenrooms.com/en/platform/platform-overview/crm-data-guest-profiles/
- Toast Tables: https://pos.toasttab.com/products/toast-tables
- Toast reservation software blog: https://pos.toasttab.com/blog/on-the-line/restaurant-reservation-software
- Square–SevenRooms: https://squareup.com/help/us/en/article/8270-sevenrooms-and-square-for-restaurants
- Square–OpenTable: https://squareup.com/au/en/townsquare/square-opentable-integration
- Square community thread on reservations: https://community.squareup.com/t5/Food-Beverage/Feature-Request-Restaurant-Reservations/m-p/623143
- Reserve with Google partners: https://www.google.com/maps/reserve/partners
- Google, set up bookings through a provider: https://support.google.com/business/answer/7475773
- Google Actions Center reservations overview: https://developers.google.com/actions-center/verticals/reservations/e2e/overview
- Tableo Reserve with Google: https://tableo.com/reserve-with-google/
- resmio Google Reserve: https://www.resmio.com/en/reservations/google-reserve/
- Tablein pricing: https://www.tablein.com/pricing
- TrustRadius Tablein pricing: https://www.trustradius.com/products/tablein/pricing
- Eat App, buying a reservation system: https://restaurant.eatapp.co/blog/management/buying-a-restaurant-reservation-system
- Restaurant Technology News, Yelp for Restaurants (Jun 2026): https://restauranttechnologynews.com/2026/06/yelp-for-restaurants-brings-ai-powered-guest-management-to-reservations-waitlists-and-front-of-house-operations/
- Barchart, Yelp Host 1M calls: https://www.barchart.com/story/news/3496595/yelp-host-surpasses-1-million-calls-expands-into-food-ordering-and-adds-opentable
- Restaurant Technology News, Yelp AI tools (Oct 2025): https://restauranttechnologynews.com/2025/10/yelp-expands-ai-portfolio-with-new-tools-to-handle-restaurant-calls-bookings-and-guest-inquiries/
- Marqii, OpenTable reviews (private feedback): https://help.marqii.com/t/g9y1t7k/responding-to-opentable-reviews
- OpenTable 10M reviews press release: https://prnewswire.com/news-releases/opentable-tops-10-million-online-restaurant-reviews-123905459.html

**No-shows**
- Globe and Mail, prepaid reservations: https://arc-dev.theglobeandmail.com/business/small-business/managing/article-restaurant-owners-love-prepaid-reservations-but-will-diners-bite
- SF Chronicle, no-shows: https://preview-prod.w.sfchronicle.com/food/restaurants/article/No-shows-take-big-bite-out-of-restaurants-11013213.php
- Star Tribune, reservation fees: https://www.startribune.com/reservation-fees-restaurant-cancellation-fee-no-show-tock-open-table/601220037
- Business Insider, fees rarely charged: https://www.businessinsider.in/most-restaurants-with-cancellation-fees-never-actually-charge-anyone/articleshow/47535051.cms
- SevenRooms, reduce no-shows: https://sevenrooms.com/blog/reduce-restaurant-no-shows/
- Toast, how to reduce no-shows: https://pos.toasttab.com/blog/on-the-line/how-to-reduce-no-shows
- Toast, cancellation fees: https://pos.toasttab.com/blog/on-the-line/restaurant-reservation-cancellation-fees
- Tablein, SMS reminders: https://www.tablein.com/blog/automated-sms-restaurant-table-booking-process
- Hostie (vendor, unverified 27% claim): https://hostie.ai/resources/sms-confirmation-playbook-ai-slash-restaurant-no-shows-27-percent-resos-elavon-2025-study

**Comms, reviews, compliance**
- FTC Consumer Review Rule (Federal Register): https://www.federalregister.gov/documents/2024/08/22/2024-18519/trade-regulation-rule-on-the-use-of-consumer-reviews-and-testimonials
- FTC Q&A: https://www.ftc.gov/business-guidance/resources/consumer-reviews-testimonials-rule-questions-answers
- Arnold & Porter on FTC warning letters: https://www.arnoldporter.com/en/perspectives/blogs/consumer-products-and-retail-navigator/2026/01/ftc-warning-letters-over-consumer-review-rule
- Venable on FTC enforcement: https://www.venable.com/insights/publications/2025/12/ftc-signals-heightened-enforcement-of-new
- BrightLocal review gating: https://www.brightlocal.com/learn/review-management/dos-and-donts/review-gating/
- BrightLocal platform guidelines: https://www.brightlocal.com/learn/review-management/dos-and-donts/review-platform-guidelines/
- Podium, Google review gating: https://www.podium.com/online-reviews/review-gating/
- Search Engine Land, Yelp solicitation crackdown: https://searchengineland.com/yelp-increasingly-cracking-review-solicitation-across-internet-286290
- Sterling Sky, Yelp solicitation enforcement: https://www.sterlingsky.ca/how-does-yelps-review-solicitation-enforcement-work/
- Olo, survey best practices: https://www.olo.com/blog/best-practices-for-creating-effective-restaurant-surveys
- DoorDash, restaurant feedback: https://merchants.doordash.com/en-us/blog/restaurant-customer-feedback
- UsableNet 2025 year-end lawsuit report: https://info.usablenet.com/2025-year-end-digital-accessibility-lawsuit-report-plain-text
- UsableNet 2026 trends: https://blog.usablenet.com/ada-web-lawsuit-trends-2026
- Ogletree, DOJ rule and private sector: https://ogletree.com/insights-resources/blog-posts/dojs-extension-of-government-website-accessibility-guidelines-may-impact-private-sector-websites/
- EDUCAUSE, DOJ deadline extension: https://er.educause.edu/articles/2026/6/doj-and-hhs-extend-web-accessibility-deadlines-to-2027-2028
- CPPA CCPA thresholds: https://www.cppa.ca.gov/regulations/cpi_adjustment.html
- Jackson Lewis CCPA FAQs: https://www.jacksonlewis.com/insights/navigating-california-consumer-privacy-act-30-essential-faqs-covered-businesses-including-clarifying-regulations-effective-1126
- JD Supra, court on transactional text consent: https://www.jdsupra.com/legalnews/court-finds-text-message-offering-link-69542/
- Faegre Drinker, 10DLC registration: https://www.faegredrinker.com/en/insights/publications/2025/6/launching-text-campaigns-ins-outs-of-10dlc-registration
- SimpleTexting, transactional vs promotional: https://simpletexting.com/in-depth-guide/sms-compliance-guide/transactional-vs-promotional-texts/
- QSR Magazine, TCPA loyalty liability: https://www.qsrmagazine.com/uncategorized/your-loyalty-program-putting-your-restaurant-risk-tcpa-liability/

**Owner frustrations**
- Houston Press, restaurants move away from OpenTable: https://www.houstonpress.com/restaurants/updated-as-fees-become-problematic-restaurants-move-away-from-opentable-but-do-they-stay-away-6409337
- Atlanta Magazine: https://www.atlantamagazine.com/dining-news/atlanta-restaurants-ditching-opentable/
- blogTO Toronto: https://www.blogto.com/eat_drink/2019/04/toronto-restaurants-seek-alternatives-opentable/
- Philadelphia Inquirer, OpenTable comeback: https://www.inquirer.com/food/opentable-comeback-reservations-resy-tock-20241227.html
- G2 OpenTable reviews: https://www.g2.com/products/opentable/reviews
- G2 SevenRooms reviews: https://www.g2.com/products/sevenrooms/reviews
- Capterra ResDiary reviews: https://capterra.com/p/23375/ResDiary/reviews/
- Eat App, double bookings: https://restaurant.eatapp.co/blog/how-to-fix-double-bookings-in-reservation-software
