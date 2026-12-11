# 04 — Waitlist Systems (In Depth)

*Research for a single-restaurant reservation + waitlist system. No code yet. Prepared 2026-12-11.*

> **Method and caveats.** Built from web search results. Direct page fetches were blocked by the session's network proxy (developers.google.com, helpdesk.resy.com, engineeringblog.yelp.com, help.waitwhile.com, intercom.help and support.twilio.com all failed to resolve), so details come from search-result extracts of those pages. Anything marked **(unverified)** is from general industry knowledge or memory, not a source I could see. Most sources are vendor marketing; independent accuracy and abandonment data is thin.

---

## 1. Summary

- **Every major platform has the same core loop.** The host or guest adds a party (name, phone, party size, notes). The system quotes a wait and sends a confirmation SMS with a link to a live status page. The host sends "table ready", then seats the party or marks them a no-show. Yelp Waitlist (ex-Nowait, acquired 2017), OpenTable, Resy (ResyOS), SevenRooms, Tock, Waitwhile, TablesReady and Google's "Join waitlist" differ mostly in how the wait is estimated, how remote joins are controlled, and what two-way SMS can do.
- **Remote join is now standard.** Guests can join through the platform's app (Yelp, Resy, OpenTable), Google Maps/Search, the restaurant's website, a QR code, or text-to-join. Remote joins need controls such as a pause/snooze toggle (Resy: 30/60/90 min), an "on the way" status, and a check-in step. Without them, hosts get phantom parties.
- **Wait-time estimation ranges from a manual guess to ML.**
  - Tock: hosts type the quote by hand (per a competitor; unverified).
  - Waitwhile: rolling average of recent parties.
  - TablesReady: per-party-size "time between seatings" multiplied by the number of parties ahead, bucketed by day and time.
  - Yelp: ML on live plus historical data, used to show public live waits and predicted waits for future times.
  - Google's API represents a wait as **parties ahead + an estimated seat-time *range***. That is a good model to copy.
- **Accuracy is the product.**
  - Guests' satisfaction falls the further the real wait runs past the quote (Toast, citing *Journal of Marketing Research*).
  - 72% of guests say they won't wait more than about 30 minutes (Toast survey).
  - One vendor partner saw 75% abandonment at 90-minute quotes and 90% at 120 minutes. Most mis-quotes were *over*-quotes, which drive people away unnecessarily.
- **Two-way SMS is table stakes for good operators.** Resy uses "reply 1 to confirm, 9 to cancel". SevenRooms lets guests check in by replying to the "almost ready" text. Waitwhile has saved reply templates.
- **Waitlist for booked-out nights ("Notify")** is a separate product. Resy Notify, OpenTable Notify Me, Tock's notify list, SevenRooms and Yelp "Notify Me" all **broadcast** the opening, and the first person to claim it gets the table. Loyalty tiers get early access (Resy/Amex Priority Notify; OpenTable Gold Priority Notify, unverified).
- **Compliance is manageable if messages stay transactional.**
  - A court held that a "table ready" text tied to a guest-initiated transaction isn't telemarketing (Manatt on the TCPA case).
  - Never add promotions to waitlist texts.
  - Honor STOP and similar words; the FCC rule effective April 2025 requires processing within 10 business days at most.
  - Register for 10DLC: about $4.50–$46 one-time brand fee and about $2–$10 a month per campaign on Twilio.
  - Per-SMS cost is about $0.012–0.013 all-in, so a busy single restaurant spends only tens of dollars a month on texts.

---

## 2. Feature inventory

### 2.1 Host-stand (walk-in) waitlist
- **Quick add party**: name, mobile number, party size, with an optional email. It must take under 10 seconds on a tablet (unverified, but universal practice).
- **Quoted wait**: the system suggests a quote and the host can override it (TablesReady, Resy, SevenRooms, OpenTable). Changing the quote sends the guest an update text (Resy).
- **Seating preference / tags**: inside/outside/bar/booth, high-chair, wheelchair, VIP and similar tags. Common in Resy, SevenRooms and OpenTable (unverified per platform).
- **Notes**: free text such as "birthday" or "waiting at bar". Google's API supports an optional special-request box for remote joins.
- **Guest recognition**: look up an existing guest by phone to show visit history and tags (SevenRooms and Resy CRM strength; unverified detail).
- **Kiosk self-add**: Yelp Nowait Kiosk (2018) and the current "Yelp Guest Manager Kiosk" iPad app let walk-ins add themselves without the host.
- **Waitlist board ordering**: by join time, with per-party-size and seating-area filters. Hosts can reorder manually (unverified).
- **Assign to table / seat from list**: tied to the floor plan, so seating a party updates table status (OpenTable, SevenRooms, Resy).

### 2.2 Remote / online join
- **Platform app join**: Yelp app (Waitlist filter in search), Resy "Mobile Waitlist" (called "Remote Waitlist" in ResyOS), OpenTable app.
- **Google "Join waitlist"**: a button in the Maps/Search business panel. The guest confirms party size and phone, then sees wait time and parties ahead. The restaurant needs a waitlist partner integrated with Google's Actions Center. SevenRooms and Yelp integrated with it.
- **Website widget / link / QR code at the door / text-to-join**: offered by TablesReady, SevenRooms and Waitwhile, with no app download needed.
- **"On the way" status**: Resy marks remote joiners as "On the way" until they arrive. Yelp "On My Way" (2018) let a diner signal they were coming; if a wait formed while they were in transit, they kept their place at the top.
- **Check-in on arrival**: SevenRooms guests check in by replying to the SMS. Yelp shows a "check in by" time, and some restaurants still require a physical check-in at the host stand (anecdotal, Blind). GPS-based check-in in the Yelp app is anecdotal only; no official geofence documentation was found.
- **Remote-join controls**: turn remote join off, or snooze it 30/60/90 minutes (Resy). Remote join appears only when there is an actual wait (Yelp, per press). OpenTable may allow online join only when no table is free (claimed by competitor TablesReady; unverified). Other controls are party-size limits and max-quote cutoffs (unverified).
- **Multi-location comparison**: SevenRooms shows waits across a group's venues. Not relevant for a single restaurant.

### 2.3 Guest-facing live status page
- **Place in line + wait estimate + "check in by" time**, plus "share my place" and "leave waitlist" buttons (Yelp).
- **Real-time position updates**: OpenTable and Google show parties ahead. Google's API requires the parties-ahead count to drop as parties ahead are seated or leave.
- **Cancel from link**, which removes the party automatically (OpenTable, via a third-party tutorial).
- **Public "current wait" display** on the listing. Yelp also shows average waits by day of week and predicted waits for a future time (the 2019 "Predictive Wait Time" feature, based on party size 2).

### 2.4 Notifications
- **Confirmation SMS on join**, with a status link (all platforms). Quote merge fields such as `{quoted_time}` (TablesReady).
- **Quote-change SMS** when the host updates the quote (Resy).
- **"Almost ready / you're next" SMS** sent near the top of the list (SevenRooms, TablesReady "next-in-line").
- **"Table ready" SMS** (all platforms). Resy sends it when the status changes to "table ready".
- **Two-way replies**: Resy "1" to confirm, "9" to cancel. SevenRooms reply to check in. Waitwhile has saved reply templates for free-text questions. Resy documents "running late" replies for reservations, not clearly for the waitlist.
- **Grace period / auto-removal**: vendors have "expiration thresholds" (NextMe) that clear stale entries. Yelp's exact grace-period setting wasn't found. A typical industry practice is 5–15 minutes after "table ready", then no-show (unverified).
- **Staff alerts**: push notifications when guests check in, cancel or no-show (SevenRooms).

### 2.5 Waitlist for booked-out reservation slots ("Notify")
- **Guest sets an alert**: date, party size and time *range*. Resy uses a bell icon; OpenTable uses "Notify Me" (labelled "Set Alert" on Android).
- **Broadcast on opening**: a push notification and/or email goes to everyone matching. It is not a hold, and the first to book wins (Resy, OpenTable).
- **Priority tiers**: Amex Global Dining Access gets Priority Notify on Resy. OpenTable Gold (6 reservations in 12 months) gets Priority Notify Me (secondary source).
- **Restaurant visibility**: OpenTable now shows Notify Me guests in the restaurant's reservation waitlist, so hosts can call them to fill late cancellations.
- **Lead time**: OpenTable Notify Me is said to work up to about 2 days ahead (gosnappy summary; unverified).

### 2.6 Analytics
- Actual vs. quoted wait, quote accuracy %, abandonment (walk-away) rate, waitlist-to-seated conversion, average wait by daypart, covers from waitlist vs. reservations (Toast, Tablein, Yelp analytics). Yelp added analytics to Waitlist in 2020.

### 2.7 Pricing reference
- Yelp Guest Manager is listed at about $99/month Basic (in-house and online waitlist plus reservations, 500 covers, two-way texting) and $299/month Plus (G2, Oct 2024). Older 2019 Yelp Waitlist pricing started at $249/month.

---

## 3. Wait-time estimation approaches (simple → advanced)

| # | Approach | How it works | Who uses it | Pros / cons |
|---|----------|-------------|-------------|-------------|
| 0 | **Manual quote** | The host eyeballs the floor and types a number | Tock (per competitor), every host as an override | Works when the host is experienced. Inconsistent, and depends on the shift. |
| 1 | **Fixed per-party-ahead** | quote = parties_ahead × N minutes, or a default quote | TablesReady fallback "default wait time" | Trivial. Ignores party size and table mix. |
| 2 | **Rolling average of actual waits** | Average actual wait of the last K parties seated, e.g. Waitwhile's default of the last 30 guests in the past 4 hours. Recalculated each time someone is seated. | Waitwhile, Waitlist.me | Self-correcting. Lags at rush onset and over-quotes at the tail. |
| 3 | **Per-party-size seating cadence × queue** | Average minutes between seatings of size-*s* parties for this weekday and hour, multiplied by the number of size-*s* parties ahead. TablesReady example: 5 parties of 2 ahead × 5 min → about 30 min. | TablesReady | Captures day-of-week effects and party-size differences. Needs months of data. |
| 4 | **Table-inventory simulation** | For each table that fits the party, take its expected free time (seated_at + expected turn time for party size and daypart, adjusted by course/check status from the POS). Subtract upcoming reservations holding those tables. Assign the queue in order and read off this party's projected seat time. | OpenTable ("estimated wait quotes based on the tables in the dining room"), Toast Tables "configure estimated quote times" (turn times per size) | Most explainable. Natively accounts for reservations. Turn-time assumptions must be maintained. |
| 5 | **ML on live + historical signals** | Model trained on past quotes vs. actual seat times. Features (from the Yelp blog summary, partly unverified): party size, queue length/composition, time of day and weekday, recent seat rate, restaurant-specific history. An offline training pipeline feeds an online prediction endpoint, with monitoring. | Yelp Waitlist (2019 eng. blog), Waitwhile "intelligent wait time estimation", NextMe "smart wait times" | Best at scale, across many restaurants. Overkill for one restaurant at launch. Waitwhile users have turned it off for inaccuracy (Capterra, 2019). |

**Display practices worth copying**
- Show a **range** and **parties ahead**, not a single number. Google's `WaitLength` carries `parties_ahead_count` and/or `estimated_seat_time_range` (start/end epoch seconds) and prefers both.
- For party sizes with no wait, return 0 parties ahead and a 0–0 range rather than omitting them (Google guidance).
- Quote slightly *over* when uncertain, but not too much. Tablein targets about 80% accuracy and recommends erring high. The vendor data above shows heavy over-quoting causes walk-aways.
- **Re-quote proactively**: if the projection moves more than X minutes, text the guest (Resy sends an auto-text when the quote is edited).

**Recommended for this project:** launch with approach 4, a table-inventory projection using per-party-size turn-time defaults. Calibrate it nightly with approach 3 statistics from the restaurant's own data, and always allow a host override. Record quote vs. actual for every party from day one so a model (approach 5) is possible later.

---

## 4. Waitlist state machine

### 4.1 Walk-in / remote waitlist entry

```
                 ┌──────────────── (remote join) ────────────────┐
                 ▼                                               │
  [created] ──► REMOTE_PENDING ("on the way") ──check-in──► WAITING
     │              │  (Resy "On the way")      (arrive/SMS reply │
     │              │                            /host taps)     │
     │              └──timeout before check-in──► EXPIRED        │
     │                                                           │
     └──(host/kiosk add)──────────────────────────────────────► WAITING
                                                                  │
   WAITING ──(optional) "you're next" SMS──► NEAR_FRONT           │
   WAITING / NEAR_FRONT ──host: table ready──► NOTIFIED           │
   NOTIFIED ──guest replies 1/confirm──► CONFIRMED (on way to stand)
   NOTIFIED / CONFIRMED ──host seats──► SEATED  (terminal; links to table/visit)
   NOTIFIED ──grace period elapses (e.g. 10 min)──► NO_SHOW (terminal; optionally → back to WAITING once via "re-queue")
   any non-terminal ──guest cancels (link or reply 9)──► CANCELLED (terminal)
   any non-terminal ──host removes──► REMOVED/LEFT (terminal; reason code: walked away, duplicate, etc.)
   WAITING ──quote changed──► WAITING (+ re-quote SMS, quote history row)
   end of service ──► EXPIRED (sweep all open entries)
```

**Data to capture on each transition** (for metrics): timestamp, actor (host / guest / system), quoted wait at join, every re-quote, notify time, seat time, table id, and source channel (walk-in, kiosk, QR, web, Google, Yelp).

### 4.2 "Notify me" (reservation waitlist) entry

```
ACTIVE (date, party size, time window) ──matching slot opens──► OFFERED (broadcast to all matching, or to one at a time with hold)
OFFERED ──guest books──► FULFILLED (creates reservation)
OFFERED ──slot taken by someone else──► ACTIVE (keep watching)
OFFERED ──hold expires (if hold model)──► ACTIVE / next guest offered
ACTIVE ──window passes──► EXPIRED ; ACTIVE ──guest cancels──► CANCELLED
```

**Design choice:** the incumbents use *broadcast, first-to-claim*, which is simple and fills fast but feels like a lottery to guests. The alternative is a *sequential hold*: offer the slot to person #1 with a 10–15 minute hold, then #2, and so on (unverified as an incumbent practice). It is fairer and suits a single restaurant with a known guest base. A hybrid is possible: a sequential hold when there are more than 4 hours to the slot, and broadcast inside that window.

---

## 5. Shared table inventory: walk-ins vs. reservations

- The waitlist estimate **must subtract tables held for upcoming reservations**. OpenTable bases its quotes on the actual tables in the dining room, which is the integrated model. Standalone waitlists (TablesReady, Waitwhile) can't do this, which is a big source of bad quotes.
- Common operator levers (mostly unverified, industry practice):
  - Reserve a percentage of covers or specific tables (bar, patio) for walk-ins.
  - Use per-time-slot pacing limits on reservations.
  - Set a "hold window": a table needed for a 7:30 reservation can take a walk-in at 6:15 only if the turn time fits.
  - Seat waitlist parties into no-show reservation tables after a lateness threshold. SevenRooms advises deciding in advance how long to wait, and Toast recommends seating the waitlist on a no-show.
- Remote joins effectively become **short-notice reservations without commitment**, which is why platforms throttle them (Resy snooze, Yelp only when there is a wait).
- **Notify Me guests are a second-tier demand pool.** OpenTable surfaces them to hosts so a late cancellation can be filled by phone or text.

---

## 6. SMS compliance and cost

### 6.1 Legal / regulatory (US)
- **TCPA**: a California federal court dismissed a class action over a restaurant's "table ready" text. A text tied to a transaction the guest initiated is not an ad, so prior express *written* consent wasn't needed. The plaintiff argued that a dinner-specials link made it advertising. **Lesson: no marketing content in waitlist texts.** (Manatt)
- Marketing texts require separate, clear opt-in. For scale, Bloomingdale's paid a $1.4M settlement over texts sent without consent (vendor-cited).
- **FCC revocation rule** (adopted 2024, effective April 11, 2025):
  - Consent can be revoked "by any reasonable means". Replies of *stop, quit, end, revoke, opt out, cancel, unsubscribe* are per se valid.
  - Revocations must be honored as soon as practicable and **within 10 business days at most**.
  - A single confirmation text is allowed.
  - A 2026 order may let senders designate an exclusive opt-out method; check its status.
- **Pitfall**: "cancel" is a TCPA revocation keyword *and* a natural waitlist reply. Use numeric replies for waitlist actions ("reply 9 to leave the list", as Resy does). Treat a bare "CANCEL" as both leaving the list *and* an opt-out, or confirm with a one-time follow-up (inference; get legal review).
- **CTIA / carrier rules** (unverified, from memory):
  - Include brand name and "Reply STOP to opt out" in the first message.
  - Support HELP.
  - Keep opt-out lists by number.
  - Avoid URL shorteners such as bit.ly; use a branded domain.

### 6.2 10DLC registration (US A2P long code)
- **The Campaign Registry fees via Twilio** (Aug 2025 schedule):
  - Brand registration: $4.50 (sole proprietor or low-volume) or about $46 for a standard brand with vetting.
  - Campaign vetting: $15.
  - Monthly campaign fee: about $2 (sole proprietor) or $10 (standard).
  - Vonage lists $1.50–$30 a month depending on use case, with a 3-month minimum.
- Pick the **"Customer Care" / "Account Notification"** style use case for waitlist texts (unverified). Keep a separate campaign if marketing is ever added.
- Alternative: a **toll-free number with toll-free verification** avoids TCR brand fees (unverified, from memory).

### 6.3 Per-message cost
- **Twilio US**:
  - Base price: about $0.0083 per segment, outbound or inbound.
  - Carrier pass-through fees: AT&T about $0.0035; T-Mobile $0.0045 from Jan 2026; Verizon about $0.005 (third-party).
  - All-in: about **$0.012–0.013 per segment**.
  - Failed message fee: $0.001.
- **Estimate** (assumption): 40 waitlist parties a night × about 3 messages (confirm, table ready, plus one reply or re-quote) × 30 nights ≈ 3,600 segments ≈ **$45/month**, plus the number and campaign fees.
- To keep costs down:
  - Keep messages under 160 GSM-7 characters. Emoji force UCS-2, which caps a segment at 70 characters.
  - Put details on the status page rather than in the SMS.
- RCS, WhatsApp or push notifications from a PWA are optional cheaper or richer channels later.

---

## 7. Metrics to build in from day one

- **Quote accuracy**: |actual − quoted|. Report the % within ±5 minutes and the % over-quoted vs. under-quoted (Tablein targets about 80% "accurate").
- **Walk-away (abandonment) rate** = parties that left / parties that joined. The Wisely target is 10% or less. Break it down by quote bucket, since Wisely data shows abandonment climbing steeply past a 60–90 minute quote.
- **No-show after notify rate**, and the median time from notify to seat.
- **Waitlist conversion**: joined → seated. Show it per channel (host, QR, web, Google, remote).
- **Average time before cancel**: Toast reports guests wait about 20 minutes on average before cancelling.
- **Notify Me fill rate**: openings filled from the notify list vs. left empty.
- **Covers and revenue from waitlist vs. reservations** (needs POS linkage).

---

## 8. Pain points & opportunities

| Pain point (source) | Opportunity for our system |
|---|---|
| Remote joiners don't show, or hosts still demand a physical check-in, which confuses guests (Blind anecdote; Yelp "check in by" time) | Make "on the way → arrived" explicit, with a one-tap "I'm here" on the status page and an SMS reply. Use a clear arrival deadline and an automatic grace period. |
| Quotes are inaccurate, especially at rush, and most errors are over-quotes, which cause walk-aways (Wisely; Waitwhile users turning off estimates, Capterra) | Use table-aware projection plus a range display, re-quote automatically when the projection shifts, and calibrate from the restaurant's own history. |
| Standalone waitlists don't see reservations, so quotes ignore held tables (structural) | Use one inventory model for both reservations and walk-ins; this is the core advantage of building our own. |
| Guests can't tell where they are (G2 Yelp reviews: "hard to track your position") | Live page with parties-ahead, a range, and a progress bar. Updates over WebSocket or SSE, with no app install. |
| Hosts forget to send "ready" texts and mark parties seated directly (TablesReady admission) | Make "Notify" the primary button on the host screen, and auto-send when a matching table is marked clean (optional). |
| Notify Me is a lottery; whoever taps fastest wins (Resy, OpenTable) | Use a sequential hold for small waitlists, show the guest their position on the notify list, and let regulars get priority by restaurant rule rather than by credit card. |
| Platform waitlists push diners into the platform's app and data (Yelp, Resy, OpenTable) | Web-first (PWA), owned guest data, and Google "Join waitlist" via a partner later if feasible. |
| Cost: Yelp Guest Manager costs about $99–$299 a month and older Yelp Waitlist pricing was $249+ a month | A self-built system's SMS costs about $50 a month plus hosting. |
| Hostile walk-in crowd at the door asking "why isn't my table ready?" (TouchBistro) | Put a public "now serving / current wait" display or QR at the door so guests can self-serve information. |
| Reply keywords collide with legal opt-out words | Use numeric replies, a deliberate STOP/CANCEL design, and log opt-outs (see §6.1). |

**Further ideas** (our own; not observed at incumbents unless noted):
- Let guests **wait at the bar** with the tab linked to their waitlist entry.
- **"Running 5 min late" reply** that extends the grace period once (Resy does this for reservations).
- **Smart party-size flexibility**: "Would you take bar seats now?" sent by SMS.
- **Pre-order drinks or appetizers** while waiting (unverified as a feature elsewhere).
- **Quote confidence**: show "~25–35 min (high confidence)" vs. a wider range when the data is sparse.

---

## 9. Recommendation

### Must-have (v1)
- Host-stand quick add: name, phone, party size, seating preference, notes, tags.
- Table-aware wait estimate, with per-party-size turn-time defaults and a host override.
- Confirmation SMS with a link to a **live status page** (position, range, leave button).
- "Table ready" SMS with a configurable **grace period** and auto-transition to no-show; manual seat, remove and cancel.
- **Two-way SMS** with numeric replies (1 = on my way / confirm, 9 = leave list). Compliant handling of STOP/HELP and other opt-out words.
- QR code at the door and a website link for **self-join**, with an on/off and snooze control and a party-size cap.
- Remote "on the way" state, with an "I'm here" check-in.
- A **shared inventory** with reservations (holds for upcoming bookings).
- **Logging of quote vs. actual**, plus basic metrics: accuracy, walk-away rate, conversion.
- 10DLC (or toll-free verified) registration; transactional-only templates.

### Nice-to-have (v2+)
- Reservation "Notify me" list with **sequential hold**, and host visibility of the notify list.
- Automatic re-quote texts when the projection shifts by 10 minutes or more.
- "You're next" pre-notification; "running late" reply that extends the grace period once.
- Kiosk mode on a second tablet.
- Calibrated per-daypart estimates (approach 3), with confidence ranges.
- Public "current wait" badge on the website.
- Google "Join waitlist" through the Actions Center. It requires partner status, so it is realistic only through an existing partner. An independent single restaurant would likely need to integrate via a provider, which makes it an uncertain path.
- Analytics dashboard by channel and daypart.

### Skip (for a single restaurant)
- A custom ML wait model. Revisit only after about 6 months of data, if approach 3/4 accuracy plateaus.
- Multi-location wait comparison.
- Marketing SMS campaigns. They bring a separate consent regime and legal risk; use email instead.
- Native iOS/Android apps; a PWA plus SMS is enough.
- GPS geofencing. It is unproven even at Yelp, has privacy and permission friction, and a "tap I'm here" covers the need.
- Paid priority or "skip the line" access; it alienates regulars (opinion).

---

## 10. Sources

**Yelp**
- What is Yelp Waitlist — https://yelp-support.force.com/article/What-is-Yelp-Waitlist
- Joining Yelp Waitlist remotely — https://yelp-support.force.com/article/How-can-I-use-Yelp-Waitlist-to-get-in-line-remotely?l=en_US
- Business Insider, how Yelp Waitlist works — https://www.businessinsider.nl/how-does-yelp-waitlist-work
- TechCrunch, 2016 Yelp–Nowait partnership — https://techcrunch.com/2016/08/10/yelp-will-soon-let-you-skip-the-line-at-restaurants-thanks-to-nowait-partnership
- TechCrunch, Yelp Connect and predictive wait — https://techcrunch.com/?p=1880713
- NRN Tech Tracker, Nowait Kiosk and On My Way — https://www.nrn.com/restaurant-technology/tech-tracker-yelp-adds-new-waitlist-features-for-restaurants
- Restaurant Dive, Nowait kiosks — https://www.restaurantdive.com/news/yelp-launches-nowait-kiosks-to-trim-restaurant-wait-times/541225/
- Restaurant Dive, takeout and analytics in Waitlist — https://www.restaurantdive.com/news/yelp-adds-takeout-features-enhanced-analytics-to-waitlist/595465/
- Yelp IR 2019 press release — https://www.yelp-ir.com/news/press-releases/news-release-details/2019/Yelp-Announces-New-Restaurant-Solutions-To-Better-Reach-Diners-and-Save-Consumers-Time/default.aspx
- Yelp Engineering, "Architecting Restaurant Wait Time Predictions" (fetch blocked; search extract only) — https://engineeringblog.yelp.com/2019/12/architecting-wait-time-estimations.html
- Secondary summary of the Yelp post — https://machinelearningatscale.substack.com/p/wait-time-yelp
- Blind thread on Yelp waitlist check-in (anecdote) — https://www.teamblind.com/post/wtf-is-yelp-waitlist-checkin-kue61co7
- G2 Yelp Waitlist — https://www.g2.com/products/yelp-waitlist/
- G2 Guest Manager pricing — https://g2.com/products/yelp-guest-manager/pricing
- Yelp Guest Manager Kiosk app — https://apps.apple.com/us/app/yelp-guest-manager-kiosk/id6446096417

**OpenTable**
- Restaurant solutions waitlist page — https://www.opentable.co.uk/restaurant-solutions/?p=22570
- Manage a waitlist tutorial — https://www.docsie.io/tutorials/opentable/manage-a-waitlist/
- Availability Alerts (Notify Me) — https://opentable.co.uk/blog/?p=15020
- Chowhound on Notify Me — https://www.chowhound.com/2052581/open-table-feature-reserve-popular-restaurant-last-minute-notify-me
- Notify Me in the reservation waitlist — https://www.opentable.com/restaurant-solutions/?p=117140
- Competitor comparison (TablesReady) — https://www.tablesready.com/opentable-alternative

**Resy, SevenRooms, Tock, Google**
- Resy Notify — https://blog.resy.com/2021/09/notify/ and https://helpdesk.resy.com/what-is-notify-and-how-does-it-work-BJrJzPQLu
- Resy Mobile / Remote Waitlist (search extract) — https://helpdesk.resy.com/how-to-use-mobile-waitlist-rkj_bD7Iu
- ResyOS on-premise features — https://resy.com/resyos/features/on-premise
- SevenRooms reservations and waitlist — https://sevenrooms.com/platform/reservations-waitlist/
- SevenRooms waitlist management — https://sevenrooms.com/blog/improving-restaurant-waitlist-management/
- SevenRooms Reserve with Google press release — https://sevenrooms.com/en/press/sevenrooms-expands-waitlist-functionality-integrating-with-reserve-with-google/
- SevenRooms waitlist hospitality guide — https://sevenrooms.com/blog/restaurant-waitlist-hospitality-guide/
- Tock waitlist — https://exploretock.com/join/restaurant-waitlist-app/
- TablesReady vs Tock — https://www.tablesready.com/tablesready-vs-tock/
- Google "Join the waitlist" — https://support.google.com/reserve/answer/9240445?hl=en
- Google Actions Center waitlists overview — https://developers.google.com/actions-center/verticals/reservations/waitlists/overview
- Google WaitEstimate definition — https://developers.google.com/actions-center/verticals/reservations/waitlists/reference/booking-server-api-rest/e2e-definitions/waitestimate-definition
- Google waitlist partner guidelines — https://developers.google.com/maps-booking/verticals/dining/guides/waitlist/waitlist-partner-guidelines

**Standalone waitlists and estimation**
- Waitwhile, how estimated wait is calculated — https://help.waitwhile.com/en/articles/1023510-all-about-the-estimated-wait-time-and-how-it-s-calculated
- Waitwhile intelligent wait time estimation — https://help.waitwhile.com/en/articles/9980010-intelligent-wait-time-estimation
- Waitwhile messaging — https://waitwhile.com/features/messaging/
- Waitwhile on Capterra — https://www.capterra.com/p/152494/Waitwhile/
- TablesReady, configuring estimated wait times — https://support.tablesready.com/article/39-configuring-estimated-wait-times
- Toast Tables quote times — https://support.toasttab.com/en/article/Toast-Tables-My-estimated-quote-times-are-inaccurate
- NextMe smart wait times — https://intercom.help/nextme-app/en/articles/7850809-smart-wait-times
- NextMe general settings — https://intercom.help/nextme-app/en/articles/8976101-general-settings
- Waitlist.me smart wait estimates — https://waitlist.me/features/smart-wait-estimates
- Sunset, how restaurants set wait times — https://sunset.com/food-wine/restaurants/how-restaurants-set-wait-times

**Metrics and pain points**
- Toast, waitlist data — https://pos.toasttab.com/blog/on-the-line/restaurant-waitlist-data
- Toast, optimizing your waitlist — https://pos.toasttab.com/blog/on-the-line/how-to-optimize-your-restaurant-waitlist
- Tablein, waitlist metrics — https://www.tablein.com/blog/restaurant-waitlist-metrics
- Wisely, waitlist abandonment — https://hospitality.getwisely.com/blog/how-top-restaurants-reduce-waitlist-abandonment-while-keeping-guests-happy
- Star Tribune on no-shows and fees — https://www.startribune.com/reservation-fees-restaurant-cancellation-fee-no-show-tock-open-table/601220037
- TablesReady guest messaging — https://www.tablesready.com/features/guest-messaging-waitlist-features/

**Compliance and cost**
- Manatt, "Table for Two: Restaurant's Text Did Not Violate TCPA" — https://www.manatt.com/Insights/Newsletters/TCPA-Connect/Table-for-Two-Restaurants-Text-Did-Not-Violate-T
- NRN, court ruling protects restaurants' text messaging — https://nrn.com/news/supreme-court-ruling-protects-restaurants-text-messaging
- FCC revocation order, Federal Register — https://www.govinfo.gov/content/pkg/FR-2024-03-05/html/2024-04587.htm
- Effective date — https://natlawreview.com/article/fccs-new-consent-revocation-rule-set-take-effect-april-2025
- Carlton Fields on the new opt-out rules — https://www.carltonfields.com/insights/publications/2025/mastering-the-new-tcpa-opt-out-regulations
- Twilio 10DLC fees — https://support.twilio.com/hc/en-us/articles/1260803965530
- Vonage 10DLC fees — https://api.support.vonage.com/hc/en-us/articles/360058158511
- Telnyx 10DLC fees — https://support.telnyx.com/en/articles/5634625
- Twilio US SMS pricing — https://www.twilio.com/en-us/sms/pricing/us
- Twilio, T-Mobile carrier fee change (Jan 2026) — https://support.twilio.com/hc/en-us/articles/44609260499995-T-Mobile-Messaging-Carrier-Fee-Changes-January-2026
- Message Central, all-in cost estimate — https://www.messagecentral.com/blog/twilio-sms-pricing-2026-what-a-us-text-really-costs
