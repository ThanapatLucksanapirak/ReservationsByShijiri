# 06 — Table holding with Stripe (card guarantees, deposits, no-show fees, prepaid experiences)

> Research only, no code. Scope: one restaurant, its own reservation and waitlist system, with Stripe as the payment processor.
>
> **How this was researched:** `docs.stripe.com` could not be fetched directly from this research environment (the network proxy blocked the host). Every Stripe claim below comes from Stripe documentation pages as surfaced and quoted by web search, and each one cites its Stripe URL. Claims from general knowledge that no source here confirmed are marked **(unverified)**. Check them against the live docs before implementation. Stripe changes pricing and network timing rules often, so re-check fees and auth windows at build time.

---

## 1. Summary and recommendation

**Use a card on file by default, not an authorization hold.** Stripe offers four ways to hold a table. For a restaurant, the robust default is:

| Scenario | Recommended mechanism |
|---|---|
| Standard reservation, any lead time (same day to 60+ days) | **Card guarantee:** save the card with a **SetupIntent** (`usage=off_session`) at booking. Charge a **no-show or late-cancel fee off-session** with a PaymentIntent only if the policy is breached, after staff confirm it. |
| Large party (e.g. 8+), peak nights (NYE, Valentine's, Mother's Day), private or semi-private dining | **Deposit charged at booking** (PaymentIntent, automatic capture, with `setup_future_usage=off_session` so the card is also saved for any further fees). Credit it against the bill at the POS, and refund per policy if the guest cancels in time. |
| Ticketed or fixed-price experience (tasting menu, chef's counter, wine dinner, holiday prix fixe) | **Full prepayment at booking** via Stripe Checkout (`mode=payment`). Non-refundable, but transferable or changeable up to a cutoff. |
| Booking within ~5 days where you really want funds guaranteed | Optional: an **authorization hold** (`capture_method=manual`), captured on a no-show or cancelled when the guest arrives. Generally **not** recommended (see §2). |
| Phone or walk-up bookings | Send the guest a **Stripe-hosted link** (a Checkout Session in setup or payment mode) by SMS or email. **Never** key card numbers into your own system. |
| Waitlist / walk-ins | No card needed. Stripe Terminal is optional (§9). |

**Integration choice:** use **Stripe Checkout** (hosted or embedded) for the MVP. It supports `mode=setup` (card guarantee) and `mode=payment` (deposit or prepay), handles 3DS/SCA and wallets, adds CAPTCHA and card-testing protection, and keeps you in **PCI SAQ A**. Move to the **Payment Element** only if you need a fully custom in-page form. **Payment Links** suit only ad-hoc, one-off event sales with no reservation integration.

**Stripe Connect is not needed.** One restaurant, one merchant of record, one Stripe account (§8).

**Why not authorization holds by default?**
- Online card auths are valid for only about 7 days for customer-initiated transactions. Visa merchant-initiated auths last only 5 days (about 4 days 18 hours in practice). A hold placed at booking cannot cover a reservation 30 days out. [Stripe: place a hold](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method.md), [capture later](https://docs.stripe.com/payments/capture-later)
- **Extended authorizations** (up to 30 days) are mainly for lodging, vehicle rental, cruise and airline categories on Visa, Amex and Discover. Only Mastercard covers all merchant categories. They are offered to **IC+ pricing** users, and blended-pricing users must contact Stripe. A restaurant (MCC 5812) is unlikely to qualify broadly, and Stripe charges an **extra 0.08% per transaction** for categories outside the eligible ones. [Stripe: extended authorization](https://docs.stripe.com/payments/extended-authorization.md), [Terminal extended authorizations](https://docs.stripe.com/terminal/features/extended-authorizations)
- A hold ties up the guest's available credit, or real cash on a debit card. It shows as a pending charge, which causes confusion and support calls.
- If you re-authorize the card a few days before the date, that is an off-session hold. It can fail just as an off-session charge can, so it adds risk without guaranteeing anything.

---

## 2. Options compared

| | (a) Card on file + off-session fee | (b) Auth hold (`capture_method=manual`) | (c) Deposit at booking | (d) Full prepayment |
|---|---|---|---|---|
| Stripe object at booking | SetupIntent → PaymentMethod attached to Customer | PaymentIntent (`requires_capture`) | PaymentIntent (captured), optionally `setup_future_usage` | PaymentIntent / Checkout Session (captured) |
| Money moves at booking? | No (card is validated only) | Funds reserved, not moved | Yes (partial amount) | Yes (full amount) |
| Works for bookings 30+ days out | **Yes** | **No** (7-day CIT, 5-day Visa MIT windows; extended auth unlikely for restaurants) | Yes | Yes |
| Guaranteed collection on a no-show | No. The off-session charge can be declined (insufficient funds, expired or cancelled card, `authentication_required`). | Yes, if captured before `capture_before` | Yes (deposit amount) | Yes |
| Guest friction | Lowest | Medium (pending charge visible) | Medium–high | Highest (but expected for ticketed events) |
| No-show deterrence | Moderate | Strong | Strong | Strongest. Tock reports 0.9% no-shows with prepayment vs 1.7% with deposits (vendor-reported). [Tock](https://exploretock.com/join/resources/eliminate-no-shows-3-tock-tools/) |
| Stripe fees if the guest shows up | None (SetupIntents are not charged, **(unverified)**) | Typically none if cancelled, **(unverified)** | Processing fee on the deposit (and refunds generally do **not** return the fee, **(unverified)**) | Processing fee on the full amount |
| Dispute risk | Highest for the fee charge ("I didn't agree" / "I cancelled") | Lower (CIT, auth evidence) | Lower | Lowest (clear purchase) |
| POS interaction | None unless a fee is charged | Cancel the hold when the guest arrives | Deposit must be **credited** on the POS check | Prepaid amount credited or zeroed on the POS check |
| Best for | Default reservations | Rarely. Same-week high-value bookings if you insist. | Large parties, peak nights, buyouts | Ticketed experiences |

### Integration surfaces: Checkout vs Payment Element vs Payment Links

| | Stripe Checkout (hosted / embedded) | Payment Element (Elements) | Payment Links |
|---|---|---|---|
| Card-on-file without charge | Yes, `mode=setup` (uses SetupIntents under the hood). [Stripe: Checkout save & reuse](https://docs.stripe.com/payments/checkout/save-and-reuse) | Yes, with SetupIntent + `confirmSetup`. [Stripe: save & reuse](https://docs.stripe.com/payments/save-and-reuse.md) | Not designed for this **(unverified)** |
| Deposit / prepay | Yes, `mode=payment` (+ `payment_intent_data.setup_future_usage`) | Yes | Yes (fixed prices), no-code |
| Effort | Lowest | Medium (you build the page and handle `requires_action`) | None (Dashboard only) |
| Custom consent text | `custom_text` / terms-of-service consent; Stripe recommends linking out to terms about saved-payment usage. [Stripe: Checkout save & reuse](https://docs.stripe.com/payments/checkout/save-and-reuse) | You render it yourself next to the Element | Limited |
| PCI | SAQ A | SAQ A (Elements iframes from Stripe's domain). [Stripe PCI guide](https://stripe.com/guides/pci-compliance) | SAQ A |
| Card-testing protection | Built in (rate limits, ML, automatic CAPTCHA) for the latest Checkout / Payment Element. [Stripe: card testing](https://docs.stripe.com/disputes/prevention/card-testing) | Same | Same **(unverified)** |
| Tie to reservation | `client_reference_id` + `metadata`, `expires_at` to release a held slot | Full control | Weak (needs webhook matching) |

**Recommendation:** use Checkout (embedded mode so the guest stays on the restaurant site) for both setup and payment flows.

---

## 3. Recommended flows

All flows assume a server-side reservation record. That record is the source of truth for table inventory. Stripe objects hang off it via IDs.

### Flow A — Standard reservation with card guarantee (default)

```
Guest            Your web app / API                      Stripe
 |  pick slot ─────▶ create Reservation(status=PENDING_CARD,
 |                    slot hold expires in ~10 min)
 |                  find-or-create Customer by email ─────▶ cus_...
 |                  create Checkout Session mode=setup ───▶ cs_... (SetupIntent seti_... inside)
 |                    customer=cus_, client_reference_id=resv_id,
 |                    setup_intent_data.metadata={reservation_id},
 |                    payment_method_types=[card] (+wallets), custom_text = policy + consent,
 |                    expires_at = slot-hold expiry
 |  enter card, tick consent, 3DS if issuer asks ────────▶ SetupIntent succeeded, pm_... attached
 |                  ◀── webhook checkout.session.completed / setup_intent.succeeded
 |                  mark CONFIRMED; store pm_ id, brand, last4, exp, fingerprint,
 |                  consent record (policy version, text hash, timestamp, IP, UA)
 |  ◀── confirmation email/SMS incl. full cancellation policy + self-serve cancel link
 |  ◀── reminders T-48h / T-24h (repeat policy; "cancel free until <time>")
 |
 |  (cancel before cutoff) → status=CANCELLED, no charge; detach PM if guest didn't opt to save
 |
 |  (no-show) host marks NO_SHOW after grace period (e.g. 15 min), with timestamp + staff ID
 |                  next-morning manager review queue (approve / waive)
 |                  create PaymentIntent ─────────────────▶ pi_...
 |                    customer, payment_method=pm_, amount=fee×covers, currency,
 |                    off_session=true, confirm=true,
 |                    Idempotency-Key: "noshow-<reservation_id>",
 |                    description, metadata{reservation_id, policy_version},
 |                    receipt_email, statement_descriptor_suffix (e.g. "NO-SHOW FEE") (unverified)
 |                  ◀── succeeded → email receipt with policy excerpt
 |                  ◀── error card_declined / authentication_required →
 |                       email/SMS the guest an on-session payment link; do NOT retry in a loop;
 |                       optionally flag guest (require deposit next time)
```

Notes:
- Stripe: when a card is saved properly, Stripe marks later off-session payments as **merchant-initiated transactions (MIT)**, so customers don't have to come back online to authenticate. Set `off_session=true` when the customer is not present. [Stripe: saving cards without payment](https://docs.stripe.com/payments/cards/saving-cards-without-payment), [Setup Intents](https://docs.stripe.com/payments/setup-intents)
- Banks can still reject off-session payments and demand authentication. Stripe's guidance is to **build a recovery flow that brings the customer back on-session**. [Setup Intents](https://docs.stripe.com/payments/setup-intents)
- Use `usage=off_session` on the SetupIntent (the default). Cards saved for `on_session` use are more likely to be declined off-session. [Setup Intents](https://docs.stripe.com/payments/setup-intents)
- Tock gives restaurants **7 days after the reservation time** to charge a no-show or late-cancel fee. That is a sensible internal SLA: charge promptly, while the visit is fresh in the guest's memory. [Tock help](https://tock.zendesk.com/hc/en-us/articles/5912341029140)
- Resy charges are a **manual, permissioned action** by staff, not automatic. Copy this: only managers can trigger fee charges. [Resy help](https://helpdesk.resy.com/en_us/how-do-i-charge-a-cancellation-or-no-show-fee-HJQXfP7Lu.md)

### Flow B — Deposit at booking (large parties, peak nights, private dining)

1. Create the reservation as `PENDING_PAYMENT`, holding the slot.
2. Create a Checkout Session with `mode=payment`, line item "Deposit – party of N, <date>", `payment_intent_data.setup_future_usage=off_session` (saves the card for extra fees, e.g. a late-cancel fee larger than the deposit), and `metadata.reservation_id`.
3. On `checkout.session.completed` (with `payment_status=paid`), or on `payment_intent.succeeded`: confirm the reservation and store `pi_` and `ch_`.
4. **Cancel before cutoff:** refund in full or in part with the Refund API (`payment_intent=pi_`, `amount=` for partial) and an idempotency key `refund-<reservation_id>-<n>`.
5. **Cancel after cutoff / no-show:** keep the deposit. If policy allows a higher fee, charge the difference off-session as in Flow A.
6. **Guest dines:** apply the deposit to the bill at the POS (see §3.1).

### Flow C — Prepaid ticketed experience

1. Each experience (date/seating) has fixed inventory. Create a Checkout Session `mode=payment` with quantity = covers. Price is per person, optionally including service charge, tax and add-ons (wine pairing).
2. Set `expires_at` so abandoned sessions release seats. Decrement inventory only on `checkout.session.completed` (or reserve on session creation and release on `checkout.session.expired`).
3. Policy: typically non-refundable but **transferable** (name change) or **reschedulable** until X hours before. This reduces refunds and disputes. Tock: each business sets its own policy for prepaid and deposit bookings, and can block guest cancellation for some offering types. [Tock help](https://exploretock.com/help), [Tock modification policies](https://tock.zendesk.com/hc/en-us/articles/19236875906580-Configuring-Guest-Modification-Policies)
4. At the meal, mark the POS check as prepaid. Charge extras (supplements, additional wine) at the POS normally.

### Flow D — Near-term hold (optional, ≤ ~5 days out)

Use this only if the owner insists on guaranteed funds without a deposit.
1. At booking (customer present, so CIT): PaymentIntent `capture_method=manual`, amount = no-show fee × covers, `setup_future_usage=off_session`.
2. Read `charge.payment_method_details.card.capture_before` (or the Charge `capture_before` field). Stripe recommends relying on this field for the real deadline. [Terminal extended auth](https://docs.stripe.com/terminal/features/extended-authorizations)
3. Guest arrives → **cancel** the PaymentIntent (this releases the hold). No-show → **capture** (partial capture via `amount_to_capture` is allowed, and the remainder is released). [Stripe: place a hold](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method.md)
4. If the reservation date is past `capture_before`, the hold expires (the PaymentIntent goes to `canceled`). Fall back to the off-session charge with the saved card.

### Flow E — Phone / email / host-stand bookings

The host creates the reservation in the admin tool. The system sends the guest an SMS or email with a Checkout link (setup or payment mode). The reservation remains `PENDING_CARD` until it completes, and is auto-released after N hours. This keeps the restaurant out of handling card numbers, and out of MOTO and the heavier PCI scope that comes with it **(unverified)**. It also produces a guest-typed consent record, which is strong dispute evidence.

### 3.1 Applying a deposit or prepayment to the final bill (POS interaction)

Stripe and the POS (Toast, Square, Clover, Lightspeed, etc.) are separate ledgers. Options:

1. **Recommended: custom "Online deposit" tender in the POS.** At close, the server applies a tender of type "Stripe deposit" with the reservation ID or `pi_` reference in the note. The guest pays the balance on the POS. Reconcile daily: sum of "Stripe deposit" tenders vs Stripe deposits for dined reservations. This needs a tender type that does not hit the POS's own processor. Most POSs support custom or "other" tenders **(unverified for each POS)**.
2. **Refund-then-charge:** refund the deposit and charge the full bill on the POS. Simple, but it pays processing fees twice (Stripe generally does not return fees on refunds, **(unverified)**) and confuses guests. Avoid.
3. **Gift-card / house-account credit** in the POS, loaded from the deposit. Workable, but more accounting complexity.
4. **Same processor:** if the POS runs on Stripe Terminal (custom POS), you can link the deposit and the final payment on the same Customer. That is overkill for MVP.

Accounting/tax: treat deposits as a liability (unearned revenue) until the meal or forfeiture. Sales-tax treatment of forfeited deposits and no-show fees varies by state, so ask the restaurant's accountant **(unverified)**. Tips must not be taken out of deposits or no-show fees unless the policy says so.

### 3.2 Refunds and partial captures (quick reference)

- **Uncaptured hold:** cancel the PaymentIntent. Nothing settles, and no refund is needed.
- **Partial capture:** `capture` with `amount_to_capture` less than the authorized amount. The rest is released. [Stripe: place a hold](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method.md)
- **Refunds:** full or partial, multiple partial refunds allowed up to the charge amount. They take several business days to reach the guest **(unverified: typically 5–10 business days)**. Listen for `charge.refunded` / `refund.updated` / `refund.failed`.
- **Goodwill waivers:** Tock explicitly recommends letting staff waive fees case by case. [Tock help](https://tock.zendesk.com/hc/en-us/articles/5912341029140) Build a "waive" action that records the reason.

---

## 4. Consent and policy text requirements

### What Stripe and the card networks require
- **Permission to charge off-session is mandatory.** Stripe: "If you set up a payment method for future off-session payments, you need permission", usually via an agreement or mandate collected up front. Example UI: a "Save my payment method for future use" checkbox. [Setup Intents](https://docs.stripe.com/payments/setup-intents.md)
- Your terms must explicitly cover **charging the customer when they're offline**. [Stripe: saving cards without payment](https://docs.stripe.com/payments/cards/saving-cards-without-payment)
- **You** are responsible for compliance with all applicable laws, regulations and network rules when saving payment details. [Stripe: save card without authentication](https://docs.stripe.com/payments/save-card-without-authentication)
- **EU/UK (SCA/PSD2):** the customer must have an agreement with you **and authenticate the card when it is saved** (or on the first payment). Later off-session MITs are then out of SCA scope, which works similarly to requesting an exemption. SetupIntents handle this. [Stripe SCA payment-flow guide](https://stripe.com/guides/sca-payment-flows), [SCA readiness](https://docs.stripe.com/strong-customer-authentication/payment-intents), [SCA exemptions](https://docs.stripe.com/payments/3d-secure/strong-customer-authentication-exemptions)
- **US:** there is no SCA mandate. 3DS is rarely requested, but foreign (EU/UK) tourists' cards may still trigger 3DS at setup, and Checkout or the Payment Element handles that automatically. Consent and disclosure duties still apply under card network rules (credential-on-file / MIT framework). [Visa stored-credential framework](https://www.commerce.uwo.ca/pdf/stored-credential-transaction-framework-vbs-10-may-17.pdf)
- **Visa "guaranteed reservation" no-show protection** formally applies to lodging and similar categories. Visa's guidance is that properly disclosed cancellation terms protect merchants from no-show disputes. Restaurants are **not** explicitly covered, so restaurant no-show fees rely on clear disclosure plus consent evidence. [Visa guaranteed reservations (2015)](https://usa.visa.com/content/dam/VCOM/download/merchants/Guaranteed%20Reservations%20for%20Merchants%20VBS%2018.AUG.15.pdf) (old document; check current Visa Core Rules).

### Disclosure checklist (show it **before** the card is entered and again in the confirmation)
1. The amount: "$X per person" or a flat amount, and whether tax or gratuity is included.
2. The trigger: no-show, and cancellation less than N hours before the reservation. Define what "late" means (e.g. arrival 15 min after the reservation time = no-show).
3. The cancellation method and deadline in the restaurant's time zone, with a self-serve cancel link.
4. When the charge happens: "within 7 days after your reservation".
5. That the card is stored securely by Stripe, and how to remove it.
6. For deposits and prepayments: whether they are refundable, transferable or reschedulable, and how they apply to the bill.
7. Restaurant legal name, contact details, and how the charge will appear on the statement.

### Example consent text (template, needs legal review)
> **Card guarantee.** We hold your table with a card on file. Nothing is charged today. If you cancel less than **24 hours** before your reservation, or don't arrive within **15 minutes** of your reservation time, you authorize **[Restaurant Legal Name]** to charge the card below **$[25] per guest** (a no-show/late-cancellation fee), within 7 days after the reservation. Cancel for free at any time before **[date, time, TZ]** using the link in your confirmation email or by calling [phone].
> ☐ **I agree to the cancellation policy and authorize [Restaurant] to save my card and charge it as described above.** *(required, not pre-checked)*

Store with each reservation: the **policy version ID**, a hash of the exact text shown, the checkbox timestamp, IP, user agent, and the Stripe SetupIntent or Checkout Session ID.

### Receipts
- Send the booking confirmation (policy included) **and** a separate receipt for any fee charged: amount, reason, reservation date/time, policy excerpt, contact details. Set `receipt_email` for Stripe's receipt, or send your own. Both is fine.
- Use a recognizable statement descriptor (the restaurant name) plus a suffix like "NO-SHOW FEE" or "DEPOSIT" **(unverified: Stripe's current descriptor rules for card PaymentIntents)**. Guests who don't recognize a charge dispute it.

---

## 5. Webhooks and data to store

### Webhook events to handle
| Event | Use |
|---|---|
| `checkout.session.completed` | Primary "booking paid / card saved" signal for Checkout flows; check `payment_status` (`paid` / `no_payment_required` for setup mode) |
| `checkout.session.expired` | Release held slot/seats |
| `setup_intent.succeeded` / `setup_intent.setup_failed` | Card-guarantee confirmation / failure (Elements or Checkout) |
| `payment_intent.succeeded` | Deposit, prepayment or no-show fee collected |
| `payment_intent.payment_failed` | Off-session fee failed (`last_payment_error.code`, e.g. `authentication_required`, `card_declined`) → recovery flow |
| `payment_intent.requires_action` | On-session 3DS needed (mostly client-side; useful for logging) |
| `payment_intent.amount_capturable_updated` | Auth hold placed (Flow D) |
| `payment_intent.canceled` | Hold released or expired |
| `charge.refunded`, `refund.updated` (and `refund.failed`) | Refund lifecycle |
| `charge.dispute.created` | **Alert manager immediately**; auto-assemble an evidence packet |
| `charge.dispute.updated`, `charge.dispute.closed`, `charge.dispute.funds_withdrawn`, `charge.dispute.funds_reinstated` | Dispute lifecycle and ledger |
| `payment_method.detached`, `payment_method.updated` / `payment_method.automatically_updated` | Card removed, or details refreshed by card updater **(unverified event names: check the API reference)** |
| `radar.early_fraud_warning.created` | Consider proactively refunding a fee charge to avoid a dispute **(unverified)** |

Webhook hygiene:
- **Verify signatures** using the **raw request body**. Parsing JSON first is the most common cause of verification failures. [Stripe webhooks](https://docs.stripe.com/webhooks)
- Delivery is **at-least-once**, so duplicates happen. Store processed `event.id`s and make handlers idempotent. Events can arrive **out of order**, so re-fetch the object from the API when state matters. [Stripe: duplicate events](https://docs.stripe.com/webhooks/thin-event-idempotency), [Hookdeck guide](https://hookdeck.com/webhooks/stripe/guide-duplicates-ordering-retries-timeouts)
- Return 2xx fast and process asynchronously. Stripe retries failed deliveries for up to about 3 days in live mode (per third-party guides, **(unverified)**).

### Idempotency keys
- Send an `Idempotency-Key` on **every POST that creates money movement**: no-show charges (`noshow-<reservation_id>`), refunds (`refund-<reservation_id>-<seq>`), captures and cancels.
- Keys can be pruned after about 24 hours **(unverified; per third-party guide)**. Your own DB must therefore also enforce "one fee per reservation", e.g. a unique constraint on (reservation_id, charge_type). [dev.to guide](https://dev.to/nishilbhave/idempotency-key-guide-for-apis-webhooks-and-retries-7b3)

### Data to store (and not store)
**Store:** `cus_…`, `pm_…`, `seti_…`, `pi_…`, `ch_…`, `re_…`, `dp_…`, `cs_…`. Also store card **brand, last4, exp month/year, funding type, country and fingerprint**. These are non-sensitive and returned by Stripe. The fingerprint lets you spot one card used across many accounts, the bot pattern Resy blocks. [Resy on reservation fraud](https://blog.resy.com/resources/restaurant-reservation-fraud/) Also keep the consent record (§4), the policy version, the reservation state history (who marked the no-show, when), and communications logs (emails/SMS sent, delivered, opened, if available).

**Never store:** full card number (PAN), CVC, or magnetic-stripe or chip data. Never send card data to your server or logs.

### PCI scope
- Checkout, Stripe.js/Elements and mobile SDKs collect card data in **iframes served from Stripe's domain**, so the restaurant qualifies for **SAQ A**, the lightest questionnaire. Stripe is a PCI Level 1 Service Provider. [Stripe PCI guide](https://stripe.com/guides/pci-compliance), [PCI FAQ](https://support.stripe.com/questions/pci-compliance-faq), [Integration security guide](https://docs.stripe.com/security/guide)
- You still own your environment: HTTPS everywhere, a CSP that allows Stripe's `script-src` / `frame-src`, and no card data in phone notes or emails. [Integration security guide](https://docs.stripe.com/security/guide)
- Restrict `payment_method_types` for card-guarantee flows to **card (+ Apple Pay/Google Pay/Link)**. BNPL and many local methods can't be reused for off-session no-show fees. Apple Pay and Google Pay can be saved for off-session use through Stripe **(unverified per wallet/region)**.

---

## 6. Disputes (chargebacks)

**Risk profile:** no-show fees are the most disputed charge type in this system. The guest wasn't present, the charge is a surprise, and it is an MIT. Restaurants are not covered by Visa's lodging-style guaranteed-reservation rules (§4). Tock explicitly offers **no chargeback coverage** for disputed hold charges. [Tock help](https://tock.zendesk.com/hc/en-us/articles/5912341029140) Dispute rates are measured on disputes **received**, not lost, so prevention matters more than winning. [Stripe dispute best practices](https://docs.stripe.com/disputes/best-practices)

**Likely reason codes:** "Credit not processed" / "Cancelled services" (guest says they cancelled), "Unrecognized", "Fraudulent" (bot or stolen card), "Product not received". Visa groups **C18 "No Show / CARDeposit cancelled"** under credit-not-processed. [Stripe dispute categories](https://docs.stripe.com/disputes/categories.md)

**Prevention:**
1. Clear policy before card entry, plus an unchecked consent checkbox (§4).
2. Policy repeated in the confirmation and reminders. Reminders with a one-tap cancel/confirm sharply cut no-shows, and with them, fee charges.
3. Easy self-serve cancellation with a timestamped log. Never make cancelling hard.
4. Charge within 7 days, with a clear descriptor and a receipt email at charge time.
5. Manager review before charging, with a waiver for edge cases (late but showed up, weather, illness).
6. Fee amounts modest and tied to actual loss ($15–$50 per person is common; one OpenTable example is $15 per person. [Inquirer](https://www.inquirer.com/food/restaurants/opentable-service-fee-no-show-restaurant-reservation-20260114.html)).
7. If an early fraud warning arrives, or a guest complains credibly, refund instead of fighting. A refund costs less than a $15–$30 dispute plus the lost amount.
8. Bot and card-testing defenses: login or verified phone for booking, rate limits on the booking endpoint, Stripe's built-in CAPTCHA, Radar rules (e.g. limit cards per customer), and blocking reused fingerprints across many accounts. [Stripe: card testing](https://docs.stripe.com/disputes/prevention/card-testing), [Stripe support](https://support.stripe.com/questions/how-do-i-prevent-card-testing-attacks)

**Evidence to keep (auto-generate a packet per reservation):**
- Screenshot or render of the booking page showing the policy and the consent checkbox, with the relevant clause **highlighted**. Don't submit the whole T&Cs. [Stripe dispute best practices](https://docs.stripe.com/disputes/best-practices)
- The consent record (timestamp, IP, UA, policy version, exact text).
- The confirmation and reminder emails/SMS with delivery timestamps, plus proof that no cancellation was received before the cutoff (an audit log).
- The no-show mark (staff, timestamp), and optionally the table log showing the table was held empty or not resold.
- AVS/CVC results and 3DS outcome. Stripe auto-includes AVS/CVC/IP where available, and you should add 3DS. [Stripe dispute best practices](https://docs.stripe.com/disputes/best-practices)
- Map these to Stripe's dispute evidence fields: `cancellation_policy`, `cancellation_policy_disclosure`, `cancellation_rebuttal`, `customer_communication`, `service_date`, `access_activity_log`, `uncategorized_text` / file **(unverified field names; check the Disputes API reference)**.

---

## 7. Fees (US, standard pricing — re-check at build time)

| Item | Amount | Source |
|---|---|---|
| Online domestic cards | **2.9% + 30¢** per successful transaction; no setup or monthly fee | [Stripe pricing](https://stripe.com/pricing) |
| International cards / currency conversion | +1.5% / +1% **(unverified)** | [Stripe pricing](https://stripe.com/pricing) |
| SetupIntent (card saved, no charge) | No processing fee **(unverified)** | |
| Refund | Original processing fee generally not returned **(unverified)** | |
| Dispute received | **$15** | [Stripe pricing](https://stripe.com/pricing) |
| Dispute countered | **$15**, for disputes initiated after **17 June 2025**, returned if you win. A lost, contested dispute therefore costs $30 plus the amount. Smart Disputes waives the counter fee but takes 30% of recovered amounts (third-party summaries). | [Stripe support: June 2025 dispute pricing](https://support.stripe.com/questions/june-2025-pricing-updates-for-disputes), [Chargeback Gurus](https://www.chargebackgurus.com/blog/stripe-dispute-fees) |
| Extended authorization | IC+ pricing users; **+0.08%** per transaction for non-eligible categories | [Stripe extended auth](https://docs.stripe.com/payments/extended-authorization.md) |
| Terminal in-person | About 2.7% + 5¢ **(unverified)**. Readers are hardware purchases; Tap to Pay has a per-auth add-on in some regions. | [Stripe Terminal](https://stripe.com/terminal), [Tap to Pay](https://stripe.com/terminal/tap-to-pay-on-iphone) |
| Radar | Basic fraud screening included on standard pricing; Radar for Fraud Teams costs extra **(unverified)** | |

Worked example: a $25 × 4-guest no-show fee = $100. The Stripe fee is $2.90 + $0.30 = **$3.20**. If disputed and lost after countering, you lose $100 + $30, and the $3.20 is probably not refunded **(unverified)**.

Context: OpenTable has added a 2% service fee on some transactions, including no-show fees and prepaid experiences. [Inquirer](https://www.inquirer.com/food/restaurants/opentable-service-fee-no-show-restaurant-reservation-20260114.html) The direct-Stripe approach avoids that platform fee.

---

## 8. Is Stripe Connect needed? No.

Connect exists for **platforms and marketplaces** that route money to *other* businesses: onboarding connected accounts, splitting payments, paying out third parties. Here the restaurant **is** the merchant of record, owns the Stripe account, and gets paid out directly. A standard Stripe account with Checkout/Elements and webhooks is all that's needed. Connect would only be needed if the owner later turned this into a SaaS product for **other** restaurants, as Resy/OpenTable/Tock do with each venue's account **(unverified for each vendor; Resy pays out to restaurants via Stripe per its help center)**. [Resy help](https://helpdesk.resy.com/en_us/how-do-i-charge-a-cancellation-or-no-show-fee-HJQXfP7Lu.md)

---

## 9. Terminal / Tap to Pay at the host stand

- **Not required** for reservations or waitlist. Diners pay their bill through the existing POS.
- Possible uses:
  - Collect a deposit or card guarantee **in person** for a walk-up booking of a future event. Terminal can **save a card directly** (or after a payment) for later use. [Stripe Terminal: save cards directly](https://docs.stripe.com/terminal/features/saving-cards/save-cards-directly) A Checkout link sent to the guest's phone does the same job with no hardware.
  - Sell event tickets or gift cards at the stand via **Tap to Pay on iPhone/Android** using the Stripe Dashboard app, with no reader. [Stripe Tap to Pay](https://stripe.com/terminal/tap-to-pay-on-iphone), [Dashboard Tap to Pay](https://stripe.com/docs/no-code/tap-to-pay)
  - Terminal in-person auths have a shorter default validity (about 2 days), with extended auths for eligible categories. [Stripe Terminal extended auth](https://docs.stripe.com/terminal/features/extended-authorizations)
- Recommendation: skip Terminal for MVP. Revisit only if the restaurant replaces its POS with a Stripe-based one.

---

## 10. Local development and testing

- **Test mode** keys (`sk_test_…`, `pk_test_…`) behave like live mode with no real money. Keep a separate webhook endpoint and secret per mode.
- **Stripe CLI:** `stripe listen --forward-to localhost:<port>/webhooks/stripe` forwards events and prints a webhook signing secret that stays the same across restarts. `--load-from-webhooks-api` reuses the event list from a registered endpoint. `stripe trigger <event>` fires sample events (e.g. `payment_intent.succeeded`, `charge.dispute.created`). [Stripe CLI listen](https://docs.stripe.com/cli/listen), [Use the CLI](https://docs.stripe.com/stripe-cli/use-cli)
- **Test cards** ([Stripe testing](https://docs.stripe.com/testing)). The numbers are well known but **(unverified here)**, so confirm on the testing page:
  - `4242 4242 4242 4242`: succeeds, no auth.
  - `4000 0025 0000 3155`: requires 3DS on setup, after which off-session charges succeed. Tests the happy SCA path.
  - `4000 0027 6000 3184`: always requires authentication, so off-session charges fail with `authentication_required`. Tests the recovery flow.
  - `4000 0000 0000 0341`: attaches to a Customer, but charges fail. Tests a declined no-show fee.
  - `4000 0000 0000 9995`: insufficient funds.
  - `4000 0000 0000 0259`: creates a dispute (fraudulent). Tests dispute webhooks and the evidence packet.
- Test the **hold expiry** path by reading `capture_before` and simulating with time-travel or a cancel. Test clocks apply to Billing, not PaymentIntents **(unverified)**.
- Test scenarios to automate: book → cancel in window (no charge); book → no-show → fee succeeds; no-show → `authentication_required` → guest pays via link; deposit → partial refund; prepaid → transfer; duplicate webhook delivery; double-click "charge no-show" (idempotency); slot-hold expiry during Checkout.

---

## 11. How OpenTable, Resy and Tock do it (reference)

- **Resy:** credit card holds on file for no-shows and late cancellations. Staff **manually** charge from an "Xcl/No Show" list, and only users with a specific permission can. Payouts go to the restaurant through **Stripe**. Resy blocks one card from being loaded onto multiple accounts to fight resale bots, and some restaurants add a per-guest booking fee, e.g. $2.50, as a bot deterrent. [Resy help](https://helpdesk.resy.com/en_us/how-do-i-charge-a-cancellation-or-no-show-fee-HJQXfP7Lu.md), [Resy on fraud](https://blog.resy.com/resources/restaurant-reservation-fraud/), [Star Tribune](https://www.startribune.com/reservation-fees-restaurant-cancellation-fee-no-show-tock-open-table/601220037)
- **OpenTable:** credit card holds and deposits configurable per restaurant (e.g. a $15 per person no-show fee). It is adding a **2% service fee** on some transactions, including no-show fees and prepaid experiences, which restaurants may absorb or pass on. [Inquirer](https://www.inquirer.com/food/restaurants/opentable-service-fee-no-show-restaurant-reservation-20260114.html)
- **Tock:** built around **prepaid** (ticketed) and **deposit** reservations, plus free reservations. Each business sets its own cancellation policies, with optional no-guest-cancel offerings. Staff charge late-cancel or no-show fees from the dashboard **within 7 days** of the reservation, can refund from the dashboard, and are encouraged to waive case by case. There is no chargeback coverage for hold charges. Vendor-reported no-show rates: 0.9% with prepayment vs 1.7% with deposits. [Tock help center](https://exploretock.com/help), [Tock FAQ](https://tock.zendesk.com/hc/en-us/articles/5912341029140), [Tock: eliminate no-shows](https://exploretock.com/join/resources/eliminate-no-shows-3-tock-tools/)
- **Toast Tables** (for comparison) supports deposits, prepayments, add-ons and cancellation fees natively on the POS. [Toast support](https://support.toasttab.com/en/article/Get-Started-Toast-Tables-Deposits)
- Industry context: typical no-show rates are 5–10% of books per night, with reports of spikes to about 25%. [CBS News](https://www.cbsnews.com/news/restaurant-reservation-fee-cancellation)

**Takeaway:** all three use card-on-file plus a manual, permissioned fee charge as the baseline, and deposits or prepayment for high-demand inventory. None relies on long auth holds.

---

## 12. Pitfalls and gotchas

1. **Assuming an auth hold lasts until the reservation.** It doesn't: about 7 days for CIT, 5 days for Visa MIT, and extended auth is unlikely for restaurants. Use `capture_before`, never a hard-coded number.
2. **Charging off-session without `off_session=true`**, or with a card saved as `usage=on_session`. This leads to more declines and mis-flagged transactions.
3. **No recovery path for `authentication_required` / declines.** Build the "pay via link" email, and don't retry in loops (that also looks like card testing to issuers).
4. **Treating the card guarantee as guaranteed money.** Cards expire, get cancelled, or lack funds. Bots use junk cards. Use deposits for high-value nights.
5. **Pre-checked or buried consent.** Consent must be explicit and versioned, and the policy repeated in confirmations.
6. **Auto-charging no-shows from the host stand with no review.** Mis-clicks, or guests who arrived late or were seated under another name, become disputes. Use a manager review queue.
7. **Duplicate charges** from double-clicks, retries or duplicate webhooks. Use idempotency keys **and** a DB unique constraint.
8. **Not verifying webhook signatures**, or parsing the body before verification.
9. **Relying only on client-side redirects** to confirm bookings. Confirm from webhooks; redirects can be lost.
10. **Slot inventory races:** hold the slot during Checkout with an expiry, and release on `checkout.session.expired`.
11. **Allowing non-reusable payment methods** (BNPL, some wallets or local methods) in card-guarantee flows.
12. **Taking cards over the phone into notes or email.** That breaks PCI SAQ A. Send a link instead.
13. **Deposit not applied on the POS**, so the guest is double-charged. Train staff, use a dedicated tender, reconcile daily.
14. **Refund-then-recharge** to settle deposits, which pays fees twice.
15. **Unrecognizable statement descriptor**, which leads to "unrecognized" disputes.
16. **Time zones:** compute cancellation cutoffs in the restaurant's local time zone, and show the time zone in all messages.
17. **Party-size changes:** recompute the fee or deposit when the party size changes, and get fresh consent if the amount increases.
18. **Mixing test and live** keys or webhook secrets. Keep separate configs and endpoints.
19. **Card-testing attacks** via the "save card" endpoint. Use CAPTCHA, rate limits and login or phone verification. Stripe notes attackers target save-card and payment endpoints. [Stripe: card testing](https://docs.stripe.com/disputes/prevention/card-testing)
20. **Fee charges long after the date.** Charge within about 7 days (Tock's window), because late charges are more likely to be disputed.
21. **Storing PANs, CVCs or full card objects in logs.** Store only IDs and the safe display fields.
22. **Local-law variance:** some jurisdictions regulate cancellation fees, surcharges or "junk fees". Get legal review of policy wording **(unverified; jurisdiction-specific)**.

---

## 13. Sources

Stripe (primary; accessed via search, direct fetch was blocked):
- Place a hold on a payment method: https://docs.stripe.com/payments/place-a-hold-on-a-payment-method.md
- Capture later: https://docs.stripe.com/payments/capture-later
- Extended authorization (online): https://docs.stripe.com/payments/extended-authorization.md
- Terminal extended authorizations: https://docs.stripe.com/terminal/features/extended-authorizations
- Support: holding authorizations longer than 7 days: https://support.stripe.com/questions/does-stripe-support-holding-an-authorization-for-more-than-7-days-before-capture
- Setup Intents API: https://docs.stripe.com/payments/setup-intents.md
- Save and reuse payment methods: https://docs.stripe.com/payments/save-and-reuse.md
- Set up future card payments: https://docs.stripe.com/payments/save-and-reuse-cards-only
- Save a payment method without a payment: https://docs.stripe.com/payments/cards/saving-cards-without-payment
- Save a card without bank authentication: https://docs.stripe.com/payments/save-card-without-authentication
- Checkout save and reuse: https://docs.stripe.com/payments/checkout/save-and-reuse
- Checkout save during payment: https://docs.stripe.com/payments/checkout/save-during-payment.md
- SCA payment flows guide: https://stripe.com/guides/sca-payment-flows
- SCA readiness (Payment Intents): https://docs.stripe.com/strong-customer-authentication/payment-intents
- SCA exemptions: https://docs.stripe.com/payments/3d-secure/strong-customer-authentication-exemptions
- Dispute evidence best practices: https://docs.stripe.com/disputes/best-practices
- Dispute reason code categories: https://docs.stripe.com/disputes/categories.md
- Card testing protection: https://docs.stripe.com/disputes/prevention/card-testing
- Support: preventing card testing: https://support.stripe.com/questions/how-do-i-prevent-card-testing-attacks
- June 2025 dispute pricing update: https://support.stripe.com/questions/june-2025-pricing-updates-for-disputes
- Pricing: https://stripe.com/pricing
- PCI compliance guide: https://stripe.com/guides/pci-compliance
- PCI compliance FAQ: https://support.stripe.com/questions/pci-compliance-faq
- Integration security guide: https://docs.stripe.com/security/guide
- Webhooks: https://docs.stripe.com/webhooks
- Duplicate events / idempotency: https://docs.stripe.com/webhooks/thin-event-idempotency
- Handling payment events: https://docs.stripe.com/payments/handling-payment-events
- Stripe CLI listen: https://docs.stripe.com/cli/listen
- Use the Stripe CLI: https://docs.stripe.com/stripe-cli/use-cli
- Testing: https://docs.stripe.com/testing
- Terminal: https://stripe.com/terminal
- Tap to Pay on iPhone: https://stripe.com/terminal/tap-to-pay-on-iphone
- Tap to Pay in the Dashboard app: https://stripe.com/docs/no-code/tap-to-pay
- Terminal: save cards directly: https://docs.stripe.com/terminal/features/saving-cards/save-cards-directly

Card networks:
- Visa guaranteed reservations (2015): https://usa.visa.com/content/dam/VCOM/download/merchants/Guaranteed%20Reservations%20for%20Merchants%20VBS%2018.AUG.15.pdf
- Visa stored credential framework: https://www.commerce.uwo.ca/pdf/stored-credential-transaction-framework-vbs-10-may-17.pdf

Reservation platforms and industry:
- Resy: charging cancellation/no-show fees: https://helpdesk.resy.com/en_us/how-do-i-charge-a-cancellation-or-no-show-fee-HJQXfP7Lu.md
- Resy: reservation fraud: https://blog.resy.com/resources/restaurant-reservation-fraud/
- Tock help center: https://exploretock.com/help
- Tock FAQ (fees within 7 days, no chargeback coverage): https://tock.zendesk.com/hc/en-us/articles/5912341029140
- Tock modification policies: https://tock.zendesk.com/hc/en-us/articles/19236875906580-Configuring-Guest-Modification-Policies
- Tock: eliminate no-shows: https://exploretock.com/join/resources/eliminate-no-shows-3-tock-tools/
- Toast Tables deposits: https://support.toasttab.com/en/article/Get-Started-Toast-Tables-Deposits
- Inquirer: OpenTable service fee: https://www.inquirer.com/food/restaurants/opentable-service-fee-no-show-restaurant-reservation-20260114.html
- Star Tribune: reservation fees: https://www.startribune.com/reservation-fees-restaurant-cancellation-fee-no-show-tock-open-table/601220037
- CBS News: reservation cancellation fees: https://www.cbsnews.com/news/restaurant-reservation-fee-cancellation

Third-party (secondary):
- Chargeback Gurus: Stripe dispute fees: https://www.chargebackgurus.com/blog/stripe-dispute-fees
- Hookdeck: Stripe webhooks duplicates/ordering/retries: https://hookdeck.com/webhooks/stripe/guide-duplicates-ordering-retries-timeouts
- Idempotency key guide: https://dev.to/nishilbhave/idempotency-key-guide-for-apis-webhooks-and-retries-7b3
