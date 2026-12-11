# 09 — Square integration (POS status, guest spend, table holding, deposits, webhooks)

> Research only, no code. Scope: one restaurant running its own reservation and waitlist system on an on-premises **Debian server**, reached by the public through **Cloudflare Tunnel**. The restaurant uses **Square** as its POS and wants deep integration. Read this with [02 — OpenTable restaurant side](02-opentable-restaurant-side.md) (POS-driven table status, spend in profiles) and [06 — Stripe table holding](06-stripe-table-holding.md).
>
> **How this was researched (December 2026):**
> - `developer.squareup.com` **could not be fetched directly**, because this research environment's network proxy blocked the host. To read the pages in full, that host has to be allowed in the session's network settings.
> - **API shapes** (field names, descriptions, limits) were read from the Square API schema through the Square MCP tools `get_service_info` and `get_type_info` only. No seller data was read and no API request was made. These descriptions are quoted from Square's own reference text. They are cited below as "Square API reference (schema)" plus the reference URL.
> - **Behaviour, policy, fees and limits** come from web-search summaries of Square docs, Square help-center pages and Square developer-forum threads, each cited by URL. Forum answers are often from Square staff or Square's AI assistant, and they sometimes contradict each other. Where that matters, it says so.
> - Anything from memory or inference, not a source, is marked **(unverified)**.

---

## 1. Summary and recommendation

**The main constraint:** Square's **public** APIs do not expose the restaurant floor plan, tables, seats, coursing, "check dropped" or "table cleared". The OpenTable, Resy and SevenRooms **"Seated Status"** integrations (a bill is auto-created when the host seats a party, coursing and paid status flow back, deposits are auto-applied to the bill) run on **partner-only plumbing that is not in the public API**. Square staff have said on the forum that "there's no public API for tables or checks" and that they know of no partner API for it ([forum: partner support for unpaid dine-in orders and open checks](https://developer.squareup.com/forums/t/square-for-restaurants-partner-support-for-unpaid-dine-in-orders-and-open-checks/28608), [forum: floor/section/tables info](https://developer.squareup.com/forums/t/inquiry-regarding-adding-unpaid-order-to-table-getting-floor-section-tables-information/21815), [Square help: seating status](https://squareup.com/help/us/en/article/7920-seating-status-with-square-for-restaurants-and-reservation-integrations)).

**What is realistic:**

| Goal | Realistic with public APIs? |
|---|---|
| Auto-mark a Visit **paid** and record **spend** | **Yes**, through `payment.updated` / `order.updated` webhooks plus `RetrieveOrder`, *provided we can match the Square order to our Visit* (by customer, a ticket-name convention, or host one-tap linking). |
| Auto-mark **seated**, **courses**, **check dropped**, **cleared** from the POS | **No.** Seated comes from our own host app. Coursing and check-dropped are not available. "Cleared" is a host tap in our app, or inferred as *paid + N minutes*. |
| Read open (unpaid) tickets live | **Partially / uncertain.** A developer reported in October 2026 that `SearchOrders` (state `OPEN`) returns Register open tickets with `ticket_name` for a migrated seller. Older staff answers say open tickets are not returned. Treat it as a bonus, not a dependency. |
| Push an open check with a table name **into** the POS ("T12 – Smith") | **No (alpha only).** API-created unpaid orders do not appear on the POS, KDS or printers until they are paid ([forum](https://developer.squareup.com/forums/t/unpaid-dine-in-qr-orders-not-showing-on-square-restaurant-pos/27148), [alpha thread](https://developer.squareup.com/forums/t/joining-the-open-orders-alpha-unpaid-api-orders-as-open-tickets-on-square-register/28086)). |
| Guest spend history and two-way guest sync | **Yes**: Customers API, Customer Custom Attributes, Customer Groups, Orders by `customer_id`. |
| Card guarantee, no-show fee, deposits, refunds, SCA | **Yes**: Web Payments SDK + Cards API + Payments API + Refunds API. |
| Apply an online deposit to the final bill | **No auto-apply** (that is partner-only). Best workaround: **issue the deposit as a Square digital gift card** that the server redeems as a native tender, or record it with an "Other" tender. |

**Recommendation in one paragraph:**
- **Use Square, not Stripe, as the payment processor for table holding.** That gives one ledger, deposits and no-show fees in Square reporting, the same Square Customer for spend and payments, Square gift cards as a clean way to apply deposits, and no dispute fee.
- Build the booking card form with the **Square Web Payments SDK** (card fields in Square-hosted iframes). Save cards with the **Cards API** (card on file). Charge no-show fees **off-session** with `CreatePayment(source_id=card_id, customer_id)`.
- Use **personal access token or OAuth** credentials stored on the Debian box (OAuth code flow is preferred for least privilege; see §7).
- Receive **webhooks** through the tunnel with HMAC verification against the **exact registered URL**, and back them up with a **reconciliation poller**.
- Accept that table status beyond "paid" is **host-driven in our app**.
- Keep Stripe ([06](06-stripe-table-holding.md)) as the fallback only if the restaurant later leaves Square, or Square's card-on-file consent or UX tooling proves inadequate.

---

## 2. Which Square product the restaurant likely uses

- **Square for Restaurants** (Restaurants POS app, on Square Register, Terminal, Handheld or iPad) is Square's full-service product: floor plans, open checks, coursing, seat numbers and KDS.
  - Tiers are Free, Plus and Premium. Plus adds course management, advanced reporting and more. Premium adds automatic service charges by party size ([Square UK pricing](https://squareup.com/gb/en/point-of-sale/restaurants/pricing), [NerdWallet review](https://www.nerdwallet.com/business/software/reviews/square-for-restaurants)).
  - US prices conflict between sources. NerdWallet gives $0 / $49 / $149 per month. Confirm in the Dashboard.
  - The reservation-partner Seated Status integrations **require Square for Restaurants Plus** ([Square help 7920](https://squareup.com/help/us/en/article/7920-seating-status-with-square-for-restaurants-and-reservation-integrations)).
- **Square Point of Sale** (the general app, with "full service" or "quick service" modes) also exists. It uses "open tickets" with a ticket name instead of a floor plan **(unverified detail)**.
- There is a newer **"new order and pay" / new Square for Restaurants POS**. Partner deposit features are "only available on the new Square for Restaurants POS" ([Square help 8270, SevenRooms](https://squareup.com/help/ca/en/article/8270-sevenrooms-and-square-for-restaurants), [OpenTable help 7878](https://squareup.com/help/us/en/article/7878-opentable-and-square-for-restaurants)). The forum hints that open-ticket visibility in the Orders API depends on the seller having been **migrated** to the new orders platform ([forum: open tickets via Orders API](https://developer.squareup.com/forums/t/open-tickets-via-the-orders-api/21163)).
- **Square has no native reservation book or waitlist.** Square promotes partners: OpenTable (an expanded "preferred partnership" announced 18 Aug 2026), Resy, SevenRooms and Waitly ([Square press: OpenTable](https://squareup.com/gb/en/press/opentable), [App Marketplace: OpenTable](https://squareup.com/us/en/app-marketplace/app/opentable), [Waitly](https://squareup.com/us/en/app-marketplace/app/waitly)).
- **Square Appointments / Bookings API is not appropriate for tables** (see §3.1).

**Action before build:** ask the restaurant which app it uses (Restaurants POS vs Square POS full-service mode), which plan, whether it is on the "new" Restaurants POS, how staff name tickets and tables, and whether they attach customers or phone numbers to checks (e.g. for loyalty).

---

## 3. API capability map

| Need | Square API | Possible? | Notes |
|---|---|---|---|
| Location ID, timezone, business hours | Locations API | Yes | Read once and cache. Use the location timezone for "service day" boundaries. |
| Detect check opened at table | Orders `SearchOrders` (state `OPEN`) / `order.created` | **Uncertain** | Possible only if the seller's open tickets are exposed (migrated seller). No table field. `ticket_name` is "a short-term identifier … such as a customer first name, table number, or auto-generated order number" (schema). |
| Courses fired | none | **No** | No coursing data in the public Order object. Line items have no fire or course status. KDS completion is not reliably reflected ([forum](https://developer.squareup.com/forums/t/square-kds-completion-not-reflected-in-orders-api-for-in-store-orders/28173)). |
| Check dropped (bill printed) | none | **No** | There is no printer or receipt event ([forum](https://developer.squareup.com/forums/t/square-for-restaurants-partner-support-for-unpaid-dine-in-orders-and-open-checks/28608)). |
| Check paid | Payments `payment.created/updated`, Orders `order.updated` → `state=COMPLETED`, `closed_at` | **Yes** | Main automatic signal. Matching it to a Visit is our job. |
| Table cleared | none | **No** | Host action in our app, or a heuristic (paid + configurable minutes). |
| Table / floor plan / seats | none | **No** | "Table Name isn't currently available with Square APIs" ([forum 2748](https://developer.squareup.com/forums/t/table-name-number-on-order/2748)). |
| Push open check with name into POS | Orders `CreateOrder` (state OPEN) | **No (alpha)** | Unpaid API orders stay hidden from the POS until paid. |
| Update a POS-created check | Orders `UpdateOrder` | **No** | "Orders not created through the API do not include a version number and therefore cannot be updated" (schema, `Order.version`). |
| Spend per visit | Orders `RetrieveOrder` / `BatchRetrieveOrders` | Yes | `total_money`, `total_tip_money`, `total_tax_money`, `total_discount_money`, `net_amounts`, line items, `tenders[]`. |
| Spend history per guest | Orders `SearchOrders` with `customer_filter` | Yes | Max 10 customer IDs per query. Works only for orders that carry `customer_id`. |
| Guest match / create | Customers `SearchCustomers` (`phone_number`/`email_address` exact or fuzzy), `CreateCustomer` | Yes | Phone exact match needs E.164. Search is eventually consistent (normally < 30 s). |
| Our own fields on the Square profile | Customer Custom Attributes API | Yes | e.g. `reservations_guest_id`, `visit_count`, `no_show_count`. Visibility can be hidden, read-only or read-write. |
| Tags / audiences | Customer Groups (read/write), Customer Segments (read) | Yes | e.g. group "Reservation guests", "VIP". |
| Marketing consent | `Customer.preferences.email_unsubscribed` | **Read only** | No SMS-consent field in the API ([forum](https://developer.squareup.com/forums/t/how-to-check-and-manage-text-message-marketing-subscriptions-via-api/24065)). Keep consent in our own DB. |
| Save card for no-show guarantee | Web Payments SDK + Cards API `CreateCard` | Yes | Card must belong to a `customer_id`. SCA through `verifyBuyer` / tokenize verification. |
| Charge no-show fee later | Payments `CreatePayment(source_id=ccof id, customer_id)` | Yes | Card-on-file rate 3.5% + 15¢ (US). |
| Deposit at booking | Web Payments SDK + `CreatePayment` (optionally with an `order_id`) | Yes | Online rate. |
| Authorization hold | `CreatePayment(autocomplete=false)` | Yes, short | Card-not-present default and maximum window is about **7 days** (`delay_duration` P7D), then auto-`CANCEL` by default. |
| Refund | Refunds API | Yes | Processing fees are not returned on refunds (US, since 2023). |
| Deposit applied to bill | Gift Cards API (deposit as gift card), or "Other" tender | **Workaround** | Partner auto-apply is not public. See §6. |
| Disputes | Disputes API | Yes | Read disputes, upload evidence **(unverified detail)**. Square charges no extra dispute fee in the US. |
| Loyalty points for guests | Loyalty API | Yes | One program per seller, managed in the Dashboard. |
| Sell experiences / gift cards | Gift Cards + Gift Card Activities + Orders/Checkout | Yes | Digital GAN starts `778332`. Delivery is ours when the card is created through the API. |
| Table reservations in Square | Bookings API (Appointments) | **Not appropriate** | See §3.1. |
| Staff names / servers | Team API | Yes | Map `team_member_id` on payments and orders to server names (server-level turn stats). |
| Labor / shifts | Labor API | Yes | For v2 staffing vs covers analytics. |
| Menu (pre-order, experiences) | Catalog API | Yes | v2. |
| Analytics | Reporting API (beta, 2026-04-21) | Beta | Cube-based sales and customer metrics ([changelog 2026-04-21](https://developer.squareup.com/docs/changelog/connect-logs/2026-04-21)). |
| Missed-webhook catch-up | Events API (`SearchEvents`), SearchOrders/ListPayments by `updated_at` | Yes | The Events service exists in the API (schema). Its retention window is **(unverified)**. |
| Send SMS/email to guests | none | **No** | "The Customers API cannot be used to send email or text messages" ([customer webhooks doc](https://developer.squareup.com/docs/customers-api/use-the-api/customer-webhooks)). We send our own. |

Sources for the schema rows: Square API reference (schema), [Order object](https://developer.squareup.com/reference/square/objects/Order), [Search Orders](https://developer.squareup.com/docs/orders-api/manage-orders/search-orders), [CreatePayment](https://developer.squareup.com/reference/square/payments-api/create-payment), [Cards API](https://developer.squareup.com/docs/cards-api/manage-cards), [SearchCustomers](https://developer.squareup.com/docs/customers-api/use-the-api/search-customers).

### 3.1 Bookings API (Square Appointments): why not for tables

- It models **appointments**: one `team_member_id` plus one bookable **service variation** with a duration. `CreateBooking` requires `location_id`, `start_at`, `team_member_id`, `service_variation_id` and `service_variation_version`. Seller-level writes require an **Appointments Plus or Premium** subscription (schema description of `Bookings.create`).
- Restaurant seating needs table combinations, party-size ranges, pacing (covers per 15 minutes), turn times by party size, shift-based inventory and a waitlist. Faking tables as "services named by party size", or tables as "team members", gives none of that. Square's AI forum assistant suggested this hack ([forum: restaurant table booking](https://developer.squareup.com/forums/t/restaurant-table-booking/24767)), but it is unofficial and would also clutter the restaurant's Appointments calendar.
- Square for Restaurants does not use Appointments bookings for floor management.
- **Verdict: do not use.** Our system is the reservation source of truth. Square is the payments, spend and customer layer.

---

## 4. POS table and check status

### 4.1 What the Order object gives us (schema)

| Field | Use for us |
|---|---|
| `id`, `location_id`, `created_at`, `updated_at`, `closed_at`, `state` (`OPEN`, `COMPLETED`, `CANCELED`, `DRAFT`) | `created_at` ≈ check opened (if visible). `closed_at` with `COMPLETED` = paid or closed. |
| `ticket_name` | "A short-term identifier for the order (such as a customer first name, table number, or auto-generated order number that resets daily)." **Best hook for a table or guest naming convention.** Whether Restaurants POS fills it with the table name is **(unverified)**. A forum post says table names were once in `note` and later removed ([forum 2748](https://developer.squareup.com/forums/t/table-name-number-on-order/2748)). |
| `source.name` | Origin app name. Can be used to filter POS orders from online orders. |
| `customer_id` | Set when staff attach a customer, or through card on file. Square warns that omitting it "might result in the creation of new instant profiles". |
| `fulfillments[]` | Pickup, shipment or delivery for online orders. Dine-in POS orders may carry none, or an `IN_STORE`-type fulfillment **(unverified)**. Do not rely on fulfillments for table status. |
| `line_items[]`, `total_money`, `total_tip_money`, `total_tax_money`, `total_discount_money`, `total_service_charge_money`, `net_amounts`, `tenders[]`, `refunds[]`, `returns[]` | Spend, tip, items for the guest profile, and tender types (e.g. our gift-card deposit tender). |
| `metadata` | Only for **API-created** orders. App-private, up to 10 keys, values up to 255 characters, **no PII**. We can store `reservation_id` on deposit orders we create. |
| `version` | Absent on POS-created orders, so **we cannot update POS checks**. |

`SearchOrders` filters (schema): `state_filter`, `date_time_filter` (`created_at`/`updated_at`/`closed_at`, and the sort field must match), `fulfillment_filter`, `source_filter`, `customer_filter` (up to 10 IDs). Up to 10 location IDs. Pages of up to 1000 orders. "Orders include all sales, returns, and exchanges regardless of how or when they entered the Square ecosystem (such as Point of Sale…)". **Offline orders may arrive up to 72 h late, with the original `created_at`** (schema description).

### 4.2 Webhook visibility

- `order.created` / `order.updated` fire for POS, Online, Orders API, Order Manager and Dashboard orders, according to a forum reply. The official reference describes `order.updated` in terms of UpdateOrder, Order Manager and Dashboard ([order.updated](https://developer.squareup.com/reference/square/orders-api/webhooks/order.updated), [forum: orders webhooks](https://developer.squareup.com/forums/t/square-orders-webhooks/26803)).
- One developer saw `order.created` **only for Square Online orders, not "For Here" POS orders** ([forum 11681](https://developer.squareup.com/forums/t/subscribed-to-order-created-event-but-notifications-are-only-for-square-online-orders-not-including-the-forhere-orders/11681)).
- Order webhook payloads carry only IDs, version and state. **Always call `RetrieveOrder`.**
- **`payment.created` / `payment.updated` are the dependable signal.** Every card or cash payment at the POS creates a Payment linked to an `order_id` **(unverified for cash/other tenders, but expected)**. `payment.updated` fires on completion ([Payments webhooks](https://developer.squareup.com/docs/payments-api/webhooks)).

### 4.3 Visit status: what we can automate

| Our Visit status | Source | Automatic? |
|---|---|---|
| Booked / confirmed / arrived / **seated** | Our host app | Native to us |
| Appetizer / entrée / dessert (coursing) | none | **No**. Optional manual taps, or skip. |
| Check opened | `SearchOrders OPEN` / `order.created`, only if open tickets are exposed | **Opportunistic**. Detect at runtime; if it works, show "check open" on the floor map. |
| Check dropped | none | **No** |
| **Paid** | `payment.updated` (COMPLETED) and/or order `COMPLETED` | **Yes, if matched** |
| **Cleared / table free** | Host tap ("bus" button), or auto at *paid + X min* (configurable, e.g. 8 min) with an undo option | Semi-auto |

**Matching a Square order or payment to a seated Visit** (in priority order):
1. `order.customer_id` / `payment.customer_id` equals the Guest's `square_customer_id`. This happens when staff attach the guest, when the card on file is used, or when a deposit gift card is redeemed (the gift card links back to our deposit order).
2. **Ticket naming convention.** Staff name the check with our table label (e.g. `T12`, or `T12 Smith`). Our app shows the exact string on the seat card ("Name the check: T12 Smith"). We parse `ticket_name` (and `note`, if used) and match against currently seated Visits at that table.
3. **Gift-card deposit tender.** If the bill was partly paid with the reservation's deposit gift card (§6), the `tenders[]` and gift card activity link the order to the reservation exactly.
4. **Time and amount heuristic.** One seated Visit without a payment, and one completed order in the window with a plausible covers-to-items ratio. Use this only to *suggest*.
5. **Host one-tap link.** An "Unmatched checks" tray shows recent completed orders (ticket name, total, time, server), and the host taps the Visit. Each link teaches the system nothing automatically, but it keeps the data clean.

**Turn-time measurement:**
- seated_at = our host tap.
- paid_at = `payment.updated` completion time, or `order.closed_at`.
- cleared_at = host tap, or the inferred value.
- Report *seated→paid* (true dining time, with Square-grade accuracy on the paid side) and *seated→cleared* (table occupancy).
- Split checks produce **multiple orders and payments for one table**. Treat a Visit as paid when the *last* matched order closes, or when the host confirms. Learn the "typical split" count per party size.

### 4.4 Limits to state plainly to the restaurant

- No public API for seated status, coursing, the floor plan or check-dropped events. OpenTable, Resy and SevenRooms get these through partner integrations ([Square help 8150](https://squareup.com/help/gb/en/article/8150-manage-seating-status-with-reservation-integrations), [Resy blog](https://blog.resy.com/resources/resys-pos-integration-with-square/)).
- Open-ticket visibility in the API depends on the seller's platform migration and is inconsistently reported. Build it as an optional feature.
- We **cannot create a check that shows up on the POS** for the server (alpha). We **cannot add items** to a POS check.
- Offline POS payments may show up hours later (§9).
- Possible future path: apply to Square's partner program, or join the "OPEN orders alpha", to get open-ticket write access ([alpha thread](https://developer.squareup.com/forums/t/joining-the-open-orders-alpha-unpaid-api-orders-as-open-tickets-on-square-register/28086)). This is unlikely to be granted to a single-restaurant build **(unverified)**.

---

## 5. Guest and spend sync

### 5.1 Identity matching

- Our **Guest** is the master record for reservation data: preferences, allergies, notes, no-show history and consent.
- The **Square Customer** is the master record for POS-side identity, cards on file and loyalty.
- Link them with `guest.square_customer_id`, plus a Square custom attribute `reservations_guest_id` that points back to us. Optionally set `Customer.reference_id = our guest id` (up to 100 characters, searchable).
- **Matching order:** `reference_id` exact, then phone **exact** in E.164 (`+15551234567`), then email exact (case-insensitive). Fuzzy matches go to a review queue, never auto-merge.
  - OR filters are not supported, so run separate searches and join the results.
  - Search is eventually consistent (well under 30 s, occasionally about 1 min), so on create, cache the returned ID and do not re-search.
- Square **merges** customers in the Dashboard. After a merge the old ID is gone and a new ID exists (schema: "To update a customer profile that was created by merging existing profiles, you must use the ID of the newly created profile"). Handle `customer.deleted` + `customer.created` (or `customer.updated`). If a stored ID returns 404, re-match by `reference_id`, phone or email.
- **Instant profiles:** Square auto-creates profiles from card payments. Expect duplicates such as "Visa 1234" profiles. Do not auto-link on name alone.

### 5.2 Direction of sync

| Data | Direction | How |
|---|---|---|
| Name, phone, email | Two-way, but **ours wins only for reservation-originated guests** | On booking: search, then create or update in Square. `customer.updated` webhook brings Square edits back. |
| Birthday | Two-way | `birthday` field. |
| Allergies, seating preferences, VIP notes | Ours to Square (optional) | Custom attributes (string or selection), visible to staff in the POS customer profile. **Allergy data is sensitive.** Push only with restaurant approval. |
| Visit count, no-show count, last visit, lifetime reservation spend | Ours to Square | Number/date custom attributes. Batch upsert up to 25 per call. Usable as filters in `SearchCustomers`. |
| "Reservation guest", "VIP", "Regular" | Ours to Square | Customer Groups (`addGroupTo` / `removeGroupFrom`). Segments are Square-computed and read-only. |
| Spend, items, tips per visit | Square to ours | Order totals copied to `VisitCheck` after matching. |
| Lifetime spend including non-reservation visits | Square to ours | Nightly `SearchOrders customer_filter` for active guests. Only orders with `customer_id`. |
| Email marketing opt-out | Square to ours (read-only) | `preferences.email_unsubscribed` is read-only and can reflect opting out of all Square sellers ([CustomerPreferences](https://developer.squareup.com/reference/square/objects/CustomerPreferences)). Known inconsistencies with the Dashboard ([forum 3185](https://developer.squareup.com/forums/t/email-unsubscribed-value-inconsistent-with-customer-preferences-showing-in-dashboard/3185)). |
| SMS marketing consent | **Ours only** | Not exposed by the API. Our transactional SMS (confirmations, reminders, table-ready) is separate from marketing consent. |

**Custom attribute notes** (schema):
- Definitions are created once per app. Visibility is `VISIBILITY_HIDDEN`, `VISIBILITY_READ_ONLY` or `VISIBILITY_READ_WRITE_VALUES`.
- "Sellers can view all custom attributes in exported customer data, including those set to VISIBILITY_HIDDEN", so nothing secret goes there.
- Deleting a definition deletes the values on all profiles.

**Consent and privacy:**
- Creating a Square customer from a booking is processing guest data in a second system. Put it in the privacy notice.
- Do **not** add guests to Square Marketing audiences unless they opted in to marketing.
- Square explicitly warns that linking cards on file without the customer's permission can get the app disabled ([Customers cookbook](https://developer.squareup.com/docs/customers-api/cookbook/charge-cards-on-file)).

---

## 6. Square vs Stripe for table holding

### 6.1 Square capabilities

- **Card guarantee:**
  1. The Web Payments SDK renders the card fields and tokenizes the card.
  2. `verifyBuyer` with intent `STORE` (or the newer tokenize-with-verification parameters) handles SCA/3DS.
  3. `CreateCard(source_id=token, verification_token, card.customer_id)` saves the card.
  - A card on file **must** have a `customer_id`.
  - The `Card` object returns `fingerprint` (to spot the same card across guests), `last_4`, `exp_*`, `enabled`, and `issuer_alert` ("Alerts can indicate whether future charges to the card are likely to fail").
  - Sources: schema, [SCA overview](https://developer.squareup.com/docs/sca-overview), [Web Payments SCA](https://developer.squareup.com/docs/web-payments/sca), [Cards API](https://developer.squareup.com/docs/cards-api/manage-cards).
- **No-show / late-cancel fee:** `CreatePayment(source_id=<card id>, customer_id, amount_money, idempotency_key, reference_id=<reservation id>, note, statement_description_identifier)`.
  - "`customer_id` … is required if the `source_id` refers to a card on file."
  - Merchant-initiated with no buyer present, so no verification token **(unverified: Square's SCA doc covers buyer-present card-on-file charges through `Card.tokenize(verificationDetails, cardId)`)**.
- **Charge and store in one step** (deposit plus card saved for extra fees): use the `CHARGE_AND_STORE` intent, with one 3DS challenge ([Web Payments changelog 2024-11-20](https://developer.squareup.com/docs/changelog/webpaymentsdk/2024-11-20), [forum: charge and store](https://developer.squareup.com/forums/t/web-payments-sdk-charge-and-store-beta/17934)). Alternatively, `CreateCard` with `source_id = payment_id` after a payment ([walkthrough](https://developer.squareup.com/docs/cards-api/walkthrough/card-from-payment-id)).
- **Delayed capture / hold:** `autocomplete=false` puts the payment in `APPROVED`.
  - Default `delay_duration` is **P7D for card-not-present** and **PT36H for card-present**. `delay_action` defaults to `CANCEL` (it can be `COMPLETE`). The window can only be **shortened** (forum). Use `CompletePayment` / `CancelPayment`, and `UpdatePayment` to change amount or tip before completion.
  - Sources: schema, [delayed capture](https://developer.squareup.com/docs/payments-api/take-payments/card-payments/delayed-capture), [forum 3485](https://developer.squareup.com/forums/t/increase-time-limit-on-auth-delay-capture/3485).
  - **Same conclusion as doc 06:** holds are not suitable for reservations more than about 6 days out.
- **Refunds:** the Refunds API supports full or partial refunds, with `refund.created/updated` webhooks ([Refunds webhooks](https://developer.squareup.com/docs/refunds-api/webhooks)).
- **Network failures:** use `CancelPaymentByIdempotencyKey` when a CreatePayment outcome is unknown (schema). Every write takes an `idempotency_key` (45 characters max for CreateCard).
- **No-show forum thread:** [Clarification required for no-show fee implementation](https://developer.squareup.com/forums/t/clarification-required-for-no-show-fee-implementation-and-authorization-handling/27747). The search showed only the title, so the content is unverified.

### 6.2 Comparison

| Aspect | Square | Stripe (doc 06) |
|---|---|---|
| Save card without charging | Web Payments SDK + `verifyBuyer(STORE)` + Cards API. Hosted page: **no equivalent of Checkout `mode=setup`** **(unverified: Square Checkout API / payment links are payment-oriented)**. | Checkout `mode=setup` hosted page, or SetupIntent + Payment Element. |
| SCA / 3DS | Yes (verifyBuyer / tokenize verification) | Yes, automatic |
| Off-session no-show charge | Yes, card-on-file `CreatePayment` | Yes, off-session PaymentIntent |
| Hold window (card not present) | About 7 days max | About 7 days (5 for Visa MIT) |
| Deposit at booking | Yes | Yes |
| **Fee: online / deposit (US)** | **3.3% + 30¢ (Free)**, about **2.9% + 30¢ (Plus)** ([Square fees](https://squareup.com/help/us/en/article/5068), [Webgility](https://www.webgility.com/blog/square-fees)) | 2.9% + 30¢ |
| **Fee: card-on-file no-show charge (US)** | **3.5% + 15¢** ([Square help 6109](https://squareup.com/help/us/en/article/6109-processing-fees)) | 2.9% + 30¢ |
| Refund fees | Not returned (since 2023) ([Square refund policy](https://squareup.com/au/en/press/refund-policy-update)) | Not returned (unverified, doc 06) |
| **Dispute fee** | **None charged by Square (US)** ([Square Town Square](https://squareup.com/us/en/townsquare/what-is-a-chargeback-what-makes-it-happen)) | $15 + $15 counter fee |
| Dispute tooling | Disputes API plus Dashboard evidence upload; simpler | Richer: Radar, Smart Disputes, evidence API, consent records on the PaymentIntent |
| Consent artefacts | Ours to build (store policy text version, timestamp, IP, terms shown) | Ours to build; Checkout has a built-in `consent_collection`/terms option **(unverified naming)** |
| Card-testing protection | Square risk engine **(unverified detail)**; we must add CAPTCHA and rate-limit our booking endpoint | Checkout includes protections |
| Spend and deposit in one ledger with POS | **Yes**: same Square Customer, same reporting, payouts, and tax/close-of-day | No: two ledgers; manual reconciliation |
| Apply deposit to bill | Gift card as native tender (§7), Other tender | Other tender only (doc 06 §3.1) |
| PCI | Card fields in Square iframes; expect SAQ A-like scope **(unverified)** | SAQ A with Checkout |
| Payouts | One Square payout | Separate Stripe payout |

**Worked fees:**

| Scenario | Square | Stripe |
|---|---|---|
| $100 no-show fee | $3.65 | $3.20 |
| $200 deposit | $6.10 (Plus) or $6.90 (Free) | $6.10 |
| $100 disputed fee, lost | $100 + no Square fee | $100 + $30 |

### 6.3 Recommendation

**Use Square for card guarantees, deposits, prepayments and no-show fees.** The fee differences are small and roughly even out: Square has no dispute fees, a higher card-on-file rate, and a higher online rate on the Free plan. The operational gains are large:
- one processor and payout;
- deposits and fees visible in Square reports and close-of-day;
- guest spend, cards and payments on one Square Customer;
- deposits redeemable at the POS as gift-card tender;
- no second vendor account or secrets on the Debian box.

**Trade-offs to accept:**
- We must host the card form ourselves (Web Payments SDK on our booking page), because there is no hosted "setup mode".
- We build consent capture and evidence packaging ourselves.
- We add our own anti-card-testing (CAPTCHA, per-IP and per-phone limits) on the booking endpoint.

**Switch to Stripe only if** the restaurant leaves Square POS, or Square's card-on-file flow proves unworkable in testing. Doc 06's flows map 1:1:
- SetupIntent → `CreateCard`
- PaymentIntent off-session → card-on-file `CreatePayment`
- Checkout payment mode → Web Payments SDK + `CreatePayment`

---

## 7. Applying a deposit or prepayment to the final bill in Square

The partner integrations (OpenTable, SevenRooms, Resy-Tock) auto-apply deposits only through Seated Status ([Square community: OpenTable deposits](https://community.squareup.com/t5/Product-Updates/OpenTable-x-Square-for-Restaurants-reservation-deposits-feature/ba-p/789266), [SevenRooms](https://community.squareup.com/t5/Product-Updates/SevenRooms-x-Square-for-Restaurants-reservation-deposits-feature/ba-p/810372), [Resy-Tock help 8709](https://squareup.com/help/us/en/article/8709-set-up-and-troubleshoot-resy-powered-by-tock-integration-with-square)). Note: "Tips and tipping rates are based on the entire meal amount, not the meal amount minus deposit." These are our options:

| Option | How | Pros | Cons | Verdict |
|---|---|---|---|---|
| **A. Deposit as a Square digital gift card** | At booking, create an Orders API order with a `GIFT_CARD` line item for the deposit amount, pay it with the Web Payments SDK token, then `CreateGiftCard` (digital) and `CreateGiftCardActivity ACTIVATE` with `order_id` + `line_item_uid` ([Sell gift cards](https://developer.squareup.com/docs/gift-cards/sell-gift-cards), [walkthrough with Orders API](https://developer.squareup.com/docs/gift-cards/walkthrough-1-with-orders-api)). Store `gift_card_id` on the reservation. Show the host or server the GAN (or a QR/barcode) on the seat card. At payment the server tenders it as a **Square Gift Card**, which is a native tender with automatic balance and remainder on the card. | Native POS tender, no manual math. Correct revenue timing (a gift card load is a liability until redeemed). The redemption shows in `tenders[]`, so it **links the bill to the reservation exactly**. Leftover balance stays usable. No fee on redemption. | Legal framing: a deposit sold as a "gift card" may fall under gift-card law (expiry or escheat rules vary by state) **(unverified)**, so ask the accountant. Cancel/refund flow is two-sided: refund the payment and `ADJUST_DECREMENT`/`DEACTIVATE` the card **(activity names unverified)**. Gift cards cannot be redeemed while the POS is **offline** ([Square help 7777](https://squareup.com/help/us/en/article/7777-process-card-payments-with-offline-mode)). The guest may see "gift card" wording. Load fee = processing fee on the deposit (same as any deposit). | **Recommended (v1).** |
| **B. "Other" tender / custom payment type** | Charge the deposit through our app. At close, the server applies an "Other tender: Reservation deposit" for the amount and notes the reservation code. | Simple, nothing to build in Square. | Record-only: Square "doesn't process any funds" ([Square help 5177](https://square.com/help/us/en/article/5177)). The deposit revenue counts twice (once as a sale at booking, once as tender) unless the booking charge is booked as a liability, so manual reconciliation is needed. Tender names may not be customizable in Restaurants ([community](https://community.squareup.com/t5/Square-for-Restaurants/Tender-Types-on-Square-for-Restaurants/td-p/678018)). | **MVP fallback.** |
| C. Discount "Deposit applied" | The server applies an open-amount discount. | Easy. | Distorts sales, discounts and tax reports. Tax is computed on the discounted base, which is wrong because the deposit is prepayment, not a price reduction. | **Avoid.** |
| D. Pre-created order paid partially | Create the order at booking, take the deposit against it, and have the server add items later. | Ideal in theory. | API-created unpaid orders do not appear in the POS, and we cannot add items to a POS check (§4.4). `PayOrder` needs payments that sum to the order total. | **Not possible today.** |
| E. Refund deposit, charge full bill | Refund on arrival. | Simple. | Fees lost twice. Confusing for the guest. Square moderators suggested a "deposit item then refund" workaround that has this cost ([community](https://community.squareup.com/t5/Square-for-Restaurants/Tender-Types-on-Square-for-Restaurants/td-p/678018)). | Avoid. |
| F. Prepaid experiences (full prepay) | Sell through an Orders API order (itemized, e.g. "Chef's Counter ×2") at booking. At the table, the server rings a $0 "Prepaid experience" item, or the remainder only **(unverified procedure)**. | Revenue lands once and is itemized. | The POS check shows extras only, and the link to the Visit is manual or by customer. | Use for ticketed events. Or use option A for a "credit toward the menu". |

**What restaurants do in practice:** with a partner reservation system, they use auto-applied deposits through Seated Status. Without one, they use a manual "other" tender or gift-card credit (doc 06 §3.1; community threads above). The option-A gift-card vehicle is the best fit available to a custom system.

---

## 8. Auth, environments, versioning and webhooks through Cloudflare Tunnel

### 8.1 Credentials

- **Personal access token (PAT):** comes from the Developer Console (Production → Credentials).
  - "Personal access tokens never expire and they have all permissions associated with the account owner."
  - Suitable for production when the integration "only access[es] your own Square account".
  - Sources: [Access tokens](https://developer.squareup.com/docs/build-basics/access-tokens), [OAuth move-to-prod](https://developer.squareup.com/docs/oauth-api/movetoprod).
- **OAuth (code flow) against our own app:**
  - Gives **scoped** tokens. Access tokens last **30 days**; Square recommends refreshing **every 7 days or less**.
  - In the code flow, refresh tokens **do not expire** until access is revoked. PKCE refresh tokens are single-use and last 90 days.
  - Sources: [Refresh, revoke, limit scope](https://developer.squareup.com/docs/oauth-api/refresh-revoke-limit-scope), [ObtainToken](https://developer.squareup.com/reference/square/o-auth-api/obtain-token).
- **Recommendation:**
  - **MVP:** a PAT is acceptable and simplest.
  - **v1:** switch to **OAuth code flow with minimal scopes**. The restaurant owner authorizes once through `https://<our-domain>/square/oauth/callback` via the tunnel.
  - Why: a stolen PAT is full account takeover (payouts, refunds, team). A scoped token is not, and it can be revoked without rotating the owner's credentials.
  - Run a daily refresh job, alert if a refresh fails, and subscribe to `oauth.authorization.revoked`.
- **Scopes for v1 (names unverified; check the permissions reference):**
  - `MERCHANT_PROFILE_READ` (locations)
  - `ORDERS_READ`, `ORDERS_WRITE` (deposit and gift-card orders)
  - `PAYMENTS_READ`, `PAYMENTS_WRITE`
  - `CUSTOMERS_READ`, `CUSTOMERS_WRITE`
  - `GIFTCARDS_READ`, `GIFTCARDS_WRITE`
  - `ITEMS_READ` (catalog)
  - `EMPLOYEES_READ` (team)
  - Later: `LOYALTY_READ/WRITE`, `TIMECARDS_READ` (labor), `DISPUTES_READ`
  - Gift card activation through Orders requires `PAYMENTS_WRITE` + `ORDERS_WRITE` ([Sell gift cards](https://developer.squareup.com/docs/gift-cards/sell-gift-cards)).
  - Bookings scopes are not needed.
- **Storage on Debian:**
  - Tokens, the OAuth client secret and the webhook signature key go in a root-owned `0600` file or systemd `LoadCredential=`, encrypted at rest (e.g. an encrypted DB column with a key from systemd-creds or a TPM) **(design suggestion)**.
  - Never in git, logs or the browser.
  - The Web Payments SDK needs only the **application ID** and **location ID** in the browser, and these are public.
  - Back up the refresh token, because losing it means re-authorizing.

### 8.2 Sandbox vs production

- Separate application IDs, tokens, base URLs (`connect.squareupsandbox.com` vs `connect.squareup.com`) and Web Payments SDK script URLs (sandbox vs production) **(unverified hostnames; from memory)**. Webhook subscriptions are also separate.
- The sandbox has test cards and a sandbox Seller Dashboard. It cannot reproduce the restaurant's real Restaurants POS behaviour (ticket names, open tickets, splits) **(unverified)**.
- Plan a **production pilot** with $1 test charges, refunded, and a few staff-run test checks named per our convention, to confirm what `ticket_name`, `customer_id` and open-order visibility really look like for this seller.

### 8.3 Rate limits and versioning

- Rate limits are **undocumented and dynamic**. They return HTTP 429 `RATE_LIMITED`, with no proactive headers. Use exponential backoff, cache, and batch: `BatchRetrieveOrders`, `BulkUpsert` custom attributes up to 25 per call ([Handling errors](https://developer.squareup.com/docs/build-basics/handling-errors), [forum 22135](https://developer.squareup.com/forums/t/proactive-rate-limiting-vs-reacting-to-429s/22135)). Single-restaurant volume is tiny, so this is not a practical concern.
- **Versioning:** the date-based `Square-Version` header. The latest release seen is **2026-11-18** ([changelog](https://developer.squareup.com/docs/changelog/connect-logs/2026-11-18)).
  - Pin the version in the client and in the webhook subscription `api_version` (schema: it defaults to the app's version).
  - Upgrade deliberately, about twice a year, after reading the changelogs.
  - Note retirements such as Reader SDK (2026-01-22) and inventory TRANSFER (2026-07-15).

### 8.4 Webhooks

- **Setup:** use the Developer Console, or `CreateWebhookSubscription { name, enabled, event_types[], notification_url, api_version }`. Square returns a `signature_key` (schema). Use `TestWebhookSubscription` to send a test event, and `UpdateWebhookSubscriptionSignatureKey` to rotate the key.
- **Signature:**
  - Header `x-square-hmacsha256-signature` = base64(HMAC-SHA256(signature_key, **notification_url + raw_body**)).
  - The legacy `x-square-signature` (SHA-1) header is being retired.
  - Sources: [Validate notifications](https://developer.squareup.com/docs/webhooks/step3validate), [dev.to: the notification URL trap](https://dev.to/eventdock/how-to-verify-square-webhook-signatures-and-the-notification-url-trap-32go), [Hookdeck guide](https://hookdeck.com/webhooks/platforms/guide-to-square-webhooks-features-and-best-practices).
  - Use a constant-time compare.
- **Cloudflare Tunnel implications:**
  1. Behind `cloudflared`, our app sees something like `http://localhost:8080/webhooks/square` with a different scheme, host and maybe port. **Never rebuild the URL from the request.** Store the **exact registered string**, e.g. `https://reserve.example.com/webhooks/square`, as config and use it for HMAC. Scheme, host case, trailing slash and any query string must match byte-for-byte. This is a common cause of 401s ([forum 28223](https://developer.squareup.com/forums/t/square-production-webhooks-returning-401-signature-mismatch/28223)).
  2. Verify against the **raw body bytes** before JSON parsing. Make sure no proxy or middleware re-encodes or decompresses the body differently.
  3. **Do not put Cloudflare Access** (SSO) in front of the webhook path, because Square cannot authenticate to it. Exclude `/webhooks/square` (and the OAuth callback) from Access policies, and from Bot Fight Mode, WAF challenges and "Under Attack" mode, which would challenge Square's POSTs **(unverified that Bot Fight Mode affects them; test it)**. Optionally add a WAF rule allowing only POST to that path. Square's IP ranges for an allowlist are **(unverified)**; HMAC is the real protection.
  4. Use a **dedicated hostname or path** for webhooks so we can rate-limit the guest booking site independently.
  5. If the tunnel or the server is down, Square retries.
- **Retries:**
  - We have **10 s** to return 2xx.
  - Square retries with exponential backoff for up to **24 h** (about 11 attempts), sending `square-retry-number` / `square-retry-reason` headers, then discards the event ([Webhooks overview](https://developer.squareup.com/docs/webhooks-overview)).
  - Duplicates also happen without retries ([forum 28168](https://developer.squareup.com/forums/t/square-api-webhooks-are-being-delivered-multiple-times-causing-duplicate-order-processing/28168)).
- **Idempotency:**
  - Persist `event_id` in a `processed_events` table, in the same transaction as the business change. Also make every handler idempotent by object: re-fetch the object and apply "state ≥ known state", comparing `version` / `updated_at`. Staff disagree on whether `event_id` is a perfect dedupe key.
  - Return 200 immediately after verifying and enqueuing. Process asynchronously in a local job queue.
- **Events to subscribe to:**
  - MVP: `payment.created`, `payment.updated`, `refund.created`, `refund.updated`, `order.created`, `order.updated`, `customer.created`, `customer.updated`, `customer.deleted`.
  - v1: `gift_card.activity.created` / `gift_card.updated`, `dispute.created` / `dispute.state.updated`, `oauth.authorization.revoked`, `customer.custom_attribute.*` **(exact names unverified)**.
  - Later: `loyalty.*`, `labor.shift.*`.
  - Payloads carry IDs and state only, so always re-fetch.
- **Reconciliation, because webhooks are not guaranteed** (failed events are not notified; [customer webhooks](https://developer.squareup.com/docs/customers-api/use-the-api/customer-webhooks)):
  - During service: every 2–5 min, `SearchOrders` with `updated_at ≥ last cursor − 10 min` (sort by `UPDATED_AT`) and `ListPayments` by time.
  - Nightly: a full day re-scan of orders, payments and refunds, plus the last 72 h to catch offline uploads.
  - After any outage over 24 h: a backfill using the Events API **(retention unverified)** or the time-range searches.

---

## 9. Other integrations

- **Loyalty:**
  - The restaurant's single program lives in the Dashboard. If the guest's phone is entered at checkout, the POS accrues points itself.
  - Our use cases:
    - Show a guest's points and tier on the reservation card (`SearchLoyaltyAccounts` by phone or customer ID).
    - Offer "join loyalty" at booking (`CreateLoyaltyAccount` needs a phone mapping, and the guest's consent).
    - **Promotions** such as "2× points for weekday reservations" (`CreateLoyaltyPromotion`, max 10 active or scheduled).
  - Do not call `AccumulateLoyaltyPoints` for POS orders the POS already accrued, because that would double-count. For our own API orders (deposits, experiences), use `order_id` so Square computes the points (schema descriptions).
- **Gift Cards:**
  - Use them as the deposit vehicle (§7).
  - Sell "experience" gift cards from our site (Orders + Gift Cards API). Square emails digital cards only when sold through Square products. Cards created through the API must be delivered by us (email/SMS with the GAN) ([Sell gift cards](https://developer.squareup.com/docs/gift-cards/sell-gift-cards)).
  - Alternatively, link to the restaurant's existing Square eGift page and build nothing.
  - Available in US, CA, UK, IE, AU, JP, FR and ES.
- **Square Marketing / Square Messages:**
  - Square Marketing does email and SMS campaigns to the Square directory. Square Messages is two-way texting from the POS or Dashboard **(unverified feature detail)**.
  - **Overlap rule:** our system sends *transactional* reservation messages (confirm, remind, waitlist ready, running late). Marketing campaigns stay in Square Marketing, which benefits from our guest sync (groups such as "Reservation guests", custom attributes for visit count), but only for guests with marketing consent.
  - Avoid two systems texting the same guest about the same visit. Turn off Square's automated "visit" messages, such as post-payment feedback, if they collide with our post-visit survey **(unverified that such automations exist for Restaurants)**.
- **Square Online website "Book" button:**
  - If the restaurant website is Square Online, add a button or link to our booking page, or embed it in an iframe or custom-code block **(unverified feature availability per plan)**.
  - Square Online's native reservation integrations point to partners (OpenTable and others).
  - The Sites API is read-only for listing sites **(unverified)**.
- **Team API:** map `team_member_id` on payments and orders to server names, for server sections and per-server turn-time and spend stats.
- **Labor API (v2):** shifts and clock-ins to compare covers vs staff on hand, and to suggest pacing changes.
- **Catalog API (v2):** pre-order of drinks and starters, and itemized experiences.
- **Terminal API (v2, optional):** push a deposit or no-show charge, or a "pay at host stand" checkout, to a Square Terminal. Note: forum staff suggest Terminal checkout as a way to make API orders visible on the POS ([forum 27148](https://developer.squareup.com/forums/t/unpaid-dine-in-qr-orders-not-showing-on-square-restaurant-pos/27148)).
- **Kiosk:** not relevant to reservations.
- **Square "Reservations":** there is no native Square reservation product; see §2.

---

## 10. Offline behaviour

- **POS offline mode:**
  - Square Restaurants POS and Square POS can take card payments offline. The device must reconnect and upload within **24 h** (recommended) and **72 h** (hard limit), after which pending payments **expire unrecoverably**. Declines are not shown while offline.
  - Square Gift Cards, Afterpay, Cash App Pay and Tap to Pay **do not work offline**.
  - Orders taken offline appear in the Dashboard once the device reconnects. Offline orders keep their original `created_at` and may reach the API **up to 72 h late**.
  - Sources: [Square help 7777](https://squareup.com/help/us/en/article/7777-process-card-payments-with-offline-mode), [Square help 5095](https://squareup.com/help/article/5095-process-payments-with-offline-mode), [offline guide](https://squareup.com/us/en/payments/offline-payments-guide), SearchOrders schema note.
- **What our system must do:**
  - **Never infer** "no-show", "walked out" or "unpaid" from missing Square data. "Paid" is a positive signal only.
  - Auto-clear tables on a host tap or a timer, not on payment arrival.
  - Late-arriving payments: matching must accept orders closed hours earlier, and attach them to the Visit by `created_at`/`closed_at`, not arrival time.
  - Deposit gift cards cannot be redeemed while the POS is offline. The fallback is the "Other tender: Reservation deposit" plus a next-day job that redeems the gift card balance through `CreateGiftCardActivity REDEEM` **(design suggestion)**, or simply leaves the balance on the card for the guest.
- **When our Debian server or the internet is down:**
  - Guests cannot book through the tunnel. The host app should keep working on the LAN (see [07 — local data handling](07-local-data-handling.md)).
  - Square webhooks queue at Square for up to 24 h. On recovery, run reconciliation (§8.4).
  - No-show charges and refunds queued during the outage run later with the **same idempotency keys**.
- **No-show charges:** run them only after staff confirm, never automatically during an outage.

---

## 11. Phased design and event flows

### 11.1 Data we store (Square IDs and minimal metadata only)

| Our entity | Square fields stored |
|---|---|
| `SquareConnection` | merchant_id, location_id, timezone, currency, token (encrypted) + expires_at + refresh token (encrypted), scopes, api_version, webhook subscription_id, signature_key (encrypted) |
| `Guest` | square_customer_id, last_synced_at, square_merged_from[] (history) |
| `PaymentMethod` | square_card_id, brand, last_4, exp_month/year, fingerprint, enabled, issuer_alert, consent_record_id. **Never the PAN or CVV.** |
| `Reservation` / `Deposit` | square_payment_id, square_order_id, square_gift_card_id, GAN **last 4 only** (show the full GAN to staff by fetching on demand) **(design suggestion)**, amount, status, square_refund_ids |
| `Charge` (no-show / late cancel) | square_payment_id, idempotency_key, reason, approved_by_staff_id |
| `VisitCheck` (one Visit, n checks) | square_order_id, ticket_name, closed_at, total, tip, tax, discount, item summary (names and quantities), team_member_id, match_method (customer / ticket / giftcard / manual / heuristic) |
| `SquareEvent` | event_id, type, object id, received_at, processed_at, retry_number |
| `SyncCursor` | per stream (orders, payments, refunds, customers): last updated_at |

### 11.2 Phases

**MVP (go-live)**
- PAT (or OAuth) connection; read Locations.
- Guest ↔ Square Customer match and create on booking (phone/email exact, `reference_id`).
- **Card guarantee**: Web Payments SDK + `verifyBuyer(STORE)` + `CreateCard`. Staff-confirmed **no-show fee** through card-on-file `CreatePayment`.
- Webhooks: payments, refunds, orders, customers, through the tunnel with exact-URL HMAC verification, a dedupe table and an async queue.
- **Paid detection**: match by customer or ticket-name convention, plus the "Unmatched checks" tray. Copy check totals into the Visit and Guest.
- Deposits are rare in the MVP. If used, apply them with an "Other tender" and a daily reconciliation report.
- Reconciliation poller (every 5 min during service, nightly full pass).

**v1**
- Switch to OAuth with minimal scopes and a refresh job.
- **Deposits as digital gift cards** (§7, option A), with refund and void flows, and redemption detection linking the bill to the reservation.
- Prepaid experiences through Orders API orders.
- Custom attributes (visit count, no-show count, last reservation, "allergies" if approved) and Customer Groups.
- Nightly lifetime-spend sync. Turn-time analytics (seated→paid, seated→cleared by party size, day part and server).
- Opportunistic **open-check detection** (SearchOrders OPEN), if the seller's tickets are exposed.
- Disputes webhook and an evidence pack (booking record, policy text version, confirmation and reminder message logs, IP and timestamp).

**v2**
- Loyalty display, enrolment at booking and reservation promotions.
- Experience gift cards sold on our site.
- Labor and Team analytics. Catalog-based pre-orders (`PayOrder` / Terminal).
- Apply for the Square OPEN-orders alpha or partner program to push "T12 – Smith" checks to the POS, if it ever opens up.

### 11.3 Event flows

**A. Booking with card guarantee**

```mermaid
sequenceDiagram
    participant G as Guest browser
    participant CF as Cloudflare Tunnel
    participant S as Our server (Debian)
    participant SQ as Square API
    G->>CF: Open booking page
    CF->>S: GET /book
    S-->>G: Page + Web Payments SDK (app_id, location_id) + policy text
    G->>SQ: card.tokenize() + verifyBuyer(intent=STORE) [3DS if needed]
    SQ-->>G: token + verification_token
    G->>S: POST reservation + token + verification_token + consent (policy version)
    S->>SQ: SearchCustomers(phone exact) / CreateCustomer(reference_id=guest_id)
    S->>SQ: CreateCard(source_id=token, verification_token, customer_id, idempotency_key)
    SQ-->>S: card {id, brand, last_4, fingerprint}
    S-->>G: Confirmed (shows policy + card ending 1234)
```

**B. Seat → paid → cleared (realistic automation)**

```mermaid
sequenceDiagram
    participant H as Host app (LAN)
    participant S as Our server
    participant P as Square POS (server)
    participant SQ as Square API
    H->>S: Seat party (Visit=SEATED, table T12, seated_at)
    S-->>H: Seat card shows "Name the check: T12 Smith"
    P->>P: Server opens check, names it "T12 Smith", orders, courses (not visible to us)
    opt Seller's open tickets exposed (opportunistic)
        S->>SQ: SearchOrders(state=OPEN, updated_at>=cursor)
        SQ-->>S: order {ticket_name:"T12 Smith"}
        S-->>H: T12 badge "check open"
    end
    P->>SQ: Guest pays (card/cash/gift-card deposit)
    SQ->>S: webhook payment.updated (COMPLETED) via tunnel
    S->>S: Verify HMAC(exact URL + raw body), dedupe, enqueue, 200 OK
    S->>SQ: GetPayment / RetrieveOrder(order_id)
    S->>S: Match: customer_id → ticket_name → gift-card tender → heuristic → else Unmatched tray
    S-->>H: T12 = PAID (paid_at); spend added to Guest
    H->>S: Tap "Cleared" (or auto after X min, undoable)
    S->>S: Visit=CLEARED, turn times recorded
```

**C. Deposit as gift card and redemption on the bill (v1)**

```mermaid
sequenceDiagram
    participant G as Guest
    participant S as Our server
    participant SQ as Square API
    participant P as Square POS
    G->>S: Book large party; pay $200 deposit (Web Payments SDK token)
    S->>SQ: CreateOrder(line_item GIFT_CARD $200, reference_id=res_id, metadata.res_id, customer_id)
    S->>SQ: CreatePayment(source_id=token, order_id, customer_id, verification_token)
    S->>SQ: CreateGiftCard(DIGITAL) → CreateGiftCardActivity(ACTIVATE, order_id, line_item_uid)
    S-->>G: Confirmation ("$200 deposit will be applied to your bill")
    Note over S: Store gift_card_id; seat card shows deposit + GAN/QR for server
    P->>SQ: At payment, server tenders Square Gift Card for $200, rest by card
    SQ->>S: payment.updated (gift card) + order.updated
    S->>S: Tender gift_card_id = reservation's card → exact Visit match → PAID
    alt Guest cancels within policy
        S->>SQ: RefundPayment(deposit payment) + deactivate/decrement gift card
    else No-show
        S->>S: Staff confirm forfeiture → deactivate card; deposit kept per policy
    end
```

**D. No-show fee**

```mermaid
sequenceDiagram
    participant H as Host/Manager
    participant S as Our server
    participant SQ as Square API
    H->>S: Mark NO_SHOW (after grace period)
    S-->>H: Prompt "Charge $25 x 4 = $100 to Visa 1234?" (shows policy + consent record)
    H->>S: Approve (or waive with reason)
    S->>SQ: CreatePayment(source_id=card_id, customer_id, $100, idempotency_key=res_id+"-noshow", reference_id, note, statement_description_identifier)
    alt Network error / unknown
        S->>SQ: CancelPaymentByIdempotencyKey or retry with same key
    end
    SQ-->>S: Payment COMPLETED (or declined → notify guest with payment link)
    S-->>H: Done; email receipt + policy to guest
```

---

## 12. Pitfalls and what we must NOT do

1. **Don't promise OpenTable-style automatic seated or coursing status.** It is not in the public API. Sell "auto-paid + spend" and design the host workflow around taps.
2. **Don't rely on API-created open orders appearing on the POS**, or on adding items to POS checks. Both are alpha or unsupported.
3. **Don't build the HMAC URL from request headers** behind Cloudflare Tunnel. Use the exact registered string. Don't parse JSON before verifying. Don't put Cloudflare Access, bot challenges or "Under Attack" mode in front of the webhook path.
4. **Don't treat webhooks as exactly-once or complete.** Dedupe, re-fetch objects, and reconcile by polling.
5. **Don't infer no-shows or unpaid tables from missing Square data** (offline uploads can be up to 72 h late).
6. **Don't auto-charge no-show fees.** Require staff confirmation, a grace period and an easy waive. Card-on-file use without clear consent risks disputes and app disablement.
7. **Don't use authorization holds for bookings more than about 6 days out** (7-day card-not-present window, auto-cancel).
8. **Don't use Bookings/Appointments for tables.**
9. **Don't store PAN, CVV or full GANs in logs.** Don't put PII in `Order.metadata` (Square forbids it). Remember that sellers can export even hidden custom attributes.
10. **Don't write ID-less "instant profile" junk.** Always pass `customer_id` on payments and orders we create, and don't auto-merge on fuzzy matches.
11. **Don't double-accrue loyalty** on POS-accrued orders. Don't add guests to marketing audiences without consent. Don't duplicate Square's messages to guests.
12. **Don't apply deposits as discounts** (tax and reporting errors). Don't refund-then-recharge (fees lost).
13. **Don't use a PAT long-term without strong secret handling.** It is full account access. Prefer scoped OAuth and rotate the webhook signature key if it leaks.
14. **Don't skip the `Square-Version` pin.** Read the changelogs before bumping (retirements happen; see Reader SDK and inventory TRANSFER in 2026).
15. **Don't assume a customer ID is stable.** Dashboard merges replace IDs.
16. **Don't forget gift-card law and tax treatment** of forfeited deposits and no-show fees. Ask the accountant **(unverified per state)**.
17. **Don't forget split checks.** One Visit can have several orders and payments.

---

## 13. Open questions to verify in a production pilot

- Does this seller's Restaurants POS put the **table name or check name in `ticket_name`**? Do POS dine-in orders fire `order.created`?
- Are **open tickets** returned by `SearchOrders state=OPEN` for this seller (new orders platform)?
- How do split checks and transferred tables show up (several orders, or one order with several tenders)?
- Can staff redeem a **digital gift card by keying or scanning the GAN** quickly at the Restaurants POS, and how does it look on the receipt?
- Exact OAuth scope names and webhook event names: check the [Webhook events reference](https://developer.squareup.com/docs/webhooks/v2webhook-events-tech-ref) and the OAuth permissions reference.
- Events API retention, for backfill after a long outage.
- Does Cloudflare Bot Fight Mode or the WAF ever challenge Square's webhook POSTs?

---

## 14. Sources

**Square API reference (read through the Square MCP schema tools; URLs for the same objects):**
- Order object: https://developer.squareup.com/reference/square/objects/Order
- CreatePayment: https://developer.squareup.com/reference/square/payments-api/create-payment
- Search Orders: https://developer.squareup.com/docs/orders-api/manage-orders/search-orders
- Cards API: https://developer.squareup.com/docs/cards-api/manage-cards
- Card from payment ID: https://developer.squareup.com/docs/cards-api/walkthrough/card-from-payment-id
- SearchCustomers: https://developer.squareup.com/docs/customers-api/use-the-api/search-customers
- CustomerPreferences: https://developer.squareup.com/reference/square/objects/CustomerPreferences
- Customer webhooks: https://developer.squareup.com/docs/customers-api/use-the-api/customer-webhooks
- Charge cards on file: https://developer.squareup.com/docs/customers-api/cookbook/charge-cards-on-file
- Bookings API: https://developer.squareup.com/docs/bookings-api/what-it-is
- Delayed capture: https://developer.squareup.com/docs/payments-api/take-payments/card-payments/delayed-capture
- Payments webhooks: https://developer.squareup.com/docs/payments-api/webhooks
- Refunds webhooks: https://developer.squareup.com/docs/refunds-api/webhooks
- order.updated: https://developer.squareup.com/reference/square/orders-api/webhooks/order.updated
- Fulfillments: https://developer.squareup.com/docs/orders-api/fulfillments
- SCA overview: https://developer.squareup.com/docs/sca-overview
- Web Payments SCA: https://developer.squareup.com/docs/web-payments/sca
- Web Payments changelog 2024-11-20: https://developer.squareup.com/docs/changelog/webpaymentsdk/2024-11-20
- Sell gift cards: https://developer.squareup.com/docs/gift-cards/sell-gift-cards
- Gift cards walkthrough with Orders API: https://developer.squareup.com/docs/gift-cards/walkthrough-1-with-orders-api
- Access tokens: https://developer.squareup.com/docs/build-basics/access-tokens
- OAuth move to production: https://developer.squareup.com/docs/oauth-api/movetoprod
- Refresh, revoke, limit scope: https://developer.squareup.com/docs/oauth-api/refresh-revoke-limit-scope
- ObtainToken: https://developer.squareup.com/reference/square/o-auth-api/obtain-token
- Handling errors: https://developer.squareup.com/docs/build-basics/handling-errors
- Webhooks overview: https://developer.squareup.com/docs/webhooks-overview
- Validate notifications: https://developer.squareup.com/docs/webhooks/step3validate
- Webhook Subscriptions API: https://developer.squareup.com/docs/webhooks/webhook-subscriptions-api
- Changelog 2026-11-18: https://developer.squareup.com/docs/changelog/connect-logs/2026-11-18
- Changelog 2026-04-21: https://developer.squareup.com/docs/changelog/connect-logs/2026-04-21
- Changelog 2026-08-19: https://developer.squareup.com/docs/changelog/connect-logs/2026-08-19

**Square developer forums:**
- https://developer.squareup.com/forums/t/table-name-number-on-order/2748
- https://developer.squareup.com/forums/t/open-tickets-via-the-orders-api/21163
- https://developer.squareup.com/forums/t/view-live-open-ticket-data-from-pos/6325
- https://developer.squareup.com/forums/t/joining-the-open-orders-alpha-unpaid-api-orders-as-open-tickets-on-square-register/28086
- https://developer.squareup.com/forums/t/square-for-restaurants-partner-support-for-unpaid-dine-in-orders-and-open-checks/28608
- https://developer.squareup.com/forums/t/unpaid-dine-in-qr-orders-not-showing-on-square-restaurant-pos/27148
- https://developer.squareup.com/forums/t/inquiry-regarding-adding-unpaid-order-to-table-getting-floor-section-tables-information/21815
- https://developer.squareup.com/forums/t/applying-a-discount-to-multiple-open-orders-via-the-orders-api/27749
- https://developer.squareup.com/forums/t/square-kds-completion-not-reflected-in-orders-api-for-in-store-orders/28173
- https://developer.squareup.com/forums/t/subscribed-to-order-created-event-but-notifications-are-only-for-square-online-orders-not-including-the-forhere-orders/11681
- https://developer.squareup.com/forums/t/square-orders-webhooks/26803
- https://developer.squareup.com/forums/t/restaurant-table-booking/24767
- https://developer.squareup.com/forums/t/increase-time-limit-on-auth-delay-capture/3485
- https://developer.squareup.com/forums/t/clarification-required-for-no-show-fee-implementation-and-authorization-handling/27747
- https://developer.squareup.com/forums/t/web-payments-sdk-charge-and-store-beta/17934
- https://developer.squareup.com/forums/t/how-to-check-and-manage-text-message-marketing-subscriptions-via-api/24065
- https://developer.squareup.com/forums/t/email-unsubscribed-value-inconsistent-with-customer-preferences-showing-in-dashboard/3185
- https://developer.squareup.com/forums/t/square-production-webhooks-returning-401-signature-mismatch/28223
- https://developer.squareup.com/forums/t/square-api-webhooks-are-being-delivered-multiple-times-causing-duplicate-order-processing/28168
- https://developer.squareup.com/forums/t/proactive-rate-limiting-vs-reacting-to-429s/22135
- https://developer.squareup.com/forums/t/square-oauth-token-lifecycle-refresh-token-expiry-and-reauthorization-process/27742

**Square help center, press and community:**
- https://squareup.com/help/us/en/article/7920-seating-status-with-square-for-restaurants-and-reservation-integrations
- https://squareup.com/help/gb/en/article/8150-manage-seating-status-with-reservation-integrations
- https://squareup.com/help/us/en/article/7878-opentable-and-square-for-restaurants
- https://squareup.com/help/ca/en/article/8270-sevenrooms-and-square-for-restaurants
- https://squareup.com/help/us/en/article/8709-set-up-and-troubleshoot-resy-powered-by-tock-integration-with-square
- https://community.squareup.com/t5/Product-Updates/OpenTable-x-Square-for-Restaurants-reservation-deposits-feature/ba-p/789266
- https://community.squareup.com/t5/Product-Updates/SevenRooms-x-Square-for-Restaurants-reservation-deposits-feature/ba-p/810372
- https://community.squareup.com/t5/Square-for-Restaurants/Tender-Types-on-Square-for-Restaurants/td-p/678018
- https://square.com/help/us/en/article/5177 (other tender)
- https://squareup.com/help/us/en/article/6109-processing-fees
- https://squareup.com/help/us/en/article/5068
- https://www.webgility.com/blog/square-fees
- https://squareup.com/au/en/press/refund-policy-update
- https://squareup.com/us/en/townsquare/what-is-a-chargeback-what-makes-it-happen
- https://squareup.com/help/us/en/article/7777-process-card-payments-with-offline-mode
- https://squareup.com/help/article/5095-process-payments-with-offline-mode
- https://squareup.com/us/en/payments/offline-payments-guide
- https://squareup.com/gb/en/press/opentable
- https://squareup.com/us/en/app-marketplace/app/opentable
- https://squareup.com/us/en/app-marketplace/app/waitly
- https://blog.resy.com/resources/resys-pos-integration-with-square/
- https://squareup.com/gb/en/point-of-sale/restaurants/pricing
- https://www.nerdwallet.com/business/software/reviews/square-for-restaurants

**Third-party:**
- https://dev.to/eventdock/how-to-verify-square-webhook-signatures-and-the-notification-url-trap-32go
- https://hookdeck.com/webhooks/platforms/guide-to-square-webhooks-features-and-best-practices
