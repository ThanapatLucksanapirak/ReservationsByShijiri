# 03 — Yelp Reservations, Yelp Guest Manager & Yelp for Restaurants

*Research date: 2026-12-11. Scope: Yelp's diner-facing booking and operator-facing front-of-house (FOH) tools. Waitlist mechanics are covered in depth elsewhere and only mentioned briefly here.*

> **Method note.** The research environment's network proxy blocked direct fetches of every Yelp domain (`restaurants.yelp.com`, `business.yelp.com`, `blog.yelp.com`, `biz.yelp.com`) and several third-party review sites (`frontdeskreview.com`, `kitchenbusiness.com`, `restaurant.eatapp.co`). Everything below comes from web-search result snippets of those pages and of press coverage. Claims I could not tie to a source are marked **(unverified)**. Third-party price figures conflict, so treat all prices as approximate and check Yelp's live pricing page before relying on them.

---

## 1. Summary

- **What it is.** Yelp's restaurant stack has gone from separate products (Yelp Reservations, which came from the SeatMe acquisition (unverified), plus Yelp Waitlist, Kiosk and Takeout) to **Yelp Guest Manager**, announced in Sept 2021. Guest Manager is one iPad/web FOH system covering reservations, waitlist, table management, kiosk check-in, guest communication and analytics. Bookings come in from the Yelp business page and app, Google (Reserve with Google), the restaurant's own website and, since **Aug 2026, ChatGPT**.
- **Business model.** A **flat monthly subscription with no per-cover fees**, which Yelp markets directly against OpenTable's network-cover fees. Recent third-party figures (2026): **Basic ~$129/mo annual or ~$159/mo month-to-month, capped at about 500 covers/mo**; **Plus ~$279/mo annual or ~$349/mo month-to-month, unlimited covers, plus guestbook/profiles and POS integration**; **Enterprise by custom quote**. Older listings show $99 / $299. Reported early-termination fees on annual plans are ~$600 (Basic) and ~$1,500 (Plus). Add-ons: Kiosk (~$49/mo, single source), **Yelp Host** AI phone agent ($149/mo, or $99/mo for Guest Manager customers), and the Guest Experience Survey.
- **Yelp's real moat is discovery, not software.** Diners can filter Yelp search to "Reservations", and that filter only shows restaurants that pay for Yelp's reservation system. The Reserve button sits next to reviews and photos. Yelp Ads can sit on top of that. OpenTable's moat is a diner network with loyalty points and verified-diner reviews. Yelp's is the general local-search audience.
- **Operators like** the flat pricing, ease of use, the combined waitlist and reservations on one screen, and the Yelp exposure. **Operators dislike** price for small venues, crashes and glitches in the iPad app, uneven support, Yelp's aggressive sales calls, forced migrations (from Reservations to Guest Manager mid-service), annual contracts with ETFs, and that special-table requests still need a phone call.
- **Recent direction (2024–2026):** owner analytics and staff permissions (2024), course-level table statuses and AI availability predictions (Jun 2024), a guest survey, an auto-remove for parties that don't respond to the waitlist, and shift calendar/duplication (2025), the Yelp Host AI phone agent (Oct 2025), ChatGPT booking (Aug 2026), a searchable guestbook with tag filters (Jul 2026), and **"Notify Me"**, which automatically texts diners who wanted a slot when it opens up from a cancellation (Sep 2026).

---

## 2. Feature inventory

### 2.1 Diner-facing

**Discovery and entry points**
- **Reserve button / "Find a table" on the Yelp business page.** Diners pick party size, date and time from the listing, next to reviews, photos and menu. ([Yelp consumer help][y-make-res])
- **"Reservations" search filter.** Searching "reservations" or using the filter limits results to restaurants bookable directly on Yelp, which are restaurants paying for Yelp's system. ([Yelp help – search results][y-search])
- **Time-slot display.** Available times near the requested time are shown as tappable chips on the listing and in search results (unverified, from general product knowledge; consistent with the filter flow described in Yelp help).
- **Join waitlist remotely.** On waitlist-enabled restaurants diners see the live wait time and can join from the Yelp app. Hosts can adjust the displayed wait. ([Yelp help – wait time][y-waittime]) *(Waitlist detail is out of scope here.)*
- **Reserve with Google.** Diners can book or join the waitlist from Google Search and Maps for Guest Manager restaurants (launched May 2023). ([Yelp blog – Toast & RwG][y-toast-rwg]; [SOCi][soci])
- **ChatGPT booking (Aug 10 2026).** Diners can ask ChatGPT for recommendations and book or join a waitlist in the chat (party size, date/time, contact details). Covers the US and Canada, and Guest Manager restaurants are included automatically. ([Search Engine Land][sel-chatgpt]; [9to5Mac][9to5]; [PYMNTS][pymnts])
- **Yelp Assistant (AI).** The consumer AI assistant can book through Yelp Reservations, Yelp Waitlist, or OpenTable for partner restaurants, and send waitlist "table ready" notifications. ([Yelp – Yelp Assistant][y-assistant])
- **Phone bookings via Yelp Host.** An AI agent answers the restaurant's phone, books, modifies or cancels reservations, gives wait times and captures special requests. ([Restaurant Technology News, Oct 2025][rtn-host])
- **Restaurant's own website.** A booking link or widget is available (details unverified; no source in this search confirmed the widget specifics).

**Booking flow**
- **Party size, date, time** are the core inputs. Min and max party sizes are set by the restaurant, and there is a separate party-size limit for phone bookings via Yelp Host (Jul 2026). ([search summary of Yelp product-news page][y-news])
- **Contact details**: name, phone, email. Booking ties to the diner's Yelp account when logged in (unverified).
- **Special requests / notes field.** Free-text field (unverified). Reviewers note that requests for a *specific* table (view, area) still need a phone call, so there is no seating-preference selection. ([Capterra reviews][capterra-rev])
- **Card capture for card-hold policies.** If the restaurant enables Credit Card Holds, the diner enters a card at booking and sees the cancellation/no-show policy. The card is stored with Yelp's third-party processor and is not visible to Yelp or the restaurant. ([Yelp – credit card holds][y-cch]; [Yelp ToS][y-tos])
- **"Request a table" (legacy, unverified).** Older Yelp/SeatMe flows let diners send a request when no instant slot was available. I found no current source confirming it still exists. Today's equivalent appears to be **Notify Me** (below).

**After booking**
- **Confirmation by email and/or SMS** with links to **edit or cancel**. The same options are in the Yelp app. ([restaurant FAQs citing Yelp confirmations][cancel-faq]; [Yelp Q&A][yelp-qa-amelie])
- **Reservations list in the diner's Yelp profile** (third-party guide, unverified).
- **Reminders.** Automated alerts and two-way texting to reduce no-shows. ([Yelp Guest Manager product page][y-gm-page]) Exact reminder timing could not be confirmed (unverified).
- **Reply-to-text with the restaurant.** Diners can reply to the reservation SMS, and staff answer via two-way texting in Guest Manager. ([Yelp support – iPad features][y-ipad])
- **Notify Me (Sep 2026).** When a reservation cancels, diners who had wanted that slot get a text and can rebook instantly, with no staff action. ([Yelp product-news page via search][y-news])
- **Pain point:** Diners on Yelp Q&A often can't find how to cancel. They ask the restaurant publicly because the phone goes unanswered or the email is missing. ([Yelp Q&A – Bari][yelp-qa-bari]; [Pizzeria Irene][yelp-qa-irene])

**Ties to reviews, check-ins, photos**
- The reservation lives on the same page as reviews, photos, menu and Q&A, so the diner books in the same place they decide. This is the main diner-side advantage.
- **No verified-diner review badge (unverified).** Unlike OpenTable, which only lets diners who booked review, Yelp reviews are open to anyone. Yelp's policies discourage businesses from soliciting reviews, so a reservation does not directly trigger a public review request (unverified; based on Yelp's long-standing anti-solicitation guidelines).
- **Guest Experience Survey (2025 add-on).** This is a *private* post-visit survey sent to diners and kept separate from public reviews. ([Yelp Spring 2025 release via Business Wire/GuruFocus][y-spring25])
- Check-ins and photo prompts linked to a reservation: no source found (unverified).

### 2.2 Operator-facing (Yelp Guest Manager, iPad app + web)

**Floor and table management**
- **Custom floor plans and sections.** Drag-and-drop tables, sections and server assignment. ([SourceForge listing][sf-gm]; [Capterra][capterra])
- **Real-time table status**, including course-level statuses (Appetizer, Entree, Dessert, Check Dropped) added Jun 2024. ([Yelp product-news via search][y-news])
- **POS-driven auto table status.** Toast integration (May 2023) updates status from POS events (check opened/closed) and shows sales data to hosts. Reportedly on the Plus tier. Olo and Punchh integrations are also listed. ([Yelp blog][y-toast-rwg]; [Restaurant Dive][rd-toast]; [restauranttools.ai][rt-ai])
- **Cover Flow (2024).** Plans and manages the rush by assigning tables and servers and showing real-time load. ([Yelp Spring 2024 press release][y-spring24])
- **AI table availability predictions (Jun 2024).** Predicts when tables will free up to improve quotes. ([Yelp product-news via search][y-news])
- **Guaranteed seating locations (2025).** Lets you promise a section or table type. ([Yelp Spring 2025][y-spring25])
- **Redesigned party management interface (2025).** ([Yelp Spring 2025][y-spring25])

**Reservations configuration ("sheets" / shifts)**
- **Shifts / sheets.** Reservation rules per service period, configured on the web, not the app. Sheets are required for online booking. ([Yelp support – Understanding Reservations Sheets][y-sheets])
- **Pacing.** Max guests or parties seated per 15-minute interval, adjustable from the app. ([Yelp sheets doc][y-sheets])
- **Turn times by party size.** Expected seating duration used for availability. ([Yelp sheets doc][y-sheets])
- **Party size min/max** online, plus a separate phone-booking limit for Yelp Host (Jul 2026). ([Yelp product-news][y-news])
- **Cutoff time.** Stop accepting online bookings X minutes or hours before service. ([Yelp sheets doc][y-sheets]) No clear "max days in advance" setting was found in sources (unverified).
- **Online availability controls.** Online reservation management features were added in 2024. ([Yelp Spring 2024][y-spring24])
- **Shift calendar view and Copy Shift.** Duplicate or reuse settings from previous or active shifts (2025, refreshed Jul 2026). ([Yelp Spring 2025][y-spring25]; [Yelp product-news][y-news])

**Guests / CRM**
- **Guestbook and in-app guest profiles.** Plus and Enterprise only, not Basic. ([Yelp pricing page via search][y-pricing]; [G2][g2-pricing])
- **Guest email capture** (Plus). ([restauranttools.ai][rt-ai])
- **Tags; searchable and filterable guestbook** (Jul 2026). ([Yelp product-news][y-news])
- **Notes and visit history.** Implied by "profiles" but not confirmed in sources (unverified). Per-guest spend from POS: not confirmed (unverified).

**Guest communication**
- **Automated SMS alerts** (confirmation, reminders, table-ready). ([Yelp GM page][y-gm-page])
- **Two-way texting** on all tiers. There is an envelope inbox icon on the iPad, and you can reply in a party's thread. ([Yelp support – iPad features][y-ipad]; [Yelp pricing][y-pricing])
- **Auto-remove unresponsive waitlist parties** (2025). ([Yelp Spring 2025][y-spring25])

**No-show protection / payments**
- **Credit Card Holds** (since 2022). The restaurant sets a policy: flat no-show fee, per-person fee, or a percentage of expected revenue for large-party late cancellations. Staff choose the amount and reason in the app or web. **Yelp collects and pays out on the 15th of the following month, minus a 3% processing fee.** A fee can only be charged if it is in the stated cancellation policy. ([Yelp – CC holds][y-cch]; [Yelp help – collecting charges][y-collect]; [Yelp ToS][y-tos])
- **Prepaid deposits / ticketed experiences.** No evidence that Guest Manager offers true prepayment like Tock or OpenTable Experiences (unverified). Card hold is the main tool.

**Other FOH**
- **Yelp Kiosk.** iPad self check-in for walk-ins (redesigned 2024). Possibly a ~$49/mo add-on. ([Yelp Spring 2024][y-spring24]; [Fitgap][fitgap])
- **Takeout / curbside** status and texts. This was folded into Guest Manager at its 2021 launch. ([Localogy 2021][localogy21])
- **Yelp Host (Oct 2025).** AI voice agent: answers calls 24/7, books, modifies and cancels, quotes waits, captures special requests. It has since added pickup ordering, OpenTable sync, more languages, call routing and reporting. Over 1M calls handled. $149/mo, or $99 for GM customers. ([RTN][rtn-host]; [Barchart][barchart-host]; [CX Today][cxtoday])

**Analytics and admin**
- **Analytics dashboard** (2024): table usage, seat delays, average turn times, traffic analytics. ([Yelp Spring 2024][y-spring24])
- **User permissions** (Mar 2024): role-based access, for example who can edit the floor plan or view analytics. ([Yelp Spring 2024][y-spring24])
- **Multi-location** management (Enterprise). ([Capterra][capterra])

---

## 3. Discovery ecosystem: how Yelp uses it

| Lever | How it works | Source |
|---|---|---|
| Reservations filter | Only restaurants paying for Yelp's reservation system appear when diners filter by "Reservations" | [Yelp help][y-search] |
| Reserve button on page | Booking sits alongside reviews, photos and menus, at the decision point | [Yelp help][y-make-res] |
| Live wait time on listing | Waitlist restaurants show current wait in search and on the page | [Yelp help][y-waittime] |
| Yelp Ads | Sponsored results show above organic. Ads and Guest Manager are sold together as "Yelp for Restaurants". How ads interact with the Reservations filter is not documented | [Yelp help][y-search]; [RTN Jun 2026][rtn-jun26] |
| Search ranking | Yelp says "Recommended" sort uses query relevance, distance, ratings, engagement and reviews. **No source says using Yelp Reservations boosts ranking**; that is marketer speculation | [Yelp help][y-search] |
| Off-Yelp distribution | Reserve with Google (2023), ChatGPT (2026), Yelp Assistant | see above |
| OpenTable inside Yelp | Yelp also shows OpenTable booking for some restaurants (Yelp Assistant mentions it), so Yelp is a *channel* as well as a competitor | [Yelp Assistant][y-assistant] |

**Implication for a single restaurant:** Yelp's value is reaching diners already on Yelp. A home-built system can't replicate that, but it can still capture it by keeping a strong free Yelp listing that links to the restaurant's own booking page, and by integrating with Reserve with Google (via a booking partner). Yelp itself does not appear to offer a third-party booking API for independent systems to feed Yelp's Reserve button (unverified).

---

## 4. Pricing vs OpenTable

| | Yelp Guest Manager | OpenTable |
|---|---|---|
| Model | Flat monthly subscription, **no cover fees** | Monthly subscription **plus per-network-cover fees** |
| Entry tier | Basic ~$129/mo annual or ~$159 M2M, up to ~500 covers/mo (older: $99) | Basic $149/mo + $1.50/network cover (+$0.25/website cover or $49/mo flat). Reportedly removed from the US pricing page in late 2026 |
| Mid tier | Plus ~$279/mo annual or ~$349 M2M, unlimited covers, guestbook, POS (older: $299) | Core $299/mo + ~$1/network cover |
| Top tier | Enterprise, custom | Pro $499/mo + ~$1/network cover |
| Card / prepay fees | 3% on card-hold charges collected | 2% service fee on prepaid experiences |
| Contract | Annual is cheaper; reported ETFs ~$600 (Basic) and ~$1,500 (Plus) | Varies |
| Add-ons | Kiosk (~$49), Yelp Host ($99–149), Survey, Yelp Ads | Marketing/promoted inventory |

Sources: [superiorseating][superior], [viteunetable][vite], [restauranttools.ai][rt-ai], [G2 pricing][g2-pricing], [OMR][omr], [Fitgap][fitgap], [Eat App – OpenTable pricing][eat-ot], [PricingSaaS OpenTable diff][pricingsaas], [Yelp cost-savings calculator][y-calc].

**Rough break-even:** For a restaurant getting 300 network covers a month on OpenTable Core, the cost is roughly $299 + $300 = ~$600/mo, against ~$279–349 for Yelp Plus. At low network volume the gap narrows. Yelp's pitch is cost predictability. (This is my arithmetic from the figures above.)

---

## 5. Where Yelp beats OpenTable / where it loses

**Yelp wins**
- **Flat pricing, no cover fees.** Predictable costs, and the restaurant isn't charged for its own regulars who happen to book through the app.
- **Waitlist + reservations + kiosk + table management in one** system. Yelp's waitlist heritage (formerly NoWait (unverified)) is strong for walk-in-heavy venues.
- **Discovery at the decision point.** Yelp's general local-search audience is broader than OpenTable's dining-intent audience, and the Reserve button sits next to reviews.
- **Distribution breadth.** Yelp app, Google, ChatGPT, Yelp Assistant, and AI phone booking.
- **Simple UI.** Reviewers call it easy to learn. ([G2][g2-rev]; [Capterra][capterra-rev])
- **AI phone agent** (Yelp Host) tied natively to the book.

**Yelp loses**
- **Diner network and loyalty.** OpenTable has dining points, a dedicated diner app audience, and verified-diner reviews. G2 users see OpenTable as "more comprehensive" for operations. ([G2 compare][g2-compare])
- **Ratings.** OpenTable is 4.7 from about 1,320 reviews on Capterra. Yelp GM is 4.2 from 47 on G2 and 4.5 from 336 on Capterra. ([Capterra compare][capterra-compare]; [Capterra GM][capterra-sg])
- **Depth of CRM and prepayment.** Guestbook is Plus-only, and there is no evident prepaid ticketing or experiences product.
- **Support quality.** G2 support score is 7.6 vs 8.7 for SevenRooms (via an aggregator), and support is not 24/7.
- **Trust conflict.** Some owners distrust paying the same company that hosts their reviews and calls them to sell ads (unverified sentiment, widely discussed).

---

## 6. Pain points and opportunities

| Pain point (evidence) | Opportunity for a home-built system |
|---|---|
| **Crashes and glitches** in the iPad app ("every time it is loaded it crashes"; "a little glitchy") ([App Store reviews][appstore]; [justuseapp][justuse]) | Offline-tolerant, fast web app (PWA) that works on any tablet and degrades gracefully |
| **Forced migration** from Reservations to Guest Manager at 5:30pm mid-service, with guest data missing ([Capterra summary][capterra-sg]) | You own the data and the release schedule. Never deploy during service, and keep guest data exportable |
| **Aggressive sales calls** that continued 2+ years after asking to stop ([Capterra][capterra-rev]) | No vendor relationship |
| **Price for small restaurants**, annual contracts and ETFs ([Capterra][capterra-sg]; [viteunetable][vite]) | Fixed hosting cost only |
| **Basic tier lacks guestbook/profiles** ([Yelp pricing][y-pricing]) | Guest profiles, notes and tags from day one; they are cheap to build |
| **Special table requests need a phone call** ([Capterra][capterra-rev]) | Let diners pick a seating preference (patio, bar, booth) with a "request, not guarantee" label |
| **Diners can't find how to cancel** and post on public Yelp Q&A ([Yelp Q&A][yelp-qa-bari]) | Prominent one-tap manage/cancel link in every SMS and email, with SMS reply keywords (e.g. "C" to cancel) |
| **Card-hold payouts monthly, minus 3%** ([Yelp help][y-collect]) | Use Stripe directly: faster payouts, lower fees, your own policy text |
| **Support not 24/7** ([App Store][appstore]) | Simple enough for staff to self-serve, with a paper fallback |
| **Discovery lock-in.** Leaving Yelp removes you from the "Reservations" filter | Keep the free Yelp listing with a website/booking link. Get Reserve with Google through a partner. Consider keeping a cheap Yelp/OpenTable listing only as a channel if data shows it drives covers |

---

## 7. Recommendations for a single-restaurant system

### Must-have
- **Online booking page** on your own site: party size, date, time slots shown as chips around the requested time, contact info, special-requests field, and policy acknowledgment.
- **Shifts/sheets with pacing** (covers or parties per 15-minute interval), **turn times by party size**, party-size min/max, and a booking **cutoff** plus a max-days-ahead window.
- **Online availability controls.** Block dates, hold back tables for walk-ins, and close online booking for a shift.
- **Confirmation and reminder SMS/email** with a manage/cancel link, plus **two-way SMS inbox** for the host.
- **Floor plan and table status** (seated, courses, check dropped, cleared), with drag-to-seat.
- **Guest profiles:** visit history, notes, tags (VIP, allergy, regular), no-show count. Searchable and filterable by tag.
- **No-show protection:** optional card hold per shift or party size, with a clearly displayed policy, using Stripe SetupIntents. Charge only per the stated policy.
- **Basic waitlist** integrated on the same floor view (details in the waitlist report).
- **Staff roles/permissions** (host vs manager).
- **Data export** (CSV) and a printable shift sheet as a fallback.

### Nice-to-have
- **Notify Me / cancellation fill.** Auto-text diners who wanted a full slot when it frees up. It's a strong revenue feature and cheap to build.
- **Reserve with Google** via an approved booking partner (needs research on feasibility for a custom system).
- **POS integration** (Toast/Square) for automatic table status and spend per guest.
- **Analytics:** covers by shift, turn times, no-show rate, seat delays, source of booking.
- **Private post-visit survey** (1–2 hours after the visit) to catch problems before they become public reviews.
- **Copy shift / calendar view** for schedule setup.
- **Self check-in kiosk mode** for walk-ins.
- **Seating-preference request** (patio, bar, booth).

### Skip (for now)
- **Multi-location / enterprise** features.
- **AI phone agent.** Buy it (Yelp Host, others) if needed rather than build it.
- **Takeout/curbside** management (unless the restaurant actually does it).
- **ChatGPT/AI-assistant distribution.** It requires a platform partnership, so revisit later.
- **Ads / marketplace / loyalty points.** These are platform-network features that one restaurant can't replicate meaningfully.
- **AI table-availability prediction.** Simple turn-time averages are enough for one venue.

---

## 8. Sources

[y-make-res]: https://www.yelp-support.com/article/How-do-I-make-dining-or-nightlife-reservations-on-Yelp?l=en_US
[y-search]: https://biz.yelp.com/support-center/Yelp_Business_Page/Getting_Started/How-does-Yelp-determine-its-search-results/en-US
[y-waittime]: https://biz.yelp.com/support-center/article/How-do-I-adjust-the-wait-time-that-is-displayed-on-my-Yelp-page
[y-toast-rwg]: https://blog.yelp.com/news/yelp-adds-new-integrations-with-toast-and-reserve-with-google-enables-restaurants-to-simplify-their-front-of-house-operations-and-grow-diner-traffic/
[soci]: https://www.soci.ai/knowledge-articles/yelp-integration-with-toast-and-google/
[sel-chatgpt]: https://searchengineland.com/yelp-brings-restaurant-reservations-and-waitlists-to-chatgpt-484554
[9to5]: https://9to5mac.com/2026/08/10/chatgpt-users-can-now-book-tables-and-join-restaurant-waitlists-through-yelp/
[pymnts]: https://www.pymnts.com/ai-intelligence/2026/yelp-lets-users-book-tables-from-within-chatgpt/
[y-assistant]: https://www.yelp.com/article/yelp-assistant-your-new-favorite-way-to-find-it-book-it-and-fix-it
[rtn-host]: https://restauranttechnologynews.com/2025/10/yelp-expands-ai-portfolio-with-new-tools-to-handle-restaurant-calls-bookings-and-guest-inquiries/
[y-news]: https://business.yelp.com/restaurants/products/new-yelp-for-restaurants-products-features/
[capterra-rev]: https://www.capterra.com/p/130358/Yelp-Reservations/reviews/
[capterra]: https://www.capterra.com/p/130358/Yelp-Reservations/
[y-cch]: https://business.yelp.com/resources/articles/restaurant-reservation-cancellation-fees/?domain=restaurants
[y-tos]: https://biz.yelp.com/tos/unified_master_services_en_us_20190204
[y-collect]: https://www.yelp-support.com/article/How-do-I-collect-cancellation-and-no-show-charges?l=en_US
[cancel-faq]: https://www.tasteoftexas.com/blog/reservations-and-wait-list/
[yelp-qa-amelie]: https://www.yelp.com/questions/amelie-how-do-i-cancel-a-yelp-reservation/DV31Yh7si5dmFMUu16DzyA
[yelp-qa-bari]: https://www.yelp.com/questions/bari-hello-how-can-i-modify-cancel-a-reservation-trying-to-get-a-hold-off-staff-but-no-one-seems/Yr-uXE8t-MF6hleOkoub0g
[yelp-qa-irene]: https://www.yelp.com/questions/pizzeria-irene-how-do-i-contact-the-restaurant-to-cancel-or-change-my-reservation-there-is-no-ph/y67OnbPC3J53OhaPpJP1Aw
[y-gm-page]: https://business.yelp.com/restaurants/products/yelp-guest-manager/
[y-ipad]: https://biz.yelp.com/support-center/article/What-are-additional-features-on-the-iPad-for-Yelp-Guest-Manager
[y-pricing]: https://business.yelp.com/restaurants/yelp-restaurants-pricing/
[y-spring25]: https://www.gurufocus.com/news/2811234/yelp-introduces-new-aipowered-features-to-streamline-hiring-service-pros-and-enhance-the-dining-experience
[y-spring24]: https://www.yelp-ir.com/news/press-releases/news-release-details/2024/Yelp-Announces-Spring-Product-Release-Featuring-New-AI-Powered-Yelp-Assistant/default.aspx
[sf-gm]: https://sourceforge.net/software/product/Yelp-Guest-Manager/
[rd-toast]: https://www.restaurantdive.com/news/yelp-front-of-house-enhancements-toast-google-integrations/650264/
[rt-ai]: https://restauranttools.ai/tools/yelp-guest-manager
[y-sheets]: https://biz.yelp.com/support-center/article/Understanding-Yelp-Reservations-Sheets
[g2-pricing]: https://g2.com/products/yelp-guest-manager/pricing
[fitgap]: https://us.fitgap.com/products/yelp-guest-manager
[localogy21]: https://www.localogy.com/2021/09/yelp-launches-guest-manager-to-streamline-restaurants-front-of-house
[barchart-host]: https://www.barchart.com/story/news/3496595/yelp-host-surpasses-1-million-calls-expands-into-food-ordering-and-adds-opentable
[cxtoday]: https://cxtoday.com/yelp-host-voice-ai-opentable-pickup-ordering
[rtn-jun26]: https://restauranttechnologynews.com/2026/06/yelp-for-restaurants-brings-ai-powered-guest-management-to-reservations-waitlists-and-front-of-house-operations/
[superior]: https://www.superiorseating.com/blog/the-8-best-restaurant-reservation-apps
[vite]: https://viteunetable.com/en/alternative-to-yelp-guest-manager
[omr]: https://omr.com/en/reviews/product/yelp-guest-manager/pricing
[eat-ot]: https://restaurant.eatapp.co/blog/opentable-pricing
[pricingsaas]: https://pricingsaas.com/companies/opentable/diffs/2026W50
[y-calc]: https://business.yelp.com/restaurants/cost-savings-calculator/
[g2-rev]: https://www.g2.com/products/yelp-guest-manager/reviews
[g2-compare]: https://g2.com/compare/opentable-for-restaurants-vs-yelp-guest-manager
[capterra-compare]: https://www.capterra.com/compare/17313-130358/OpenTable-for-Restaurants-vs-Yelp-Reservations
[capterra-sg]: https://www.capterra.com.sg/reviews/130358/yelp-reservations
[appstore]: https://apps.apple.com/us/app/yelp-guest-manager/id404226510?see-all=reviews
[justuse]: https://justuseapp.com/en/app/404226510/yelp-guest-manager/reviews

**Yelp (first-party):**
- Yelp consumer help – making reservations: https://www.yelp-support.com/article/How-do-I-make-dining-or-nightlife-reservations-on-Yelp?l=en_US
- Yelp help – how search results are determined: https://biz.yelp.com/support-center/Yelp_Business_Page/Getting_Started/How-does-Yelp-determine-its-search-results/en-US
- Yelp help – adjust displayed wait time: https://biz.yelp.com/support-center/article/How-do-I-adjust-the-wait-time-that-is-displayed-on-my-Yelp-page
- Yelp help – Reservations sheets: https://biz.yelp.com/support-center/article/Understanding-Yelp-Reservations-Sheets
- Yelp help – iPad features (two-way texting): https://biz.yelp.com/support-center/article/What-are-additional-features-on-the-iPad-for-Yelp-Guest-Manager
- Yelp help – collecting cancellation/no-show charges: https://www.yelp-support.com/article/How-do-I-collect-cancellation-and-no-show-charges?l=en_US
- Yelp – credit card holds article: https://business.yelp.com/resources/articles/restaurant-reservation-cancellation-fees/?domain=restaurants
- Yelp business ToS: https://biz.yelp.com/tos/unified_master_services_en_us_20190204
- Yelp Guest Manager product page: https://business.yelp.com/restaurants/products/yelp-guest-manager/
- Yelp pricing page: https://business.yelp.com/restaurants/yelp-restaurants-pricing/
- Yelp "What's new" product news: https://business.yelp.com/restaurants/products/new-yelp-for-restaurants-products-features/
- Yelp cost-savings calculator: https://business.yelp.com/restaurants/cost-savings-calculator/
- Yelp blog – Guest Manager launch: https://blog.yelp.com/news/launching-yelp-guest-manager-for-restaurant-front-of-the-house/
- Yelp blog – Toast & Reserve with Google: https://blog.yelp.com/news/yelp-adds-new-integrations-with-toast-and-reserve-with-google-enables-restaurants-to-simplify-their-front-of-house-operations-and-grow-diner-traffic/
- Yelp IR – Spring 2024 release: https://www.yelp-ir.com/news/press-releases/news-release-details/2024/Yelp-Announces-Spring-Product-Release-Featuring-New-AI-Powered-Yelp-Assistant/default.aspx
- Yelp blog – Spring 2025 release: https://blog.yelp.com/news/spring-product-release-2025/
- Yelp – Yelp Assistant: https://www.yelp.com/article/yelp-assistant-your-new-favorite-way-to-find-it-book-it-and-fix-it
- Yelp Guest Manager on the App Store: https://apps.apple.com/us/app/id404226510

**Press:**
- NRN – Guest Manager bundling: https://www.nrn.com/restaurant-technology/yelp-introduces-guest-manager-bundling-transitioning-further-into-an-all-in-one-technology-platform
- Localogy 2021 launch: https://www.localogy.com/2021/09/yelp-launches-guest-manager-to-streamline-restaurants-front-of-house
- Restaurant Dive – Toast/Google: https://www.restaurantdive.com/news/yelp-front-of-house-enhancements-toast-google-integrations/650264/
- MediaPost – Toast/Google: https://www.mediapost.com/publications/article/385398/yelp-guest-manager-propped-up-by-google-and-toast.html
- GuruFocus/Business Wire – Spring 2025: https://www.gurufocus.com/news/2811234/yelp-introduces-new-aipowered-features-to-streamline-hiring-service-pros-and-enhance-the-dining-experience
- Restaurant Technology News – Yelp Host (Oct 2025): https://restauranttechnologynews.com/2025/10/yelp-expands-ai-portfolio-with-new-tools-to-handle-restaurant-calls-bookings-and-guest-inquiries/
- Restaurant Technology News – Jun 2026: https://restauranttechnologynews.com/2026/06/yelp-for-restaurants-brings-ai-powered-guest-management-to-reservations-waitlists-and-front-of-house-operations/
- Barchart – Yelp Host 1M calls: https://www.barchart.com/story/news/3496595/yelp-host-surpasses-1-million-calls-expands-into-food-ordering-and-adds-opentable
- CX Today – Yelp Host: https://cxtoday.com/yelp-host-voice-ai-opentable-pickup-ordering
- Search Engine Land – ChatGPT: https://searchengineland.com/yelp-brings-restaurant-reservations-and-waitlists-to-chatgpt-484554
- 9to5Mac – ChatGPT: https://9to5mac.com/2026/08/10/chatgpt-users-can-now-book-tables-and-join-restaurant-waitlists-through-yelp/
- PYMNTS – ChatGPT: https://www.pymnts.com/ai-intelligence/2026/yelp-lets-users-book-tables-from-within-chatgpt/
- SOCi – Toast & Google: https://www.soci.ai/knowledge-articles/yelp-integration-with-toast-and-google/

**Reviews and aggregators:**
- Capterra – Yelp Guest Manager: https://www.capterra.com/p/130358/Yelp-Reservations/ and reviews https://www.capterra.com/p/130358/Yelp-Reservations/reviews/
- Capterra SG reviews: https://www.capterra.com.sg/reviews/130358/yelp-reservations
- Capterra – OpenTable vs Yelp: https://www.capterra.com/compare/17313-130358/OpenTable-for-Restaurants-vs-Yelp-Reservations
- G2 – Yelp GM reviews/pricing/compare: https://www.g2.com/products/yelp-guest-manager/reviews, https://g2.com/products/yelp-guest-manager/pricing, https://g2.com/compare/opentable-for-restaurants-vs-yelp-guest-manager
- App Store reviews: https://apps.apple.com/us/app/yelp-guest-manager/id404226510?see-all=reviews
- JustUseApp reviews: https://justuseapp.com/en/app/404226510/yelp-guest-manager/reviews
- restauranttools.ai: https://restauranttools.ai/tools/yelp-guest-manager
- OMR pricing: https://omr.com/en/reviews/product/yelp-guest-manager/pricing
- Fitgap: https://us.fitgap.com/products/yelp-guest-manager
- SourceForge: https://sourceforge.net/software/product/Yelp-Guest-Manager/
- Superior Seating comparison: https://www.superiorseating.com/blog/the-8-best-restaurant-reservation-apps
- Vite Une Table – alternatives: https://viteunetable.com/en/alternative-to-yelp-guest-manager
- Eat App – Yelp vs OpenTable: https://restaurant.eatapp.co/blog/yelp-vs-opentable (fetch blocked; search snippet only)
- Eat App – OpenTable pricing: https://restaurant.eatapp.co/blog/opentable-pricing
- PricingSaaS – OpenTable diff: https://pricingsaas.com/companies/opentable/diffs/2026W50
- Yelp Q&A threads on cancelling: https://www.yelp.com/questions/bari-hello-how-can-i-modify-cancel-a-reservation-trying-to-get-a-hold-off-staff-but-no-one-seems/Yr-uXE8t-MF6hleOkoub0g ; https://www.yelp.com/questions/amelie-how-do-i-cancel-a-yelp-reservation/DV31Yh7si5dmFMUu16DzyA
- Taste of Texas reservations FAQ: https://www.tasteoftexas.com/blog/reservations-and-wait-list/

*Gaps: no Reddit threads surfaced in search. Exact reminder timing, guest-profile fields (notes, visit history, spend), website-widget details and any prepaid-deposit capability could not be confirmed. Direct Yelp page fetches were blocked by the network proxy.*
