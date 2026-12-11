# 08 — SMS and Email Notifications (Reservations + Waitlist)

> **Scope.** This file covers every guest and staff notification the system sends: which channel each uses, which provider sends it, how the number and domain get registered, US compliance, scheduling and reliability on the restaurant's on-premises Debian server, and inbound webhooks through Cloudflare Tunnel.
>
> **Method and caveats.** Written 2026-12-11 from web search results only. Direct page fetches were blocked by the session's network proxy (twilio.com, telnyx.com and plivo.com did not resolve), so vendor figures come from search-result extracts of vendor pages and third-party pricing guides. **Prices change often.** Check each vendor's live rate card before signing up. Anything marked **(unverified)** comes from general knowledge or memory, not a source I could see. None of this is legal advice; have counsel review the consent wording and the opt-out design.
>
> **Not repeated here** (see earlier files): the waitlist SMS feature set and the "table ready" TCPA case (04-waitlist-systems.md §2, §6), and the outbox table schema and offline behaviour (07-local-data-handling.md §2–3, `message_log`/`outbox` tables).

---

## 1. Summary and recommendation

**Recommended stack**

| Decision | Recommendation | Why |
|---|---|---|
| SMS provider | **Twilio Programmable Messaging** (via a Messaging Service). **Telnyx** is the cheaper alternative and works just as well. | Twilio has the best docs and SDKs (Node and Python), handles STOP/HELP automatically (REVOKE and OPTOUT added May 2025), has an SDK request validator, and is the easiest to hire help for. Telnyx's platform fee is about half of Twilio's ($0.004 vs $0.0083 per segment), saving roughly $75–90 a month at this volume. Put the provider behind a thin interface in the code so you can switch later. |
| Number type | **One local 10DLC number**, a **Standard brand** (the restaurant has an EIN) and **one "Low-Volume Mixed" campaign** covering Account Notifications and Customer Care. | A local area code looks familiar to guests and supports two-way texting. It costs about $46 once plus about $1.50–$10 a month. Short codes are overkill. A verified toll-free number is a fine fallback (see §4). |
| Email provider | **Postmark** (Basic $15 a month for 10k emails; Pro $16.50 if you want inbound parsing). | It focuses on transactional email, keeps separate "message streams" so marketing mail never hurts receipt delivery, has simple webhooks, and its price is trivial at this volume. **Amazon SES** is the cheapest option but takes more setup. **Resend** has the nicest developer experience. |
| Email from the Debian box | **Don't.** Send through the provider's API over HTTPS. | Residential and business ISP IPs usually block port 25, have no PTR record, and sit on blocklists (§7). |
| Sending domain | `notify.<restaurant-domain>` for transactional mail. Later, `news.<restaurant-domain>` for any marketing. Set up SPF, DKIM and DMARC, plus a custom Return-Path. | Keeps the reputations separate and passes Gmail, Yahoo and Microsoft sender rules. |
| Scheduling | A **DB-backed outbox plus a scheduler loop in one worker process**, run by systemd. Use Postgres with pg-boss or graphile-worker (Node) or Procrastinate (Python), or a plain `SELECT … FOR UPDATE SKIP LOCKED` loop. No Redis needed. | The job is enqueued in the same transaction as the reservation change. It survives restarts and internet outages. Stale-message expiry stops a "table ready" text from going out 40 minutes late. |
| Webhooks | A dedicated hostname such as `hooks.<domain>` on the same tunnel, **not behind Cloudflare Access**, with WAF skip rules and Bot Fight Mode off. Verify every signature against the public URL. | Cloudflare Access and Bot Fight Mode silently block provider webhooks. Signatures fail if the app rebuilds the URL as `http://localhost`. |

**Estimated monthly cost** for 3,000 reservations plus 2,000 waitlist parties: roughly **$230 a month** on Twilio plus Postmark, or **$140–$160** on Telnyx plus Postmark, plus about $60–75 one-time for registration (§12). SMS carrier fees, not the provider's platform fee, are now the largest single line.

**Five rules that prevent most problems**

1. No promotional content in any transactional SMS (see 04 §6.1).
2. Never perform an action on an HTTP GET from a link. Link scanners and previewers fetch URLs.
3. Use short links on your own domain, never bit.ly.
4. Give every queued message a "do not send after" time.
5. Keep the webhook hostname out of Cloudflare Access.

---

## 2. Message catalogue

Legend:
- **T** = transactional or informational: tied to a booking or waitlist entry the guest started. No marketing consent needed, but STOP must still be honoured.
- **M** = marketing: needs separate opt-in. For SMS that means prior express *written* consent.
- **S** = staff-internal.

Timing is a suggested default; make it configurable per restaurant.

| # | Message | Channel | Trigger | Timing | Type | Notes |
|---|---|---|---|---|---|---|
| 1 | **Booking confirmation** | Email (with .ics) + SMS | Reservation created (online or by staff) | Immediately | T | SMS: date, time, party size, a manage link, "Reply STOP to opt out" (first SMS to this number). Email: full details, policy, map, .ics, "Add to Google Calendar" link. |
| 2 | **Booking request received** (large party / needs approval) | Email + SMS | Request for a party above the auto-accept threshold | Immediately | T | "We received your request; we'll confirm by …". Pairs with #20. |
| 3 | **Request approved / declined** | Email + SMS | Staff action on #2 | Immediately | T | Approval doubles as the confirmation (#1). On decline, offer other times or a waitlist link. |
| 4 | **Modification confirmation** | Email (.ics with same UID, SEQUENCE+1) + SMS | Time, date or party size changed by guest or staff | Immediately | T | Cancel and re-plan all pending scheduled reminders. |
| 5 | **Cancellation confirmation** | Email (.ics `METHOD:CANCEL`) + SMS | Cancelled by guest or staff | Immediately | T | State whether a fee applies. Cancel pending reminders. |
| 6 | **Reminder: 24 h** (or the day before at about 10:00) | Email + SMS | Scheduler | About 24 h before, moved into the 09:00–20:00 window | T | Include confirm and cancel links (#7). If booked less than 24 h ahead, skip and send only #8. |
| 7 | **Confirm-by-link / reply request** | Inside #6, or a standalone SMS | Scheduler | With #6, or 48 h before for large parties | T | "Reply 1 to confirm, 9 to cancel" or a link to a confirm page. Update reservation status to `confirmed`. |
| 8 | **Same-day reminder** | SMS only | Scheduler | About 2–3 h before, or at 11:00 for dinner bookings; send only if not already confirmed (configurable) | T | Short; include the manage link. |
| 9 | **Running-late / "we're holding your table"** | SMS | Staff tap, or N minutes after reservation time with no check-in | +10–15 min | T | Optional; gives the guest a link to say "on my way" or cancel. |
| 10 | **Waitlist joined** | SMS (+ email if provided) | Party added (host stand, QR code or remote join) | Immediately | T | Quote, status-page link, "Reply 9 to leave", STOP language. See 04 §3. |
| 11 | **Quote changed** | SMS | Host changes quote by ≥ X min | Immediately; rate-limited to one per 15 min | T | Optional. |
| 12 | **You're next / almost ready** | SMS | Party reaches position ≤ N, or host taps | Immediately | T | "Reply 1 if you're on your way." |
| 13 | **Table ready** | SMS | Host taps "notify" | Immediately; **expire after about 10 min** if unsent | T | Highest-priority message. Starts the grace-period timer. |
| 14 | **Grace-period expiry** | SMS | Timer: no arrival N min after #13 | +5–10 min | T | "We couldn't hold your table; reply 1 to rejoin" or "you've been removed". Configurable. |
| 15 | **Notify-me slot offer** | SMS + email | A slot opens that matches a notify-me request | Immediately; offer valid for X min (first-come or held) | T (guest asked to be notified) | Signed claim link. Never batch-send at night; respect 09:00–21:00. |
| 16 | **Card required / payment link** | SMS + email | Booking in a prime slot or large party needs a card on file; staff-created booking without a card | Immediately; reminder at +6 h; auto-cancel deadline | T | Link to a Stripe-hosted page on our domain. Never put an amount plus "pay now" with a non-branded link (looks like phishing). |
| 17 | **No-show / late-cancel fee notice** | Email (+ optional SMS) | Fee captured | Immediately after capture | T | Amount, policy excerpt, how to dispute. The Stripe receipt can supplement it. |
| 18 | **Deposit / refund receipt** | Email | Payment or refund event | Immediately | T | May rely on Stripe or Square receipts instead. |
| 19 | **Post-visit feedback request** | Email (SMS only with marketing-grade consent) | Party marked "completed" | Next day about 10:00, or +3 h same evening | T/M borderline | Keep it a pure "how was your visit?" with no offers, or treat it as M. Include unsubscribe and List-Unsubscribe headers either way. Suppress if feedback was already given in the last 30 days. |
| 20 | **Staff alert: new large-party request / special request** | Email + SMS or push to the manager | #2 created; allergy notes; VIP | Immediately | S | Staff numbers are opted in as employees. Use a separate "staff" template set. |
| 21 | **Staff alert: system health** | Email + SMS to the owner | Outbox dead-letter, webhook failures, tunnel down (check from outside, see §10), SMS delivery failures above threshold | Immediately | S | Sent from an external monitor too, since the box itself may be offline. |
| 22 | **Daily summary** | Email to manager | Scheduler | 07:00–09:00 | S | Covers count, large parties, unconfirmed bookings, notes. |
| 23 | **STOP confirmation** | SMS (auto, provider) | Opt-out keyword | Immediately; exactly one | T | Provider-generated or our own. Mark the guest's `sms_opt_out_at`. |
| 24 | **HELP response** | SMS (auto) | HELP / INFO keyword | Immediately | T | Restaurant name, purpose, phone or URL, "Msg & data rates may apply", STOP instructions (§5.4). |
| 25 | **Marketing** (events, specials) | Email first; SMS only with a separate campaign | Manual | Respect quiet hours | **M** | Out of scope for v1 (04 §9). Needs a separate consent checkbox, separate email stream and subdomain, and a separate 10DLC campaign if done by SMS. |

**Channel rules of thumb**

- **Time-critical** (waitlist, table ready, same-day): SMS only. Email is too slow and often unread.
- **Reference material** (confirmation, policy, receipts, fees): email, which can hold detail and a calendar invite.
- **Both**: confirmation, modification, cancellation, 24 h reminder, payment link.
- **Fallback chain:** if the guest has opted out of SMS or SMS delivery failed permanently (invalid number, landline), fall back to email. If no email, show "unreachable" in the host UI so staff can call.

---

## 3. SMS providers (US, late 2026)

Figures are **list prices per SMS segment** from search extracts of vendor pages and 2026 third-party guides. Carrier pass-through fees are added on top by every provider.

| Provider | Outbound 10DLC (platform fee) | Inbound | Local number / month | Carrier fees | Two-way | Webhook signature | SDKs (Node / Python) | Notes |
|---|---|---|---|---|---|---|---|---|
| **Twilio** | **$0.0083** (since June 2025; was $0.0079) | $0.0083 | **≈ $1.15**; toll-free ≈ $2.15 | Passed through, plus a $0.001 fee per failed message | Yes; Messaging Service, auto STOP/HELP, Advanced Opt-Out | **HMAC-SHA1 `X-Twilio-Signature`** over full URL + POST params; SDK `validateRequest` | Official, mature (`twilio` npm / PyPI) | Best docs and ecosystem. Higher platform fee. Toll-free numbers can't disable STOP/UNSTOP auto-replies. |
| **Telnyx** | **$0.004** | $0.004, or free (sources conflict) | **≈ $1.00 + $0.10 SMS/MMS enablement** | Passed at cost, no markup | Yes | **Ed25519** (`telnyx-signature-ed25519` + `telnyx-timestamp`, signed over `timestamp|body`; public key; ±300 s replay window) | Official (`telnyx` npm / PyPI). One report says some pinned SDK versions verify webhooks wrongly, so test this. | Own network, cheapest major provider. 10DLC fees passed through at cost; campaign fees billed 3 months up front. |
| **Plivo** | **$0.0077** (long code), $0.0079 toll-free | $0.0077 | (unverified ≈ $0.50–$1) | On top | Yes | HMAC-SHA256 `X-Plivo-Signature-V3` + nonce (unverified) | Official | One Sept 2026 blog reports a ~40% price rise. Another says SMS may need the Enterprise plan; check that self-serve is still offered. |
| **Vonage** (Ericsson) | ≈ **$0.0081** outbound (third-party) | ≈ $0.0065 | (unverified ≈ $1) | Passed through (Vonage publishes the table) | Yes | JWT-signed webhooks for the Messages API (unverified) | Official (`@vonage/server-sdk`, `vonage` PyPI) | Two APIs (legacy SMS vs Messages) add confusion; small-customer support is weaker (unverified). |
| **Bandwidth** | **$0.004** | (unverified) | (unverified) | Passed through | Yes | Basic auth on callback URL (unverified); no HMAC | Official SDKs | Owns its network. Aimed at enterprises and platforms; self-serve onboarding for one restaurant is harder (unverified). |
| **AWS End User Messaging SMS** (formerly Pinpoint SMS / SNS SMS) | Per-message price not confirmed (pricing page extracts conflicting; AWS says "prices change frequently, check usage reports") | Inbound via SNS topic | 10DLC ≈ $1, toll-free ≈ $2 (older SNS page) | Included in the per-country price | Yes (two-way via SNS) | SNS message signatures (cert-based) | AWS SDK v3 / boto3 | 1 MPS per 10DLC number. Works but has heavy plumbing (SNS → HTTPS subscription, IAM). Sensible only if you already run on AWS. |
| **Square Messages** | Free tier; **Square Messages Plus $10 per location per month** | n/a | Square-provided number | Included | Yes, inside Square's app | — | **No public send API found** | Tied to Square Appointments. **Not usable** as the notification engine for a custom system. Fine for staff to text guests manually from the POS. |

**Carrier pass-through fees (outbound SMS, 10DLC, registered)** — these move several times a year:

| Carrier | Fee | Source / date |
|---|---|---|
| AT&T | $0.0035 (Vonage lists a change effective Apr 1 2026; Bandwidth also lists an Apr 1 2026 change) | Twilio, Vonage, Bandwidth |
| T-Mobile | **$0.0045** from Jan 19 2026 (was $0.003); applies to 10DLC, toll-free, short code and RCS | Twilio notice, Vonage table |
| Verizon | $0.004–$0.0045; usagepricing.com reports **$0.0050 from Oct 1 2026** | Vonage, usagepricing |
| Others / US Cellular | $0.004–$0.005 | Twilio guides |

Planning number: about **$0.0042 average carrier fee per outbound segment**. Some carriers also charge on inbound (Twilio lists T-Mobile inbound 10DLC at $0.0025).

**Reliability notes**
- All of these providers send through the same US carriers, so delivery mostly depends on **registration quality and content**, not on which provider you pick.
- Twilio and Telnyx both publish status pages (unverified URLs).
- Telnyx and Bandwidth run their own networks. Twilio relies on upstream carriers (unverified).
- **Throughput is not a concern here.** Low-volume 10DLC campaigns handle a few messages per second (AWS: 1 MPS per number). A Friday-night rush is perhaps 20 messages a minute.

**Two-way design note.** Inbound replies ("1", "9", "running late", free text) arrive as a webhook. Route them to:
1. opt-out and HELP handling,
2. a numeric-command parser for the guest's most recent active entity (waitlist entry or reservation),
3. anything else goes to a **host inbox** in the staff UI, so free-text replies like "can we add a high chair?" reach a human.

Map inbound messages by phone number to the most recent *active* reservation or waitlist entry. Guests may have several, so prefer the waitlist entry, then the soonest reservation today.

---

## 4. Number type and registration

### 4.1 Options compared

| | **10DLC local number** | **Toll-free (verified)** | **Short code** |
|---|---|---|---|
| What guests see | A local number like (512) 555-…; can also take voice calls if wanted | 8XX number | 5–6 digit code |
| Registration | TCR **brand** + **campaign** via the provider | **Toll-free verification** form via the provider | Carrier application via the provider |
| One-time cost | Brand $4.50 (sole prop or low-volume) or **≈ $46** (standard incl. vetting $41.50); campaign vetting **$15** | No TCR fees (verification fee not found; unverified free) | Thousands of dollars per year (unverified: ~$1,000+/month lease on Twilio) |
| Monthly | Number ≈ $1–1.15 + campaign **$1.50 (Low-Volume Mixed)**, **$2 (sole prop)**, **$10 (standard)** | Number ≈ $1–2.15 | Very high |
| Approval time | Reported ~7–10 days (vendor blog). Sole-prop campaigns are often auto-approved. | Median ~2.3 days, mean 17 days in one 3,000-sample study; Azure says 5–6 weeks. **Unverified toll-free numbers cannot send.** | 8–12 weeks (unverified) |
| Fit for one restaurant | **Best.** Local, cheap, two-way | Good fallback | Overkill |

### 4.2 Brand type

- **Sole proprietor** brands are for individuals **without an EIN**. They allow 1 campaign and 1 number, have lower throughput, and are often auto-approved. A restaurant LLC or corporation has an EIN, so register a **Standard brand**: legal name, EIN, address, website, and a contact person.
- **Standard brand with secondary vetting** (≈ $41.50) raises the trust score and therefore throughput.
- A "Low Volume Standard" brand ($4.50) exists on Twilio for senders under about 6,000 segments a day (unverified threshold). This restaurant's peak is about 500 a day, so it qualifies. Its throughput is lower but still ample.
- From Feb 17 2026, toll-free verification also requires **business registration number** fields (BRN, BRN type such as EIN, issuing country). Toll-free now largely mirrors 10DLC checks.

### 4.3 Campaign use case

- **Low-Volume Mixed** (or plain **Mixed**) declaring two sub-use-cases:
  - **Account Notifications**: status updates about something the recipient owns or started, such as a reservation or waitlist position. Vonage lists appointment reminders under it.
  - **Customer Care**: two-way support conversation (host inbox replies).
- Alternatively, register only **Account Notifications** if two-way free text isn't offered.
- Do **not** select Marketing unless you will really send promotions. If you add marketing later, register a separate campaign.

**What carriers check** (Telnyx, Vonage, Twilio guidance; some details unverified):
- **Description**: who the sender is, who receives messages, and why. Example: "Ristorante X sends reservation confirmations, reminders and waitlist table-ready alerts to guests who booked or joined our waitlist and provided their mobile number."
- **2–5 sample messages** that match production. Include the brand name, a sample link on **your own domain**, and opt-out language. No bit.ly links; Twilio error 30963 lists public shorteners as not permitted.
- **Opt-in description plus evidence**: the URL of the booking page showing the SMS consent text, or a screenshot. For walk-in waitlist entries, describe the verbal or tablet consent: "Host asks guest for mobile number to text when table is ready; host-stand tablet shows consent notice."
- **Opt-in, opt-out and HELP messages and keywords.**
- **Privacy policy** on the website stating that mobile numbers and SMS consent are **not shared with third parties for marketing** (a common rejection reason; unverified wording requirement).
- **Website must be live** and its brand must match the brand registration.
- Flags: embedded links (yes), embedded phone numbers (yes), age-gated (no — even if the restaurant has a bar, messages aren't about alcohol), direct lending (no).

**Sample messages for registration** (GSM-7, each under 160 characters):
- `Ristorante X: Your table for 4 is confirmed for Fri Dec 12 at 7:30pm. Manage: https://rx.example.com/r/K7f2 Reply STOP to opt out.`
- `Ristorante X: Your table is ready! Please come to the host stand within 10 min. Reply 1 if you're on your way, 9 to leave the list.`
- `Ristorante X: Reminder - table for 2 tomorrow 6:00pm. Reply 1 to confirm or 9 to cancel. Details: https://rx.example.com/r/a9Qe`

### 4.4 Timeline to budget

Plan **2–4 weeks** before go-live:
1. Website privacy policy and SMS terms published, with consent text on the booking page (days 0–2).
2. Brand registration plus vetting (minutes to a few days).
3. Campaign review (about 1–2 weeks, possible rejection and resubmit).
4. Link the number to the Messaging Service.

Unregistered 10DLC traffic is blocked by US carriers (unverified that it is now 100% blocked, but treat it as true).

---

## 5. Compliance (US)

### 5.1 TCPA basics as they apply here

- **Informational texts** (confirmations, reminders, table ready) tied to a transaction the guest started need **prior express consent**. Giving your number for that purpose is generally treated as such consent (FCC interpretation; unverified wording). A federal court dismissed a TCPA suit over a restaurant "table ready" text (04 §6.1).
- **Marketing texts** need **prior express written consent**: a clear, separate, unchecked checkbox or keyword opt-in, never a condition of booking.
- **Keep transactional texts strictly free of promotion.** "Try our new brunch!" inside a reminder turns it into marketing.

### 5.2 FCC revocation rules (current state, December 2026)

- **In force since April 11 2025:**
  - Consent can be revoked by **any reasonable means**.
  - Replies of **stop, quit, end, revoke, opt out, cancel, unsubscribe** are per se valid.
  - Revocations must be honoured **as soon as practicable and within 10 business days**.
  - **One confirmation text** is allowed. It must confirm the opt-out and contain no marketing.
- **"Revoke-all" rule: delayed, then narrowed.**
  - The original rule made an opt-out from one kind of message cover all robocalls and robotexts from the sender. The Bureau delayed it from Apr 11 2026 to Jan 31 2027.
  - A **Report & Order adopted Sept 30 2026** (published around Oct 26 2026; effective about 30 days later, **≈ late Nov 2026**) narrowed it. An opt-out from an **informational** message now covers only that informational category. An opt-out from a **promotional** message revokes consent for all marketing.
  - The same order lets senders **designate an exclusive opt-out method**. For texts, a sender using reply keywords as the exclusive method must include at least one standardized keyword in each message (e.g. "Reply STOP to opt out") and still accept all seven words.
  - An FNPRM is still open on a shorter deadline, mandatory two-way texting and confirmation texts.
  - Sources disagree on exact dates; confirm against the Federal Register text.
- **Practical design:**
  - Twilio's default opt-out list already includes **STOP, STOPALL, UNSUBSCRIBE, CANCEL, END, QUIT, REVOKE, OPTOUT** (REVOKE and OPTOUT added May 13 2025). It blocks further sends to that number from the sender (Twilio error 21610) and auto-replies once.
  - **Mirror that in our DB too**: on an inbound opt-out keyword or a provider opt-out webhook, set `guest.sms_opted_out_at`, write an audit row, and stop all queued SMS for that number at **send time**, not just at enqueue time.
  - Also catch **natural-language opt-outs** ("please stop texting me", "don't text me") with a small matcher. Flag uncertain cases to the host inbox and treat them as an opt-out.
  - **The CANCEL collision:** "cancel" is both a waitlist and reservation intent and a legal opt-out word. Use **numeric replies (1/9)** for actions. If a guest texts "CANCEL", the provider opts them out. Our handler should *also* cancel or remove the active waitlist entry or reservation, and the confirmation reply can say so: "You've been removed from the waitlist and won't receive more texts. Reply START to resubscribe." Get legal review (04 §6.1).
  - Re-subscribe: START / UNSTOP / YES. On toll-free numbers Twilio only honours START and UNSTOP.

### 5.3 CTIA guidelines and carrier rules

These are not law, but carriers enforce them through filtering and campaign suspension.
- The **first message** to a number states the brand, the purpose and opt-out instructions. Many senders add "Msg & data rates may apply. Msg frequency varies."
- **One final opt-out confirmation**, then silence.
- **HELP must always get a reply**, even from non-subscribers. Include program or brand name, description, frequency, a support phone or URL, and STOP instructions.
- Keyword matching must ignore case and punctuation.
- **No public URL shorteners**: AT&T and T-Mobile reportedly block bit.ly, tinyurl, rb.gy, rebrand.ly and similar. Avoid SHAFT content (sex, hate, alcohol, firearms, tobacco). A restaurant must not promote alcohol by SMS without age-gating (unverified nuance).

### 5.4 HELP / opt-out templates

- HELP: `Ristorante X reservations & waitlist alerts. Msg freq varies. Msg&data rates may apply. Help: (512) 555-0100 or rx.example.com/help. Reply STOP to opt out.`
- STOP confirmation: `Ristorante X: You're unsubscribed and won't get more texts. Reply START to resubscribe.`

Both are under 160 characters and GSM-7.

### 5.5 Quiet hours and state "mini-TCPA" laws

- Federal TCPA telephone-solicitation hours are 08:00–21:00 in the recipient's local time.
- **Florida, Oklahoma and Maryland** restrict to **08:00–20:00** and cap **3 messages per 24 h on the same subject** (sources describe these limits for telephone solicitations; Maryland's status is described inconsistently).
- These laws target **marketing**. Guest-started real-time messages such as "table ready" are generally outside them (unverified; confirm the exemption text with counsel).
- **Policy for this system:**
  - Real-time messages the guest triggered (confirmation right after booking, waitlist messages) go out any time the restaurant is open.
  - **Scheduled** messages (reminders, feedback, payment-link nudges, notify-me offers) go only between **09:00 and 20:00** in the restaurant's time zone. Phone area codes don't reliably reveal where a guest is.
  - Cap automated messages per reservation; three in 24 h is a sane default.

### 5.6 Consent capture and record keeping

- **Online booking form:**
  - A phone field.
  - Under it, a consent sentence, either checked by default for transactional messages (acceptable for informational; unverified) or an explicit checkbox (safer): *"Text me booking confirmations, reminders and updates for this reservation. Msg & data rates may apply. Reply STOP to opt out. [Terms] [Privacy]"*.
  - A **separate, unchecked** checkbox for marketing (*"Send me news and offers by text"*), never required to book.
- **Host stand or walk-in:** the host asks "OK to text you when your table's ready?". The UI records `consent_source='staff_verbal'`, the staff user id and the timestamp.
- **QR-code waitlist self-join:** same as the online booking form.
- **What to store per guest:**
  - `sms_transactional_consent_at`, `source` (web / staff / qr / sms-keyword), `ip`, `user_agent`, `form_version` and the **exact consent text shown** (or a hash plus a version table).
  - `sms_marketing_consent_at` (separate) and `email_marketing_consent_at`.
  - `sms_opted_out_at` and `opt_out_keyword`.
  - Keep **5 years** at least; the TCPA limitations period is 4 years (unverified).
- **Per message**, keep `message_log`: provider id, template id and version, the body as sent, segments, status history and error codes (07 §4).

### 5.7 Email law

- **CAN-SPAM** applies to commercial email. Transactional or relationship messages (confirmations, receipts, fee notices) are exempt from the unsubscribe requirement, but must not be deceptive (unverified detail).
- For the feedback email and any newsletter, include a physical address, a working unsubscribe, and RFC 8058 one-click headers (§7).

---

## 6. Email providers

| Provider | Price at ~10k emails/month | Free tier | Inbound email | Webhooks / events | Notes |
|---|---|---|---|---|---|
| **Postmark** | **Basic $15/10k** (overage $1.80/1k); Pro $16.50; Platform $18 | 100/month developer tier | Yes on **Pro/Platform** (inbound parsed to JSON and POSTed to your URL) | Delivery, bounce, spam complaint, open, click, subscription change. Secured with basic auth plus IP allowlist (unverified; no HMAC signature) | Transactional-first. **Message Streams** separate transactional from broadcast. Strong deliverability reputation. Best fit. |
| **Resend** | Pro **$20/50k** (Free 3k/month, 100/day — too small) | 3,000/month | Yes (receiving; counts against quota) — one review disagrees | Signed via Svix (`svix-id`, `svix-signature`) (unverified) | Excellent DX and React Email templates. Younger company. |
| **Amazon SES** | ≈ **$0.10/1k** à la carte (≈ $1/month). New accounts default to the **"Essentials" plan (≈ $0.16/1k, third-party)** since Jul 21 2026. | Old 3k/month free tier ended for new accounts Jul 21 2026; $200 AWS credits instead | Yes (receipt rules → S3/SNS/Lambda; $0.10/1k + chunk fees) | Via SNS / EventBridge (signed SNS) | Cheapest. Needs an AWS account and IAM, and starts in **sandbox mode** until you request production access. More plumbing. |
| **SendGrid** (Twilio) | Essentials from **$19.95/month** | **Free plan retired May 2025**; 60-day trial | Inbound Parse | Event webhook with ECDSA signature (unverified) | Fine but no advantage. Shared-IP reputation complaints are common (unverified). |
| **Mailgun** (Sinch) | ~$15–35/month entry (unverified) | ~100/day free (unverified) | Strong inbound routing | HMAC-signed webhooks (unverified) | Good if heavy inbound routing is needed. |
| **Brevo** | Paid from ~$9/month (competitor table) | 300/day free, with "Sent with Brevo" branding | Yes (inbound parsing; unverified) | Yes | Marketing-suite oriented. Has SMS too, but not a fit for two-way waitlist SMS. |

**Recommendation:** **Postmark** for transactional email. Use its separate Broadcast stream later for newsletters, or use a marketing tool such as Square Marketing on a separate subdomain.
- Do you need inbound email? Probably only so guests can **reply to a confirmation email**. Simplest approach: set `Reply-To:` to the restaurant's real mailbox (e.g. Google Workspace), so replies reach a human with no inbound parsing. Postmark Basic is then enough.
- If cost matters above all, SES at about $1–2 a month is fine once production access is approved.

---

## 7. Domain setup and deliverability

### 7.1 Why not send mail directly from the Debian server

- **Port 25 is usually blocked** outbound on residential and many business connections (e.g. AT&T consumer broadband).
- You typically **cannot set a PTR (reverse DNS)** record on an ISP-assigned IP. Gmail effectively expects a matching rDNS.
- Dynamic and residential ranges are commonly listed on **Spamhaus PBL**, so direct-to-MX delivery is "a losing game".
- A self-hosted MTA needs constant reputation care. Your reminder emails would land in spam exactly when it matters.
- **Use the provider's HTTPS API** over port 443 through normal outbound internet. The tunnel is only needed for *inbound*. Outbound HTTPS works from the box as long as the internet is up.

### 7.2 DNS records

Example for `notify.example.com` with Postmark or SES (provider supplies exact values):

| Record | Purpose |
|---|---|
| **DKIM** (CNAME or TXT at `xxxx._domainkey.notify.example.com`) | Provider signs mail; aligns with the `From:` domain. |
| **SPF** via custom Return-Path / MAIL FROM (e.g. `pm-bounces.notify.example.com` CNAME, or SES `MAIL FROM` subdomain with MX + TXT) | Gives SPF alignment. **Don't** pile includes onto the apex SPF record already used by Google Workspace or Microsoft 365: one SPF record per name, max 10 DNS lookups. |
| **DMARC** `_dmarc.example.com` → `v=DMARC1; p=none; rua=mailto:dmarc@example.com` | Start at `p=none`, watch reports 2–4 weeks, then move to `quarantine` and later `reject`. Gmail and Yahoo require DMARC from bulk senders. Gmail is tightening DMARC handling. |
| (Optional) **BIMI** | Logo in inbox; needs `p=quarantine`/`reject` and a VMC/CMC certificate. Not worth it for v1. |

### 7.3 Gmail / Yahoo (Feb 2024) and Microsoft (May 2025) sender rules

- **Bulk senders** are those sending about 5,000+ messages a day to Gmail. This restaurant will be far below that, but meet the rules anyway because filters apply similar standards to everyone.
- **Requirements:**
  - SPF **and** DKIM, plus DMARC (at least `p=none`) with alignment.
  - Valid forward and reverse DNS (handled by the provider).
  - TLS.
  - **Spam-complaint rate under 0.3%** (aim under 0.1%).
- For marketing and subscribed mail: **one-click unsubscribe** per **RFC 8058**.
  - `List-Unsubscribe: <https://notify.example.com/u/TOKEN>, <mailto:unsub@…>`
  - `List-Unsubscribe-Post: List-Unsubscribe=One-Click`
  - Honour within **2 days**.
  - Also include a visible unsubscribe link in the body.
- Microsoft (Outlook.com) has enforced similar SPF, DKIM and DMARC rules for senders over 5k a day since May 5 2025.
- **Apply one-click headers to the feedback email too.** It is the message most likely to be reported as spam.

### 7.4 Content hygiene

- Send a plain-text alternative with every HTML email.
- Use a `From: "Ristorante X" <reservations@notify.example.com>` and a `Reply-To:` pointing at a monitored mailbox.
- Keep the email small (under 100 KB HTML) with few images. Don't use link-tracking redirects on transactional mail; Postmark lets you disable tracking per stream.

---

## 8. Links, signed tokens and .ics

### 8.1 Short links on your own domain

- **Never use bit.ly or tinyurl.** Carriers filter them, Twilio forbids public shorteners on 10DLC, and they break the brand match between your registration and your messages.
- Use your own short host, e.g. `rx.example.com/r/K7f2Qp`, served by the app through the tunnel.
- Twilio also offers a branded link-shortening feature on your own domain (unverified pricing). Self-hosting is trivial: a `short_link` table with `code` (8–10 random base62 characters), `target`, `purpose`, `expires_at` and `clicks`.
- The **first message** should ideally contain the brand name and a link only to your own domain. Some vendors say avoid links in the first message entirely, but a manage link in a confirmation is normal and carriers accept it with a registered campaign (inference).

### 8.2 Action tokens (confirm / cancel / claim slot / pay)

- **Two styles:**
  1. Opaque random token (≥ 128 bits) stored **hashed** in a DB table `action_token(id, token_hash, purpose, reservation_id, expires_at, used_at, created_at)`.
  2. A signed token (HMAC-SHA256 over `purpose|id|exp`, e.g. via `itsdangerous`, or a JWT with a short expiry).
- **Prefer opaque plus DB.** It is easy to revoke and makes single-use trivial, and the short link and the token can be the same thing.
- **Expiry rules:**
  - Manage-reservation link: until reservation end + 24 h.
  - Confirm link: until reservation start.
  - Notify-me claim: the offer window (5–15 min).
  - Payment link: until auto-cancel deadline.
  - Feedback: 14 days.
- **Single-use** for state-changing actions such as claim slot and cancel. A **manage page** can be multi-use.
- **Never mutate on GET.** Link expanders fetch links before the guest taps: iMessage/Android link previews, Microsoft Defender Safe Links, Gmail's proxy and corporate scanners (unverified for specific vendors, but widely reported). So GET renders a page with a big **"Confirm my table"** / **"Cancel reservation"** button, and the **POST** performs the action. Use CSRF protection or a same-site check on the POST.
- Show reservation details on the page only after the token checks out. Don't put guest names in URLs.
- Rate-limit token lookups per IP in the app or with Cloudflare rate limiting. Return the same 404 page for expired or unknown tokens.

### 8.3 Link previews in SMS

- iOS and Android render a rich preview of the first link in a message (unverified detail). Add **Open Graph tags** (`og:title` "Your reservation at Ristorante X", `og:image` = logo) to the manage page. Make sure it renders without login and **without side effects**.
- Don't put guest PII in the OG tags, because previews can appear on lock screens.

### 8.4 Calendar attachments (.ics)

From RFC 5545/5546 knowledge (unverified details):
- Attach `invite.ics` as `text/calendar; method=PUBLISH; charset=UTF-8`, and/or include an inline `text/calendar` MIME part.
  - `METHOD:PUBLISH` adds the event without RSVP buttons. Prefer it.
  - `METHOD:REQUEST` makes Gmail and Outlook show "invitation" UI, which confuses guests.
- `UID` must be stable per reservation, e.g. `res-<uuid>@example.com`.
- On modification, send the same `UID` with `SEQUENCE` incremented and an updated `DTSTAMP`.
- On cancellation, send `METHOD:CANCEL` with `STATUS:CANCELLED`. Support is patchy with PUBLISH-style events, so also say it in the body text.
- Use `DTSTART;TZID=America/Chicago:20261212T193000` with a `VTIMEZONE` block, or UTC `…Z`. Set duration to the expected turn time.
- Set `LOCATION` to the restaurant's address and `URL` to the manage link. Put the policy and manage link in `DESCRIPTION`.
- Add a `VALARM` (e.g. −PT2H) only if you're sure guests want it.
- Also offer an **"Add to Google Calendar"** web link (`calendar.google.com/calendar/render?action=TEMPLATE&…`). Many mobile users never open attachments.
- Do not attach .ics to SMS (that would need MMS). Link to `/r/<code>.ics` instead.

---

## 9. Templates, segments and i18n

### 9.1 Segments

- **GSM-7**: 160 characters in a single segment; **153 per segment** when concatenated.
- **UCS-2** (anything outside GSM-7, including emoji, curly quotes `’ “ ”`, em-dash `—`, many accented letters outside the GSM set): **70 single / 67 per segment**.
- One emoji or a smart quote pasted from Word doubles or triples the cost and can split a message into 3–4 parts.
- **Defensive measures:**
  - Normalize templates and **merge fields** (guest names) to GSM-7: smart quotes → straight, em-dash → hyphen, ellipsis → "...".
  - Compute segments at render time and **store them**. Warn in the template editor when a message exceeds 1 segment (or 2 for confirmations).
  - Guest names with non-GSM characters (e.g. Vietnamese, Polish ł, Chinese) force UCS-2. Either accept it or use the first name only, transliterated (a business choice).
- Twilio's "Smart Encoding" can do this automatically (unverified exact name and behaviour); do it in our own code anyway.

### 9.2 Templates

- Store templates in the DB keyed by `(message_type, channel, locale, version)` with variables `{restaurant_name}`, `{first_name}`, `{date_local}`, `{time_local}`, `{party_size}`, `{manage_url}`, `{quote_range}`, `{grace_minutes}`.
- Render with a logic-light engine (Mustache/Handlebars, Jinja2 sandboxed, or MJML/React Email for HTML email).
- Keep the **version id in `message_log`** so you can prove what was sent.
- Every SMS template starts with the brand name: `Ristorante X:`.
- "Reply STOP to opt out" goes **in the first message to a number** and in any message after a long gap (e.g. 30+ days), or in every message to satisfy the 2026 exclusive-opt-out disclosure option (§5.2). The cheapest compliant choice is to include it in confirmation and waitlist-joined messages and leave it out of "table ready".

### 9.3 Localization

- Store the guest's `locale` (from the browser `Accept-Language` or a booking-page language toggle; host can set it).
- Ship en-US plus es-US at minimum. Spanish text stays GSM-7 if you avoid characters outside the GSM set: `á é í ó ú ñ ü ¿ ¡` are mostly GSM-7, but uppercase accented and `ó`-style edge cases vary (unverified — test each template with a segment counter).
- Format dates and times with the restaurant's time zone and the guest's locale (ICU / `Intl.DateTimeFormat` / Babel).
- HELP and STOP auto-replies also need the guest's locale. Twilio's Advanced Opt-Out supports language variants (unverified).

---

## 10. Scheduling and reliability on the Debian server

### 10.1 Architecture

```
 App (web/API)                       Worker (systemd service, 1 process)
 ───────────────                     ──────────────────────────────────
 BEGIN                               loop:
  UPDATE reservation …                 1) scheduler tick (every 30-60 s):
  INSERT outbox(kind='notify',            find reservations needing reminders
    msg_type, entity_id,                  → INSERT outbox rows (idempotent key)
    dedupe_key, send_after,            2) claim due rows:
    expires_at)                           SELECT … WHERE status='pending'
 COMMIT                                     AND send_after<=now()
                                            FOR UPDATE SKIP LOCKED LIMIT 20
                                       3) re-check state (still valid? opted out?
                                          expired? quiet hours?) → render → send
                                       4) mark sent / schedule retry / dead
 Webhook endpoint ──► INSERT inbound_event (raw, verified) ──► worker processes
```

- **Outbox in the same transaction** as the business change (07 §3).
- **Reminders as rows, not timers.** Don't create one cron entry per reservation. When a reservation is created or modified, (re)compute its reminder rows with a `send_after` value. On cancel or modify, mark old pending rows `superseded`. Alternatively, the scheduler tick derives reminders by querying reservations whose reminder is due and not yet sent. That pattern is stateless and self-healing; use `dedupe_key = 'reminder24:'||reservation_id||':'||reservation.version`.
- **Re-validate at send time:**
  - Reservation still active and its time unchanged?
  - Guest not opted out?
  - Not past `expires_at`?
  - Inside quiet hours for scheduled types?

  This one check prevents most embarrassing messages.
- **Stale-message expiry:**

  | Message | Drop after |
  |---|---|
  | `table_ready` | 10 min |
  | `youre_next` | 10 min |
  | `notify_me_offer` | the offer window |
  | `reminder_same_day` | the reservation start |
  | `confirmation` | 24 h; send anyway if late, but adjust wording |

  When a message is dropped, show it in the host UI ("Table-ready text NOT sent — call guest").
- **Idempotency to providers:**
  - Twilio has no idempotency-key header on Message create (unverified). Protect with our own `outbox.id` and state machine: mark `in_flight` before calling, and if the worker crashes mid-call, reconcile by looking up recent messages to that number before retrying (or accept a rare duplicate).
  - Postmark: also no idempotency key (unverified). Use the same approach.
  - Stripe *does* support `Idempotency-Key`.
- **Retries:** exponential backoff with jitter (e.g. 15 s, 1 m, 5 m, 15 m, 1 h, max ~6 attempts, capped by `expires_at`).
  - Retry on network errors, 429 and 5xx.
  - **Don't retry** 4xx permanent errors: invalid number, opted out (21610), unverified sender, landline. Mark `dead` with a reason and fall back to the other channel.
- **Rate limits:** a simple per-provider token bucket in the worker, e.g. ≤ 1 SMS a second per number, which is plenty. Postmark and SES limits are far above this volume.

### 10.2 Queue / scheduler options (framework-agnostic)

| Option | Stack | Pros | Cons |
|---|---|---|---|
| **Plain DB outbox + `SKIP LOCKED` loop** | Any (Postgres; SQLite with one worker) | Zero new infrastructure; fully transactional; easy to inspect | You write the retry and backoff code (~150 lines) |
| **pg-boss** | Node + Postgres | SKIP LOCKED, retries, cron, singleton jobs. **Since v12.17 (Apr 2026) `send` accepts `{ db }` to enqueue inside your transaction.** | Postgres only |
| **graphile-worker** | Node + Postgres | LISTEN/NOTIFY (no polling), retries with backoff, crontab, transactional enqueue | Postgres only |
| **Procrastinate** | Python + Postgres | Async, retries, periodic tasks (unverified details) | Smaller community |
| **Celery + Celery Beat** | Python + Redis/RabbitMQ | Ubiquitous | Extra broker. Enqueue isn't transactional (needs an outbox anyway). Heavy for one restaurant. |
| **BullMQ** | Node + Redis | Feature-rich: priorities, rate limiting, flows | Adds Redis (another stateful service to back up). Not transactional with the app DB. |
| **River** | Go + Postgres | Transactional, fast | Go only |
| **cron / systemd timers** | OS | Good for *coarse* jobs (nightly summary, cleanup, backups, health pings) | Not for per-message scheduling or retries |

**Recommendation:**
- Use **Postgres** (also favoured in 07) plus **pg-boss or graphile-worker** (Node) or **Procrastinate** (Python), or the plain outbox loop if on SQLite.
- Run the worker as a **systemd service** with `Restart=always` and `WatchdogSec`, with logs to journald.
- Use **systemd timers** only for nightly jobs.
- Skip Redis.

### 10.3 What happens when the internet drops

- **Outbound:** rows stay `pending` and retry with backoff. Expired real-time messages are dropped and surfaced to the host. The host UI shows a banner: "Offline — texts queued; call guests for urgent updates" (07 §2).
- **Inbound webhooks** fail while the tunnel is down:
  - **Twilio**: inbound-message webhooks are not retried by default. Twilio uses fallback URLs, and connection-override parameters allow retries (unverified). Configure a **Fallback URL**, possibly a tiny cloud function that stores the payload. At minimum, **reconcile on reconnect** by listing messages received since the last-seen timestamp via the Messages API and processing any unseen SIDs.
  - Status callbacks: reconcile by fetching message status for `in_flight`/`sent` rows older than N minutes.
  - **Stripe** retries webhooks for days (unverified exact window).
  - **Postmark** retries bounce webhooks (unverified schedule).
- **Opt-outs received during an outage** are still applied by the provider (Twilio blocks sends to opted-out numbers server-side), so compliance holds even if our DB is behind. Reconciliation then syncs our DB.
- **External monitoring:** a free uptime monitor (e.g. Healthchecks.io-style dead-man's switch; unverified product choice) pinged every minute by the worker, plus an HTTP check of `https://hooks.example.com/health`. Alerts go to the owner via email or SMS from the *monitor's* infrastructure, not ours.

### 10.4 Delivery-status webhooks

- Twilio: set `StatusCallback` on each message (or on the Messaging Service). Statuses: `queued → sent → delivered | undelivered | failed`. Store `ErrorCode`.
  - Codes to act on: **30003/30005/30006** (unreachable, unknown or landline: mark the number bad and fall back to email), **30007** (carrier filtered: review content), **21610** (opted out).
  - "Delivered" means delivered to the handset only on carriers that return DLRs; treat it as "probably".
- Postmark: Delivery, Bounce (hard → suppress the address), SpamComplaint (→ suppress and alert), Open/Click (off for transactional).
- Show delivery state per message in the reservation timeline, e.g. "✓✓ delivered 7:02pm", so hosts trust the system.

---

## 11. Receiving webhooks through Cloudflare Tunnel

### 11.1 Requirements

1. **A public HTTPS hostname** routed by `cloudflared` to the app, e.g. `hooks.example.com` → `http://localhost:8080`, with ingress rules in `config.yml`. A dedicated hostname makes Access, WAF and rate-limit rules cleaner than path exceptions on the booking hostname.
2. **Cloudflare Access must NOT gate the webhook paths.**
   - If staff pages on `app.example.com` are protected by Access, keep webhooks on a separate hostname with **no** Access application.
   - Or, if on the same hostname, create a **separate Access application for `/webhooks/*` with a Bypass/"Everyone" policy**, ordered above the protected app. Community reports say a bypass can't be an exception inside an existing policy.
   - Twilio, Stripe and Postmark can't complete Access login and will get 302s or 403s.
3. **WAF / bot settings:**
   - **Bot Fight Mode (free plan) cannot be skipped by WAF rules.** It runs outside the Ruleset Engine, and webhook deliveries have been reported blocked by it (e.g. 503s). **Turn it off** for the zone or move to Super Bot Fight Mode (paid), which *can* be skipped.
   - Add a WAF **Skip** custom rule for `http.host eq "hooks.example.com" and starts_with(http.request.uri.path, "/webhooks/")` covering managed rules and rate-limiting challenges.
   - Do **not** enable "Under Attack"/JS challenges on that hostname.
   - Optionally restrict by provider IP ranges. Stripe publishes webhook IPs; Twilio says not to rely on IPs and to validate signatures instead (unverified).
4. **Signature validation in the app (mandatory):**
   - **Twilio:** HMAC-SHA1 over the **exact public URL Twilio called** (scheme + host + path + query) plus sorted POST params, using the Auth Token. Behind the tunnel the app sees `http://localhost:8080/...`, so **rebuild the URL from `X-Forwarded-Proto`/`Host`** (cloudflared passes the original Host; unverified), or simply hard-code the configured public base URL. Use the SDK's `validateRequest` rather than writing your own. Twilio has a support article on "403 errors behind a proxy".
   - **Telnyx:** verify Ed25519 over `timestamp|raw_body` with the account public key. Reject timestamps older than 300 s.
   - **Stripe:** `Stripe-Signature` HMAC-SHA256 over `t.raw_body` with the endpoint secret. Requires the **raw body**, so don't let a JSON middleware re-serialize it.
   - **Postmark:** no HMAC. Use an unguessable path secret plus HTTP Basic auth in the webhook URL (unverified), plus optional IP allowlist.
   - **Square:** HMAC-SHA256 `x-square-hmacsha256-signature` over notification URL + body (unverified; another agent covers Square).
   - Cloudflare doesn't normally modify request bodies, but some configurations (e.g. Rocket Loader, transforms) have been reported to. Keep the webhook hostname free of transform rules.
5. **Handler shape:**
   - Verify the signature, **insert the raw event into `inbound_event`** (unique on provider event or message id → idempotent), and return **200 quickly** (Twilio's timeout is about 15 s; unverified).
   - Process in the worker.
   - For inbound SMS, return empty TwiML (`<Response/>`) and send any reply via the API from the worker, so replies are logged and retried like everything else.
6. **Health:** `GET /health` on the hooks hostname for external monitoring. Run `cloudflared` as a systemd service with two connectors (default HA connections) and keep it updated.

### 11.2 Testing locally

- Run a separate **dev tunnel hostname** (`hooks-dev.example.com`) pointing at a developer machine, or a `cloudflared` quick tunnel (random `trycloudflare.com` URL; unverified current terms).
- Point a **separate Twilio sub-account or number** and Stripe test-mode endpoint at it. Never share production numbers with dev.
- **Twilio test credentials and magic numbers** (e.g. `+15005550006`; unverified current list) simulate sends without delivery. Telnyx has a similar test mode (unverified).
- `stripe listen --forward-to` for Stripe. Use Postmark's "test webhook" button and the `POSTMARK_API_TEST` token, which accepts mail but doesn't deliver (unverified).
- **Signature tests:** capture a real webhook (headers + raw body) in dev and replay it in unit tests. Include a test where the app is behind the proxy, so URL reconstruction is covered.
- Use reserved test data (555-01xx numbers, `@example.com`) as in 07 §5. Add an **allowlist guard** in non-production builds so only staff phone numbers and emails can receive messages.

---

## 12. Monthly cost estimate

**Assumptions:** 3,000 reservations and 2,000 waitlist parties a month. 85% of reservations give a mobile number and get SMS; 90% give an email. 10% of SMS run to 2 segments.

**SMS volume**

| Flow | Outbound SMS | Inbound SMS |
|---|---|---|
| Reservation: confirmation (1), 24 h reminder (1), same-day (0.5), modify/cancel (0.3), misc (0.2) ≈ 3.0 × 2,550 | ≈ 7,650 | Replies "1"/"9" and free text ≈ 0.6 × 2,550 ≈ 1,530 |
| Waitlist: joined (1), table ready (1), you're next (0.4), grace expiry / requote (0.2) ≈ 2.6 × 2,000 | ≈ 5,200 | ≈ 0.7 × 2,000 ≈ 1,400 |
| Payment links, notify-me offers, staff alerts, HELP/STOP | ≈ 400 | ≈ 100 |
| **Total** | **≈ 13,250 messages → ≈ 14,600 segments** | **≈ 3,000** |

**SMS cost**

| Line | Twilio | Telnyx |
|---|---|---|
| Outbound platform fee | 14,600 × $0.0083 = **$121** | 14,600 × $0.004 = **$58** |
| Outbound carrier fees (avg ≈ $0.0042) | **$61** | **$61** |
| Inbound (platform + some carrier) | 3,000 × ($0.0083 + ~$0.001) ≈ **$28** | 3,000 × $0–0.004 ≈ **$0–12** (+ carrier ≈ $3) |
| Failed-message fees (≈ 2%) | ≈ $0.30 | — |
| Number | $1.15 | $1.10 |
| 10DLC campaign (Low-Volume Mixed $1.50 … Standard $10) | $1.50–10 | $1.50–10 |
| **SMS subtotal / month** | **≈ $213–222** | **≈ $125–145** |
| One-time | Brand ≈ $46 + campaign vetting $15 ≈ **$61** | ≈ $4–46 + $15 (pass-through; Telnyx bills 3 months of campaign fee up front) |

**Email:**
- ≈ 2,700 confirmations + 2,700 reminders + 600 modify/cancel + 2,000 feedback + ~500 waitlist/payment/staff ≈ **8,500 a month**.
- **Postmark Basic $15** (10k included) or Pro $16.50.
- SES ≈ $1–2. Resend Pro $20.

**Total ≈ $230 a month (Twilio + Postmark)** or **≈ $140–160 a month (Telnyx + Postmark)**, plus about $60–75 one-time for registration. The earlier "≈ $50" estimate in 04 §6.3 covered waitlist texts only, at pre-2026 carrier fees.

**Cost levers:**
- Merge the same-day reminder into the 24 h reminder for parties under 5.
- Send confirmations by email only when the guest also has email and booked more than 3 days ahead (keep SMS for the reminder).
- Keep all messages to 1 segment.
- Switch to Telnyx.

The biggest lever is fewer messages, not a cheaper provider, because carrier fees are the same everywhere.

---

## 13. Pitfalls

1. **Actions on GET links** get triggered by link previews and email scanners, cancelling reservations nobody cancelled. Use GET to show the page and POST to act (§8.2).
2. **bit.ly or other public shorteners** get messages filtered and campaigns rejected. Use your own domain (§8.1).
3. **Cloudflare Access or Bot Fight Mode on webhook paths** means inbound SMS and Stripe events silently vanish. Use a separate hostname, a bypass, and Bot Fight Mode off (§11).
4. **Signature validation against `http://localhost`** fails every request, so someone disables validation "temporarily". Use the configured public URL (§11.1).
5. **"CANCEL" reply** both opts the guest out at the carrier and signals cancellation intent. Handle both and say so in the reply (§5.2).
6. **Promotional content in transactional texts** turns them into marketing and exposes you to TCPA claims (04 §6.1).
7. **Late messages after an outage** ("Your table is ready" 45 minutes late). Use `expires_at` on every message (§10.1).
8. **Reminders sent for modified or cancelled bookings.** Re-validate at send time and version dedupe keys (§10.1).
9. **Emoji or smart quotes** triple the SMS cost. Normalize to GSM-7 and count segments in the editor (§9.1).
10. **Sending email from the server's own IP** lands in spam or gets rejected (§7.1).
11. **Breaking the restaurant's existing SPF** by adding a second SPF record at the apex. Use a subdomain and a custom Return-Path (§7.2).
12. **Registering a sole-proprietor brand when the business has an EIN** gets the brand rejected or capped. Use a Standard brand (§4.2).
13. **Campaign samples that don't match production**, or no privacy-policy SMS clause, get the campaign rejected and cost 1–2 weeks (§4.3).
14. **Quiet hours ignored for scheduled messages:** a 07:30 reminder or 22:00 feedback text annoys guests and risks state-law issues (§5.5).
15. **Opt-out tracked only at the provider:** if you change provider, you lose the list. Mirror opt-outs in the DB with timestamps (§5.6).
16. **Square Messages assumed to be an API:** it isn't, as far as found. Don't plan around it (§3).
17. **SES sandbox / Resend free-tier 100 a day caps** cause silent failures on a busy Friday. Get production access and a paid tier before launch (§6).
18. **Dev environment texting real guests.** Allowlist recipients in non-production builds (§11.2).
19. **Carrier fee drift:** fees changed in Jan, Apr, May and Oct 2026. Re-check quarterly and alert if the monthly SMS bill grows more than 20%.
20. **Only one number and one provider:** a 10DLC campaign suspension stops all texting. Keep email as the automatic fallback, and consider pre-registering a verified toll-free number as a standby (≈ $2 a month) (inference).

---

## 14. Sources

**SMS pricing and providers**
- Twilio US SMS pricing — https://www.twilio.com/en-us/sms/pricing/us (search extract only; fetch blocked)
- Twilio, T-Mobile carrier fee changes Jan 2026 — https://support.twilio.com/hc/en-us/articles/44609260499995-T-Mobile-Messaging-Carrier-Fee-Changes-January-2026
- Twilio 10DLC fees — https://support.twilio.com/hc/en-us/articles/1260803965530
- Twilio campaign vetting FAQ — https://support.twilio.com/hc/en-us/articles/11587910480155-A2P-10DLC-Campaign-Vetting-FAQ
- Twilio phone numbers — https://twilio.com/en-us/phone-numbers
- DEV/Apidog Twilio 2026 cost breakdown — https://dev.to/apilover/twilio-sms-api-cost-complete-pricing-breakdown-for-2026-2ok5 ; https://apidog.com/blog/twilio-sms-api-cost
- Message Central, Twilio 2026 all-in cost — https://www.messagecentral.com/blog/twilio-sms-pricing-2026-what-a-us-text-really-costs
- Telnyx US messaging pricing — https://telnyx.com/pricing/messaging/us (search extract only)
- Telnyx numbers pricing — https://telnyx.com/pricing/numbers.md
- Telnyx 10DLC fees — https://support.telnyx.com/en/articles/5634625-10dlc-fees-and-charges
- Telnyx vs Twilio pricing — https://telnyx.com/resources/twilio-telnyx-sms-pricing
- Plivo US pricing — https://plivo.com/sms/pricing/us (search extract only)
- Plivo price rise blog — https://apicostcalc.com/blog/plivo-sms-price-hike-closes-twilio-gap.html
- usagepricing Plivo / Bandwidth — https://www.usagepricing.com/blueprint/plivo ; https://www.usagepricing.com/blueprint/bandwidth
- Vonage SMS cost 2026 — https://apidog.com/blog/vonage-sms-api-cost
- Vonage pass-through fees — https://api.support.vonage.com/hc/en-us/articles/5672262029084-SMS-MMS-Pass-through-Fees
- Bandwidth pricing — https://bandwidth.com/pricing
- Bandwidth T-Mobile Jan 2026 change (cancelled) — https://www.bandwidth.com/support/en/articles/13123714-changes-to-t-mobile-rates-on-january-15-2026
- Bandwidth AT&T April 2026 change — https://www.bandwidth.com/support/en/articles/13566708-changes-to-at-t-surcharge-rates-on-april-1-2026
- Courier comparisons — https://www.courier.com/integrations/compare/bandwidth-vs-twilio
- AWS End User Messaging pricing — https://aws.amazon.com/end-user-messaging/pricing
- AWS 10DLC registration — https://docs.aws.amazon.com/sms-voice/latest/userguide/registrations-10dlc.html
- AWS SNS SMS pricing (legacy) — https://aws.amazon.com/sns/sms-pricing/
- AWS 10DLC campaign types blog — https://aws.amazon.com/blogs/messaging-and-targeting/amazon-pinpoint-10dlc-campaign-types-and-quotas-for-sms
- Square Messages — https://squareup.com/us/en/messages ; Capterra listing https://www.capterra.com/p/276671/Square-Messages/

**Registration**
- Telnyx sole proprietor — https://developers.telnyx.com/docs/messaging/10dlc/sole-proprietor/index
- Twilio sole proprietor → standard — https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/transition-sole-proprietor-to-standard-brand
- Telnyx campaign use cases — https://developers.telnyx.com/docs/messaging/10dlc/campaign-use-cases
- Vonage campaign overview / requirements — https://developer.vonage.com/en/messages/10-dlc/campaign-overview ; https://api.support.vonage.com/hc/en-us/articles/12132309081500-10DLC-Campaign-requirements
- Twilio campaign use-case list — https://support.twilio.com/hc/en-us/articles/1260801844470-List-of-campaign-use-case-types-for-A2P-10DLC-registration
- Sakari, selecting use cases — https://support.sakari.io/hc/en-us/articles/31967433559444
- Toll-free BRN requirement (Bandwidth) — https://www.bandwidth.com/support/en/articles/13145815-updated-toll-free-verification-brn-field-requirements-on-february-17-2026
- Telnyx, toll-free mirrors 10DLC — https://support.telnyx.com/en/articles/13765655-compliance-catch-up-why-toll-free-verification-now-mirrors-10dlc
- Twilio toll-free BRN policy — https://support.twilio.com/hc/en-us/articles/38266268244507-Toll-Free-Verification-Policy-for-Collecting-Business-Registration-Number
- Mobile Text Alerts, registration timelines — https://mobile-text-alerts.com/articles/sms-registration-guidelines
- SignalWire toll-free — https://signalwire.com/docs/platform/messaging/toll-free-numbers
- Azure toll-free verification guidelines — https://learn.microsoft.com/en-us/azure/communication-services/concepts/sms/toll-free-verification-guidelines

**Compliance**
- FCC revoke-all delay — https://www.consumerfinancialserviceslawmonitor.com/2026/01/fcc-further-extends-effective-date-for-tcpa-revoke-all-rule/ ; https://www.burr.com/telephone-consumer-protection-act/the-fcc-delays-effective-date-of-tcpa-revoke-all-rule-until-january-31-2027
- FCC Sept 2026 order — https://www.troutman.com/insights/fcc-revises-tcpa-revocation-of-consent-rules-that-were-set-to-go-into-effect-in-january/ ; https://www.manatt.com/insights/newsletters/client-alert/fcc-replaces-revoke-all-rule-and-permits-callers-to-designate-an-exclusive-revocation-method ; https://natlawreview.com/article/fcc-adopts-overhaul-tcpa-consent-revocation-rules-revoke-all-narrowed-exclusive-opt ; https://www.nelsonmullins.com/insights/alerts/fcc-download/all/fcc-adopts-overhaul-of-tcpa-consent-revocation-rules-revoke-all-narrowed-exclusive-opt-out-methods-permitted-and-fraud-alert-exemption-expanded ; https://www.ashurstperkinscoie.com/en/insights/fcc-scales-back-the-tcpa-revoke-all-rule-for-informational-messages/ ; https://www.faegredrinker.com/zh/insights/publications/2026/10/new-fcc-rule-gives-callers-more-control-over-tcpa-opt-outs-if-they-act
- FCC document — https://docs.fcc.gov/public/attachments/DA-26-12A1.pdf
- Mini-TCPA laws — https://www.goodwinlaw.com/en/insights/publications/2023/02/02_28-mini-tcpa-laws-you-should-know ; https://dwt.com/blogs/broadband-advisor/2023/05/telemarketing-tcpa-maryland-florida ; https://www.manatt.com/insights/newsletters/tcpa-connect/state-mini-tcpa-telemarketing-laws-continue-to-p ; https://help.klaviyo.com/hc/en-us/articles/4405332994843-Understanding-Florida-s-Mini-TCPA
- CTIA summaries — https://www.infobip.com/docs/essentials/usa-and-canada-compliance/us-sms-compliance-guide ; https://help.dialpad.com/hc/en-us/articles/54907803504283-SMS-Messaging-Compliance-Principles-Best-Practices ; https://support.app.sinch.com/hc/en-us/articles/11107877419407-SMS-Compliance-Best-Practice-USA ; Twilio guide PDF https://pages.twilio.com/rs/294-TKB-300/images/Guide%20to%20US%20Messaging%20Compliance.pdf
- Twilio opt-out keywords / Advanced Opt-Out — https://support.twilio.com/hc/en-us/articles/223134027-Twilio-Support-for-Opt-out-Keywords-SMS-STOP-Filtering ; https://www.twilio.com/docs/messaging/tutorials/advanced-opt-out ; https://www.twilio.com/en-us/changelog/opt-out-additional-keywords-added-per-fcc-ruling
- Public shorteners — https://support.bitly.com/hc/en-us/articles/20441769384589-Why-can-t-I-use-Bitly-links-in-some-SMS-campaigns ; https://www.twilio.com/docs/api/errors/30963 ; https://www.bandwidth.com/blog/sending-text-messages-with-shortened-urls-might-not-get-deliveredheres-why/

**Email**
- Postmark pricing / tier update — https://postmarkapp.com/pricing ; https://postmarkapp.com/blog/new-we-made-pro-and-platform-tier-features-accessible-to-lower-volume-email-plans
- Resend pricing — https://resend.com/pricing.md ; https://www.activepieces.com/blog/resend-pricing-2026-free-tier-plans-and-limits.md
- Amazon SES pricing and plans — https://aws.amazon.com/ses/pricing/ ; https://aws.amazon.com/about-aws/whats-new/2026/07/amazon-ses-pricing-plans/ ; https://www.usecarly.com/blog/amazon-ses-pricing/
- SendGrid free plan retirement — https://www.twilio.com/en-us/changelog/sendgrid-free-plan ; https://sendgrid.com/pricing/
- Mailgun / Brevo — https://hackceleration.com/labs/free/transactional-email ; https://www.brevo.com/blog/sendgrid-alternatives/
- Bulk sender rules — https://aws.amazon.com/blogs/messaging-and-targeting/an-overview-of-bulk-sender-changes-at-yahoo-gmail/ ; https://easydmarc.com/blog/google-yahoo-microsoft-icloud/ ; https://redsift.com/guides/bulk-email-sender-requirements
- Self-hosting email deliverability — https://dev.to/alanwest/why-your-self-hosted-email-gets-rejected-and-how-to-actually-fix-it-1na ; https://www.spamresource.com/2024/04/gmail-rejection-your-sending-ip-address.html ; https://prospeo.io/s/vps-email-server

**Webhooks / Cloudflare**
- Twilio webhook security — https://www.twilio.com/docs/usage/webhooks/webhooks-security
- Twilio validation behind a proxy — https://support.twilio.com/hc/en-us/articles/50535649249307-Fixing-Twilio-Request-Validation-403-Errors-Behind-a-Proxy ; https://www.twilio.com/en-us/blog/developers/tutorials/building-blocks/handle-ssl-termination-twilio-node-js-helper-library
- Telnyx webhook signatures — https://developers.telnyx.com/docs/development/sdk/node/webhooks ; https://hookdeck.com/webhooks/platforms/guide-to-telnyx-webhooks-features-and-best-practices
- Cloudflare Access bypass for webhooks (community) — https://community.n8n.io/t/subject-telegram-trigger-not-receiving-events-behind-cloudflare-tunnel-access-dashboard-is-working/268801
- Cloudflare Bot Fight Mode — https://developers.cloudflare.com/bots/get-started/bot-fight-mode/ ; https://developers.cloudflare.com/use-cases/application-security/bots/stop-malicious-bots/ ; https://hookdeck.com/docs/guides/how-to-use-hookdeck-with-cloudflare-bot-fight-mode

**Job queues**
- pg-boss — https://github.com/timgit/pg-boss ; comparison https://kvet.github.io/queuert/comparison/pg-boss/
- Postgres queues overview — https://encore.dev/articles/postgres-job-queue-skip-locked ; https://www.pistack.xyz/posts/2026-11-03-postgres-job-queues-graphile-worker-pgmq-river-pgqueuer/ ; https://www.pkgpulse.com/guides/bullmq-vs-bee-queue-vs-pg-boss-job-queues-nodejs-2026

**From memory (unverified for this report):** RFC 5545/5546 .ics details; GSM-7/UCS-2 character-set edge cases; Twilio error code meanings other than 21610 and 30963; Twilio inbound-webhook retry behaviour; Postmark webhook auth method; Resend/Svix, SendGrid ECDSA, Square and Plivo signature schemes; short-code costs; CAN-SPAM transactional exemption; TCPA limitations period; link-preview and scanner prefetch behaviour; `cloudflared` header forwarding; Procrastinate features.
