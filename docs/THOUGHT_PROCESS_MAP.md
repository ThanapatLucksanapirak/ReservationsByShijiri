# Thought Process Map

How 7 research agents' findings became the feature list in [`FEATURES.md`](./FEATURES.md). The diagrams are Mermaid; GitHub renders them automatically.

---

## 1. Research → synthesis flow

```mermaid
flowchart LR
    Goal(["Goal: own reservation + waitlist system<br/>for ONE restaurant<br/>best of OpenTable + Yelp"])

    subgraph R["Research agents (parallel)"]
        A1["01 OpenTable<br/>diner side"]
        A2["02 OpenTable<br/>restaurant side"]
        A3["03 Yelp Reservations<br/>+ Guest Manager"]
        A4["04 Waitlist<br/>deep-dive"]
        A5["05 Competitors,<br/>gaps, roadmap"]
        A6["06 Stripe<br/>table holding"]
        A7["07 Local data<br/>handling"]
    end

    Goal --> R
    A1 & A3 --> GX["Guest experience"]
    A2 & A3 --> OPS["Operator tools"]
    A4 --> WL["Waitlist engine"]
    A5 --> PRI["Priorities + compliance"]
    A6 --> PAY["Payment policy"]
    A7 --> DATA["Data + architecture"]

    GX & OPS & WL & PRI & PAY & DATA --> F["FEATURES.md<br/>MVP / v1 / v2 / Skip"]
    F --> T(["Next session:<br/>framework decisions"])
```

## 2. Whole system mind map

```mermaid
mindmap
  root((Reservations<br/>by Shijiri))
    Guest side
      Booking page and widget
        Party, date, time chips
        Alternate times
        Dietary and allergy field
        Occasion and requests
      Manage by magic link
      Notify me for full slots
      Live waitlist status page
      Prepaid experiences v2
    Waitlist
      Host quick add
      QR self join with snooze
      Table aware quotes
      Table ready SMS and grace
      Numeric replies 1 and 9
      Quote vs actual log
    Availability
      Shifts and slot interval
      Turn times by party size
      Pacing caps
      Tables and combinations
      Walk in holds
      Blocks and closures
    Host stand
      List, timeline, floor views
      Seat, move, finish
      Auto assign suggestion
      Real time sync
    Guests CRM
      Profiles by phone
      Tags and notes
      Visit and no show history
      Own block list
      CSV export
    Comms
      Confirmations
      Reminders with links
      Templates
      Private feedback v1
      Marketing v2 separate consent
    Payments Stripe
      Card guarantee default
      Deposits for big or peak
      Prepay for events
      Manager approved fees
      Consent and dispute evidence
    Data
      Local server with SQLite
      SSE live updates
      Offline outbox
      Backups and encryption
      Postgres ready schema
    Compliance
      WCAG 2.1 AA
      SMS 10DLC and STOP
      No review gating
      PCI SAQ A
```

## 3. "Best of both worlds" decision logic

```mermaid
flowchart TD
    Q{"For each feature<br/>found in research"} --> N{"Network or<br/>marketplace feature?"}
    N -- "yes (discovery, points,<br/>public reviews, per-cover)" --> SKIP["Skip"]
    N -- no --> P{"Needed to replace<br/>paper book + phone?"}
    P -- yes --> MVP["MVP"]
    P -- no --> REV{"Protects revenue<br/>or retention?"}
    REV -- "yes (no-shows, notify-me,<br/>feedback, floor plan)" --> V1["v1"]
    REV -- no --> V2["v2 (growth)"]
    MVP & V1 & V2 --> IMP{"Do both incumbents<br/>do it badly?"}
    IMP -- yes --> STAR["★ Our improvement<br/>(shared inventory, allergy field,<br/>link-based confirm, sequential notify,<br/>owned data, own block list)"]
```

**Why these calls were made (key evidence):**
- **Per-cover fees and lock-in are the top operator complaints.** OpenTable charges about $1–1.50 per network cover, and its April 2026 terms make it the restaurant's "system of record". Building our own solves both.
- **Yelp's waitlist is its strongest piece**, but standalone waitlists give bad quotes because they can't see held tables. That's why the waitlist and reservations **share one inventory**.
- **Taking money up front cuts no-shows the most.** Tock reports prepaid 0.9% < deposit 1.7% < card hold 3% < baseline 10–15%. That is why the Stripe policy engine comes right after the MVP.
- **Confirm with links, not reply codes.** UK diners were charged premium rates for replying "1" to OpenTable texts.

## 4. Reservation lifecycle

```mermaid
stateDiagram-v2
    [*] --> pending: needs card / approval
    [*] --> booked: no requirement
    pending --> booked: card saved / approved
    pending --> cancelled
    booked --> confirmed: guest taps confirm link
    booked --> arrived
    confirmed --> arrived
    booked --> seated
    confirmed --> seated
    arrived --> seated
    seated --> completed
    booked --> cancelled
    confirmed --> cancelled
    arrived --> cancelled
    booked --> no_show: grace period passed
    confirmed --> no_show
    no_show --> [*]: optional fee (manager approves)
    completed --> [*]: feedback request
    cancelled --> [*]: late cancel? optional fee
```

## 5. Waitlist lifecycle

```mermaid
stateDiagram-v2
    [*] --> remote_pending: joined via QR / web ("on the way")
    [*] --> waiting: host adds walk-in
    remote_pending --> waiting: "I'm here" check-in
    remote_pending --> expired: no check-in
    waiting --> waiting: re-quote SMS
    waiting --> notified: table ready SMS
    notified --> confirmed: guest replies 1
    notified --> seated
    confirmed --> seated
    notified --> no_show: grace period passed
    waiting --> cancelled: guest replies 9 / link
    notified --> cancelled
    waiting --> removed: host removes (walked away)
    seated --> [*]
```

## 6. Stripe table-holding decision

```mermaid
flowchart TD
    B["New reservation"] --> E{"Ticketed experience?"}
    E -- yes --> PRE["Full prepay<br/>Checkout mode=payment"]
    E -- no --> L{"Large party or<br/>peak night?"}
    L -- yes --> DEP["Deposit at booking<br/>+ save card (setup_future_usage)<br/>credit at POS"]
    L -- no --> POL{"Shift policy requires<br/>a card? Or guest flagged?"}
    POL -- yes --> CG["Card guarantee<br/>Checkout mode=setup (SetupIntent)"]
    POL -- no --> NONE["No card"]
    CG --> NS{"No-show or late cancel?"}
    DEP --> NS
    NS -- yes --> MGR["Manager approves fee"] --> CH["Off-session charge<br/>idempotency key"]
    CH -- "authentication_required" --> LINK["Email guest a pay link"]
    NS -- no --> DONE["Nothing charged / deposit applied"]
    PHONE["Phone booking"] -.-> SMSLINK["Text a Stripe-hosted link<br/>(never type card numbers)"] -.-> CG
```

Why **not** authorization holds by default: they expire in about 7 days (Visa merchant-initiated: 5), so they can't cover a booking weeks out. Extended holds are for hotels and car rentals, not restaurants.

## 7. Architecture (confirmed: Debian server + Cloudflare Tunnel)

```mermaid
flowchart LR
    subgraph WEB["Internet"]
        G["Guest on restaurant website<br/>clicks Book"]
        WH["Webhooks:<br/>Stripe · Square · SMS replies"]
        CF{{"Cloudflare edge<br/>(TLS, WAF, Access for staff)"}}
        G --> CF
        WH --> CF
    end
    subgraph LAN["Restaurant network"]
        T["cloudflared tunnel<br/>(outbound only, no open ports)"]
        S[("Debian server<br/>app + database<br/>on UPS")]
        H["Host tablet"]
        M["Manager laptop"]
        K["Kiosk tablet"]
        T --> S
        H <-- "live updates" --> S
        M <--> S
        K <--> S
    end
    CF <--> T
    S -- "outbox (retries)" --> SMS["SMS / email providers"]
    S -- API --> ST["Stripe"]
    S -- API --> SQ["Square POS"]
    S -. "encrypted nightly backup" .-> BK[("Off-site backup")]
```

The data model has these entities: Restaurant · ServicePeriod/Shift · Area · Table · TableCombination · Guest · Tag · Reservation · WaitlistEntry · NotifyRequest · Visit · PaymentHold (Stripe IDs only) · MessageLog/Outbox · StaffUser/Role · AuditLog. Full fields and ER diagram: [`research/07-local-data-handling.md`](./research/07-local-data-handling.md).

## 8. Decision tree for tomorrow

```mermaid
flowchart TD
    D0["✅ Decided: Debian server · Cloudflare Tunnel ·<br/>online booking in MVP · Square POS · all OpenTable smart features"]
    D0 --> Q1{"Database on Debian?"}
    Q1 -- "recommended" --> PG["Postgres<br/>(overlap constraints, concurrency)"]
    Q1 -- "simpler" --> SL["SQLite"]
    PG & SL --> Q2{"Stack language?"}
    Q2 -- "Node / TypeScript" --> N1["e.g. Drizzle or Prisma<br/>+ web framework"]
    Q2 -- Python --> P1["e.g. Django or<br/>FastAPI + SQLAlchemy"]
    N1 & P1 --> Q3{"Card holds / deposits:<br/>Stripe or Square?"}
    Q3 --> Q4{"Table model:<br/>assign at booking (smart auto-assign)<br/>vs pacing only?"}
    Q4 --> Q5{"SMS + email provider<br/>and budget?"}
```

---

### Research caveats

- The network proxy blocked most direct page fetches (opentable.com, yelp.com, docs.stripe.com, reddit.com). Findings come from **web-search excerpts**, cited per report.
- Pricing and some product details are from third-party or competitor sources. Claims not tied to a source are marked **(unverified)** in each report.
- **Re-check Stripe fees and hold windows** against live Stripe docs before building payments.
