# 10 — OpenTable: Intelligent and Automated Table Management (Deep-Dive)

> **This is research, not code.** The owner wants every "smart" feature OpenTable gives operators. This report covers three things for each feature:
> 1. What OpenTable does (cited where possible).
> 2. Which settings are exposed.
> 3. How it most likely works, followed by **how we could implement it**.
>
> **Deployment context.** The system runs on the restaurant's own Debian server. Guests reach the booking page through **Cloudflare Tunnel**. The POS is **Square**.
>
> **Method and caveats.**
> - Everything comes from web-search summaries. Page fetches were blocked by the session proxy in the earlier report (02).
> - OpenTable does **not** publish its algorithms. Its admin help center did not show up in search. Feature names and descriptions come from OpenTable marketing, feature-drop pages and press releases.
> - Mechanics are inferred, partly from competitors that document theirs (Tock, Aleno, resOS, Libro, Resy, SevenRooms).
> - **Anything marked "(unverified)" is inference or memory, not a sourced fact.**
> - All algorithm sketches are our own designs, not OpenTable's code.
>
> **Companion report:** [02-opentable-restaurant-side.md](02-opentable-restaurant-side.md) covers the full feature inventory, pricing and pain points.

---

## 0. TL;DR

| # | Capability | What OpenTable has (evidence) | Our priority | Square-dependent? |
|---|---|---|---|---|
| 1 | Automatic table assignment | Auto-assign, plus **Smart Assign** (Oct 2023): "automatically fill seats while giving restaurants control over which tables are assigned to regulars or VIPs" | **MVP** (scoring v1), re-optimiser **v1** | No |
| 2 | Automatic table combinations | Predefined combinations (industry standard). Dynamic or adjacent combining not documented for OpenTable (unverified) | **MVP** predefined, **v2** adjacency-generated | No |
| 3a | Hold / block auto-release | Holds for private dining, large parties or VIPs that are "automatically released if still open as the shift gets closer"; held tables "automatically made available" | **MVP** | No |
| 3b | Table Automations: minimums loosen near service | "Automatically adjusts table minimums based on live demand… minimums loosen as service time nears" (Aug 2026) | **v1** | No |
| 3c | Auto no-show / late handling | No documented automatic grace period. Hosts mark no-shows manually (unverified) | **MVP** (alert + one-tap), auto-mark **v1** | No |
| 3d | Auto-cancel unconfirmed bookings | Not documented for OpenTable (unverified). Common in other systems | **v1** (opt-in) | No |
| 3e | Turn-time countdown / predicted free times | Shown on host views (unverified). POS course statuses help predict | **MVP** countdown, **v1** prediction | Prediction is better with Square |
| 4a | Turn times by party size and within-shift period | Documented. "Flexible turn controls" (2019). "Turn Times & Availability Insights" (2026) | **MVP** static, **v1** learned suggestions | Better with Square (paid time) |
| 4b | Pacing and automated pacing rules | "Automated reservation pacing", "trigger pacing adjustments when shift conditions are met" | **MVP** static, **v1** rules | No |
| 4c | Overbooking against predicted no-shows | Not documented (unverified) | **v2** (opt-in, conservative) | No |
| 4d | Slot shaping (Tetris) / min-turn targets | "Flexible turn controls… only booking times that meet that target get offered" (2019) | **v1** | No |
| 4e | Experiences inventory | Documented (prepaid or ticketed) | **v1** | Payments via Square |
| 5a | Walk-in seating suggestion | Part of auto-assign (unverified detail) | **MVP** | No |
| 5b | Live-floor waitlist quotes | "Quotes are based on the tables in your dining room"; host picks the quote | **v1** | Better with Square |
| 5c | Alerts (late, over turn, check dropped, spend threshold) | Spend-threshold alert documented. Others are common TMS features (unverified) | **MVP** late / over-turn, **v1** POS alerts | Check dropped / paid needs Square |
| 5d | POS-driven status auto-advance | Documented (Seated, Appetizer, Entrée, Dessert, Paid via POS) | **v1** | **Yes** |
| 5e | Auto-tags | Pro AI tags from reservation and POS data (sometimes "off base") | **MVP** rule tags, **v2** spend tags | Spend tags need Square |
| 5f | Arrival / no-show risk prediction | "Flag potential no-show" (2021) based on history | **v1** (rule score) | No |

**Key Square caveat.** Square developer-forum answers conflict on whether **open tickets** in the Square app or Square for Restaurants fire `order.created` / `order.updated` webhooks. Some answers say only fully paid orders produce events (`payment.*`). **Every live-status automation that depends on Square must be confirmed in a sandbox before we design around it** ([Square forum 1](https://developer.squareup.com/forums/t/orders-api-webhook-call-on-orders-from-restaurant-application/6838), [Square forum 2](https://developer.squareup.com/forums/t/square-orders-webhooks/26803), [order.updated ref](https://developer.squareup.com/reference/square/orders-api/webhooks/order.updated)). The safe assumption is that **payment-completed** (≈ "Paid") is reliable and the earlier course statuses may not be.

---

## 1. Automatic table assignment

### 1.1 What OpenTable does
- **Auto-assignment exists.** OpenTable's table management pages list *automated table assignments* among their features ([OpenTable CA](https://www.opentable.ca/restaurant-solutions/en/?p=74840), [OpenTable](https://www.opentable.com/restaurant-solutions/?p=117140)).
- **Smart Assign (October 2023 Feature Drop)**:
  - Marketed as "maximize seatings automatically with controls you set" and "fill last-minute openings".
  - Gives restaurants control over which tables are assigned to regulars or VIPs ([OpenTable Feature Drop Oct 2023](https://restaurant.opentable.ie/?p=73284), [OpenTable UK](https://www.opentable.co.uk/restaurant-solutions/?p=81582), [OpenTable AU](https://www.opentable.com.au/restaurant-solutions/?p=75244)).
  - One regional page describes Smart Assign as a one-click payment reminder instead, which is probably a copy error.
- **Diner "Seating Options."** Diners can pick a seating area such as bar, patio, high-top or counter. The diner's choice constrains which tables can be assigned ([OpenTable blog: Seating Options](https://opentable.co.uk/blog/?p=10133), [dining areas](https://www.opentable.com/blog/dining-areas/)).
- **Likely exposed settings (unverified for OpenTable; documented for peers):**
  - Table **priority / ranking**. Libro uses priority as a tie-breaker ([Libro](https://libroreserve.zendesk.com/hc/en-us/articles/47402052589979-How-to-Configure-Table-Priorities)).
  - Assignment strategy: best fit vs. highest priority, as in resOS ([resOS](https://resos.com/support/how-to-set-up-the-table-assignment-strategy/)).
  - Tables reserved for VIP or regular guests (Smart Assign).
  - A per-reservation **lock to table** flag that stops the optimiser from moving a booking (unverified).
  - Per-shift assignment rules. Aleno allows conditional priorities such as "prioritise T2 only once shift reaches 80 guests" ([Aleno shift settings](https://knowledge.aleno.me/en/kb/automatic-table-assignment-shift-specific-settings), [Aleno tags & capacity](https://knowledge.aleno.me/en/kb/automatic-table-assignment-customer-tags-and-shift-capacity)).
- **How peers order candidates.** Tock evaluates in tiers: perfect-fit single tables, then perfect-fit combinations, then looser-fit tables and combinations. Its "rebalancer" always prefers a perfect fit over priority ([Tock](https://tock.zendesk.com/hc/en-us/articles/16885642433172)).
- **Automatic reshuffling.** Aleno automatically *moves existing reservations* to make room ([Aleno auto-move](https://knowledge.aleno.me/en/kb/automatische-tischzuteilung-reservierungen-automatisch-verschieben)). SevenRooms claims its engine weighs party size, table shape, turn time and notes across "10,000+ combinations every second" ([SevenRooms](https://sevenrooms.com/platform/table-management/)).

### 1.2 How it likely works
Assignment is a **constrained interval-scheduling / bin-packing** problem. Each table, or combination of tables, is a resource with a capacity range. Each reservation is an interval `[start, start + turn_time + buffer)` with a size. There are two layers:
- **Feasibility.** Does *some* assignment exist for all bookings plus the new one?
- **Preference.** Among feasible assignments, pick the best one by score.

Because a single restaurant has only about 15–60 tables, the problem is small enough for exact or near-exact search.

### 1.3 Our design (sketch)

**Hard constraints** (a candidate `c` is a single table or a combination):
- `c.min_covers ≤ party ≤ c.max_covers`. The min may be relaxed by a time rule (see §3.2).
- `c` is free for `[t, t + turn(party, daypart) + buffer)`. No overlap with any reservation, block or hold on any table in `c`.
- Area / seating-type constraint if the guest chose one (patio, bar…).
- `c` is online-bookable if the source is online.
- Accessibility or high-chair needs if tagged (e.g. no high-tops for wheelchair users).

**Score (lower is better). Weights are tunable and start with simple integers:**
```
score(c, r) =
    W_waste    * (c.max_covers - r.party)            # wasted seats
  + W_combo    * (num_tables(c) - 1)                 # prefer single tables over combos
  + W_area     * (r.pref_area && c.area != r.pref_area)
  + W_priority * c.priority_rank                     # owner's table ranking
  + W_bigkeep  * big_table_penalty(c, r)             # keep 6+ tops for big parties at peak
  + W_frag     * fragmentation_cost(c, r)            # don't leave unusable gaps (see below)
  + W_server   * section_load_imbalance(c)           # balance covers across servers (v1)
  + W_vip      * (c.is_vip_table && !r.guest.is_vip) # Smart-Assign-style VIP tables
  - W_vipbonus * (c.is_vip_table && r.guest.is_vip)
```

The two less obvious terms:
- **`big_table_penalty`**: a table's max covers minus the party size, multiplied by expected demand for large parties in that slot. Demand comes from history and starts as a fixed constant at peak times.
- **`fragmentation_cost`**: look at the free gaps on table `c` before and after the new interval. A gap shorter than `min_turn` (the shortest turn time for any party that fits that table) is dead time, so add `dead_minutes` to the cost. This is the "Tetris" term.

**Algorithm:**
1. `candidates = tables ∪ combinations` that satisfy the hard constraints.
2. If no candidates, run a **re-optimise attempt** (v1). Search for a reassignment of *unlocked, not-yet-seated* reservations in the same window that frees a candidate. Use depth-limited DFS or a small ILP. For 20–40 bookings per shift, backtracking with a 200 ms budget is fine. Seated parties and locked bookings are fixed.
3. Return `argmin score`. Keep the top 3 for the host UI ("suggested tables").
4. **Assign lazily.** For online bookings, check only *feasibility* at booking time. Keep the concrete assignment soft until a configurable "lock time" (e.g. the morning of service, or T−2h). Then run a full-shift optimiser. This is how OpenTable-style systems avoid painting themselves into a corner (unverified for OpenTable, but it is the reason re-optimisers exist).

**Full-shift optimiser (v1).** Sort reservations by (size desc, start asc) and assign greedily with the score. Then improve with local search: try pairwise swaps and accept any swap that lowers the total score. Run it on every booking change and on a 5-minute timer before service.

---

## 2. Automatic table combinations

### 2.1 What OpenTable and peers do
- OpenTable marketing doesn't describe combination logic. Predefined combinations are standard across TMS products (unverified for OpenTable specifically).
  - **Tock:** perfect-fit combos come after perfect-fit singles ([Tock](https://tock.zendesk.com/hc/en-us/articles/16885642433172)).
  - **Libro:** create combos on the floor plan; the priority list breaks ties ([Libro](https://libroreserve.zendesk.com/hc/en-us/articles/32064244745755)).
  - **Wisely:** combos count as bookable inventory for larger parties ([Wisely](https://getwisely.zendesk.com/hc/en-us/articles/5026226736155)).
  - **Oddle** has documented combo setup ([Oddle](https://help.oddle.me/en/articles/8914838-how-do-i-set-up-table-combinations)).
- **Dynamic, adjacency-based combining** means the system works out combos itself from table positions. No vendor source confirmed this. Most systems require the operator to define allowed combos, because physical constraints (fixed booths, aisles) are not visible from x/y coordinates (unverified).

### 2.2 Interaction with pacing and availability
- A combo occupies **all** its member tables for the full interval. While a combo is booked, its members are unavailable.
- Pacing counts **covers / parties**, not tables. A 10-top on a combo counts as 10 covers in that slot's pacing bucket. Large parties are therefore often limited by pacing even when tables are free. This is why operators set large-party seating times ([FSR](https://www.fsrmagazine.com/forward/node/234074)).
- **Combine vs. split.** Combine only when no single table fits, or when the score is better (rare). A predefined combo is never "split" while a booking exists. After the party finishes, members return to the pool automatically, because occupancy is computed per interval (unverified for OpenTable; obvious in our design).

### 2.3 Our design
- **MVP.** The owner defines combos explicitly on the floor plan (select T4 and T5, then "create combo 6–8"). Store them as `TableCombination{table_ids, min, max, online_bookable, priority}`. Combos are candidates in the §1 scorer with a `W_combo` penalty per extra table.
- **v2: suggested combos.** Mark tables as "movable" and draw "can join" edges between neighbours in the editor. The editor then *suggests* combos:
  - Enumerate connected subgraphs up to k=4 tables.
  - Capacity = sum of max covers minus a per-join loss (e.g. −2 seats when two 4-tops join end-to-end; set per edge).
  - The owner approves the suggestions. Never auto-combine without a human-approved edge.
- **Availability check with combos.** For party size p, the candidate list is the singles plus combos with `min ≤ p ≤ max`. The feasibility search (§1.3 step 2) handles the case where a combo blocks two singles, so no special treatment is needed.

---

## 3. Time-based automation (the "system knows the time" layer)

### 3.1 What OpenTable does

**Hold / block auto-release**
- Tables can be kept offline for private dining, large parties or VIPs and automatically released if still open as the shift approaches ([OpenTable](https://www.opentable.com/restaurant-solutions/?p=180210)).
- Tables held for private events go back on the book automatically if not needed ([OpenTable blog Aug 2026](https://www.opentable.com/blog/?p=152599)).

**Table Automations (Aug 2026)**
- Automatically adjusts table minimums based on live demand.
- A strict party-size minimum can protect high-value tables early on. Minimums loosen as service approaches, so smaller parties can fill them ([OpenTable](https://www.opentable.com/restaurant-solutions/?p=180210), [OpenTable blog](https://www.opentable.com/blog/?p=152599)).

**Automated pacing**
- "Automatically trigger table pacing adjustments when shift conditions are met" ([OpenTable AU](https://www.opentable.com.au/restaurant-solutions/?p=74158)).
- An Australian page listed automated pacing as "coming soon" ([OpenTable AU](https://www.opentable.com.au/restaurant-solutions/?p=89902)).

**Fill last-minute openings**
- Smart Assign is marketed as filling last-minute openings ([Oct 2023 drop](https://restaurant.opentable.ie/?p=73284)).
- On the diner side, Availability Alerts notify diners when a booked-out slot opens ([OpenTable UK blog](https://opentable.co.uk/blog/?p=15020)).

**Late / no-show handling**
- No OpenTable source documents an automatic grace period or auto no-show. Operators apply grace periods manually: one San Francisco owner allows 20 minutes and phones the guest ([SF Standard](https://sfstandard.com/2026/10/28/off-menu-restaurant-no-shows-san-francisco/)). SevenRooms recommends holding the table about 10 minutes ([SevenRooms](https://sevenrooms.com/blog/restaurant-waitlist-hospitality-guide/)).
- OpenTable makes the final platform-level no-show determinations ([OT terms](https://www.opentable.com/c/?p=18768)).

**Waitlist**
- Cancelled waitlist parties are removed automatically. Hosts alert guests manually when the table is ready ([Docsie OpenTable waitlist tutorial](https://www.docsie.io/tutorials/opentable/manage-a-waitlist/)).

**Not documented for OpenTable (unverified):** auto-cancel unconfirmed bookings, same-day cutoff switching, turn-remaining countdowns, predicted free-times feeding the waitlist. Most TMS products show elapsed versus expected time on the floor view.

### 3.2 Our design: one time-rule engine
Use a single **scheduler and rule engine** on the Debian server, rather than scattered cron jobs.

- **Clock.** All rules evaluate in the restaurant's IANA timezone (e.g. `Asia/Tokyo`). The server must run NTP (`systemd-timesyncd` or `chrony`). Store timestamps in UTC and convert for display.
- **Tick.** A worker runs every 30–60 s and calls `evaluate_rules(now)`.
  - It is idempotent. Each fired action is recorded in `RuleFiring{rule_id, target_id, fired_at}`, so a restart never double-fires.
  - It also runs on events such as a new booking, a status change or a Square webhook.
- **Rule model:**
```
Rule {
  id, name, enabled,
  scope: {shift_ids?, days?, table_ids?, area_ids?},
  trigger: {type: "relative_to_shift_start" | "relative_to_slot" | "relative_to_reservation" | "condition",
            offset_min: -120, condition?: "shift_occupancy >= 0.8"},
  action: {type: "release_hold" | "set_table_min" | "set_pacing" | "mark_late" | "mark_no_show"
                 | "auto_cancel_unconfirmed" | "close_online_booking" | "notify_host" | "send_sms",
           params: {...}},
  requires_host_confirm: bool
}
```

**Built-in rule templates (the owner toggles these and edits the numbers):**

| Rule | Default | Priority |
|---|---|---|
| Release held/blocked tables still unbooked at T−X before shift (or before each slot) | X = 120 min | MVP |
| Release walk-in-only tables to online at T−X if the online book is full and the floor is empty (inverse rule; opt-in) | off | v1 |
| Loosen table minimum (e.g. 6-top min 5 → 2) at T−X | X = 180 min | v1 |
| Same-day online cutoff: stop online booking X min before slot; afterwards only phone or walk-in | 60 min | MVP |
| Late alert: reservation not arrived at slot+L → status "Late", host notified, optional "running late?" SMS | L = 10 min | MVP |
| Auto no-show: not arrived at slot+G → mark no-show (requires host confirm in MVP; auto in v1), free the table, apply policy fee only after host confirms | G = 20 min | MVP (assisted) / v1 (auto) |
| Auto-cancel unconfirmed: reminder sent at T−24h; if not confirmed by T−3h, send a final notice; still unconfirmed at T−2h → cancel and release. Exempt VIPs and phone bookings | off by default | v1 |
| Over-turn alert: seated duration > expected turn + 10 min → flag table orange | +10 min | MVP |
| Pacing rule: if slot covers ≥ 80% of the pacing cap, close online for ±15 min neighbours | off | v1 |

**Countdown and predicted free time:**
- `remaining = seated_at + expected_turn(party, daypart) − now`.
- With Square, refine this by status. Once a check is paid, add a bussing buffer of about 10 min and treat the table as free.
- These predictions feed the waitlist (§5.2).

---

## 4. Dynamic and smart availability

### 4.1 What OpenTable does
- **Turn times by party size**, adjustable by time period within a shift ([OpenTable](https://www.opentable.com/restaurant-solutions/?p=180210)).
- **Flexible turn controls (Oct 2019).**
  - Staff set a target number of turns per table or party size, and only booking times that meet the target are offered.
  - The controls "react to reservations in real time". OpenTable said 70% of its most popular restaurants use turn and flow controls.
  - Sources: [OpenTable press](https://press.opentable.com/news-releases/news-release-details/opentable-releases-new-features-help-restaurants-maximize-table), [PR Newswire](https://www.prnewswire.com/news-releases/opentable-releases-new-features-to-help-restaurants-maximize-table-availability-300947901), [Restaurant Dive](https://www.restaurantdive.com/news/opentable-looks-to-improve-table-turnover-time-with-new-features/566303/).
- **Turn Times and Availability Insights (Aug 2026).** Shows where the restaurant loses bookable hours and inventory, and suggests fixes ([OpenTable blog](https://www.opentable.com/blog/?p=152599)). It is presented as *insights plus suggestions*, not as a system that silently changes settings.
- **"Smart Availability."** A single third-party article describes AI that adjusts turn times and releases last-minute slots in slow periods, claiming +12% covers and −23% no-shows across 500 pilot restaurants ([Complete AI Training](https://completeaitraining.com/news/opentable-launches-largest-feature-suite-to-date-with-ai.md)). **Unconfirmed by OpenTable**, so treat as (unverified).
- **Automatic reservation spacing / pacing.** "Automatically spaces reservations for a steadier flow" ([OpenTable](https://www.opentable.com/restaurant-solutions/?p=178104)).
- **Overbooking.** No source. OpenTable does not appear to market automatic overbooking (unverified).
- **Experiences.** Prepaid or ticketed inventory with its own times and capacity (see report 02).
- **Max party size for online.** Raising the cap is a lever: one brand went from 8 to 12 and gained about 6,500 covers ([OpenTable](https://www.opentable.com/restaurant-solutions/?p=180465)).

### 4.2 Our design

**Slot generation (what times we offer a party of p on date d).** This is the core availability function and must be exact.
```
for slot in shift.slots(d):                       # e.g. every 15 min from first to last seating
    if online and slot < now + same_day_cutoff: continue
    if pacing_used(slot) + p > pacing_cap(slot): continue          # covers and/or parties per slot
    dur = turn_time(p, daypart(slot), d.weekday)
    if not exists_feasible_assignment(existing_bookings ∪ {(slot, dur, p)}): continue   # §1.3 feasibility
    if min_turn_target and leaves_dead_gap(slot, dur): demote_or_hide(slot)            # slot shaping
    yield slot
```

**Slot shaping (Tetris, v1).** This mirrors OpenTable's flexible turn controls.
- For each offered slot, compute the best assignment's `fragmentation_cost`.
- **Hide** slots that would create a dead gap shorter than the shortest turn on a scarce table. Do this only when the day is above X% booked; on quiet days offer everything.
- Optionally **order** the slots shown to the guest so gap-filling times appear first ("Suggested: 6:45 or 8:30").

**Turn-time estimator:**
- **MVP:** a static table `turn[party_bucket][daypart]`, set by the owner (e.g. 1–2: 75 min, 3–4: 90, 5–6: 110, 7+: 130; Fri/Sat dinner +10).
- **v1, learned suggestions:**
  - `actual_turn = finished_at − seated_at`. Using Square, `finished_at` can be approximated by `payment.completed + bussing_buffer`.
  - Bucket by (party_bucket, daypart, weekend?).
  - Compute a **trimmed median** and P75 over the last 8–12 weeks with at least 20 samples. Fall back to the parent bucket (e.g. all-week) when there are fewer samples.
  - **Show it as a suggestion** ("Your 4-tops on Fri dinner actually take 104 min; you've set 90 → apply?"). This is how OpenTable frames its 2026 insights.
  - Book with roughly P60–P70, not the mean, because underestimating causes guests to wait.
- **v2:** a regression or GBM on party size, day, time, season, tags (celebration, VIP), and courses ordered (Square). Auto-apply only within ±10 min guard-rails.

**Pacing:**
- **MVP:** static caps per 15-min slot (covers and parties).
- **v1:** rules. If shift occupancy ≥ 80%, tighten the cap. If occupancy at T−4h is below 30%, loosen it and release holds. Auto-adjusting pacing and minimums near service is exactly what OpenTable markets.

**Overbooking against predicted no-shows (v2, opt-in, conservative):**
- Expected no-shows in slot `s` = Σ p_noshow(r) × covers(r).
- Allow extra online inventory of `floor(expected_noshows − safety)` covers, only for parties of 2, only when the walk-in fallback (bar seating) exists, and capped at 1 extra booking per slot.
- `p_noshow` comes from §5.6.
- With card guarantees, no-shows fall to about 0.8% ([GCN](https://gcn.com/restaurants-deposits-no-show-reservations/22729)). For a single restaurant using card holds, this feature is probably **not worth the guest-experience risk**. Recommend it last.

**Experiences (v1):**
- An `Experience` has its own schedule, price, capacity and optional dedicated tables. Its covers count toward normal pacing unless they are in a separate area.
- Prepayment goes through the Square Payments API / Web Payments SDK.

---

## 5. Smart host features

### 5.1 Walk-in seating suggestion (MVP)
**What OpenTable does.** Hosts add walk-ins, and auto-assign suggests tables (unverified detail).

**Our design.** Call the same scorer as §1 with `start = now` and the walk-in's party size. Add a **"must be free until"** constraint: `now + turn(p)` must not collide with an upcoming reservation, *or* the overlap must be under a tolerance (e.g. the next booking is in 70 min and the turn is 75 → warn "tight").

The UI shows the top 3 tables with a reason, e.g. "T7 — free until 8:15 (90 min)".

### 5.2 Waitlist quotes from the live floor (v1)
**What OpenTable does.**
- OpenTable says quotes are "based on the tables in your dining room" ([OpenTable UK](https://www.opentable.co.uk/restaurant-solutions/?p=22570)).
- In the tutorial, the host chooses the quoted time and the screen shows the projected seating time ([Docsie](https://www.docsie.io/tutorials/opentable/manage-a-waitlist/)).
- The quote is probably *suggested*, with the host making the final call (unverified).

**Our design: a simulation-based quote.**
```
events = predicted_free_times(seated tables)  ∪  start times of reservations (they consume tables)
queue  = waitlist entries ahead of this party (FIFO, but allow party-size skipping)
simulate forward in 5-min steps:
   when a table/combination that fits this party becomes free and isn't needed by an
   upcoming reservation within turn(p), and all earlier compatible waitlist parties are placed → that's the ETA
quote = round_up_to_5(ETA − now) + host_padding (e.g. +5)
```

- **Predicted free time** comes from §3.2. Tables whose Square check is paid count as free in about 10 min.
- The host can always override the quote.
- Track `quoted` vs. `actual` waits to calibrate the padding (v2).
- When a fitting table actually frees up, **auto-prompt the host**: "T5 free — text Tanaka (party of 2, waiting 18 min)?" Sending the SMS takes one tap. Two-way SMS replies such as "5 min away" show in the thread.

### 5.3 Alerts (MVP / v1)

| Alert | Trigger | Source | Priority |
|---|---|---|---|
| Party late | not arrived at slot + 10 | clock | MVP |
| Likely no-show | slot + 20, no reply to "running late?" SMS | clock + SMS | MVP |
| Table over turn | seated > expected + 10 | clock | MVP |
| Upcoming conflict | a seated table is still occupied 15 min before its next booking | clock + prediction | MVP |
| Check dropped / paid | Square payment completed or order state change | **Square** | v1 |
| Spend threshold | order total ≥ ¥X (OpenTable markets this ([OpenTable](https://www.opentable.com/restaurant-solutions/?p=182560))) | **Square** (needs open-ticket events; see caveat) | v2 |
| VIP / allergy arriving | reservation with VIP or allergy tag within 30 min | CRM | MVP |
| Waitlist party waiting > quote | now > quoted ETA | clock | v1 |

### 5.4 POS-driven status auto-advance (v1, **Square**)
**What OpenTable does.**
- A POS ticket opening on the table sets it to **Seated**.
- POS course names map to Appetizer, Entrée and Dessert. Statuses only move forward.
- When the check is fully paid, the table shows **Paid**. Partial payment does not.
- Sources: [Square help 7878](https://squareup.com/help/us/en/article/7878-opentable-and-square-for-restaurants), [Square seating status 7920](https://squareup.com/help/au/en/article/7920-seating-status-with-square-for-restaurants-and-reservation-integrations), [Lightspeed](https://k-series-support.lightspeedhq.com/hc/en-us/articles/4415733540379-About-the-OpenTable-integration).
- OpenTable relies on a **partner integration** that Square built for Square for Restaurants. Square's *public* API may not expose the same open-ticket and course events.

**What our own Square integration can do (public API):**
- **Webhooks** reach our Debian server through the Cloudflare Tunnel. Expose only `/webhooks/square`, verify the `x-square-hmacsha256-signature`, and keep the admin UI behind Cloudflare Access.
- `payment.created` / `payment.updated` (status COMPLETED) is reliable, so it can drive **Paid**.
- `order.created` / `order.updated` are **conflicting for in-app open tickets**. Forum answers say they may not fire for Square POS or Restaurants app open tickets ([forum](https://developer.squareup.com/forums/t/orders-api-webhook-call-on-orders-from-restaurant-application/6838)). Payloads are thin, so call `RetrieveOrder` for details ([forum](https://developer.squareup.com/forums/t/square-orders-webhooks/26803)).
- **Mapping a check to a table:**
  - Square orders/tickets carry a ticket name or table reference (unverified field availability).
  - The simplest robust approach: hosts name the open ticket with the table label, or match by time window and the table's server.
  - Fallback: the host taps "Paid" manually.
- **Fallback-first design.** Every status can be set manually. Square events only *advance* status, never regress it, and the host can always override.
- **Spend to CRM.** On `payment.completed`, attach `total_money` and the line items to the visit, matched through the reservation ↔ table ↔ time window. Optionally match by Square customer ID or phone, via the Customers API.

**Must test before committing (Square sandbox plus the real device):**
1. Does opening a ticket on Square for Restaurants fire `order.created`?
2. Do course fires produce `order.updated`?
3. Which field carries the table?

### 5.5 Auto-tags
**What OpenTable does.** Pro "automated guest tags" use reservation and POS data (drinks, spend ranges, habits). A host said they are sometimes "off base" ([AOL/Fox](https://www.aol.com/news/restaurant-reservation-platform-opentable-tracks-123036855.html)).

**Our design: transparent rules, not AI.**

| Tag | Rule | Priority |
|---|---|---|
| First visit | visit_count = 0 at booking | MVP |
| Regular | ≥ 4 visits in 6 months | MVP |
| Lapsed | last visit > 90 days ago | MVP |
| No-show risk | ≥ 1 no-show or ≥ 2 late cancels in 12 months | MVP |
| Birthday / anniversary this week | from profile or occasion | MVP |
| Big spender | average spend per cover ≥ restaurant P80 | v1 (**Square**) |
| Wine lover / item affinity | ≥ 3 visits with category X | v2 (**Square**) |

Each auto-tag shows "why" (the rule) and can be removed. A removed tag stays off until the owner turns it back on.

### 5.6 Arrival and no-show prediction (v1)
**What OpenTable does.** Since 2021, restaurants can flag a potential no-show based on a diner's history ([Booking Holdings PR](https://www.bookingholdings.com/press-releases/as-restaurants-recover-from-covid-19-no-shows-are-on-the-rise-opentable-announces-new-tool-that-empowers-restaurateurs-to-flag-negligent-diners/)). OpenTable can also use its network-wide history, which we cannot.

**Our design: a rule-based risk score from 0 to 100.**
```
risk =  40*(guest prior no-show)          + 15*(prior late cancels ≥ 2)
      + 15*(booked > 14 days ahead)       + 10*(no reminder confirmation by T-3h)
      + 10*(first-time guest, online)     + 10*(party ≥ 6 without card guarantee)
      - 30*(card on file / deposit)       - 20*(regular)
```
High risk triggers:
- an extra confirmation SMS
- a card requirement on the *next* booking
- inclusion in overbooking (v2)

Arrival prediction (**v2**): learn each guest's typical lateness from `arrived_at − slot` and show "usually ~10 min late".

---

## 6. Prioritisation summary (single restaurant)

**MVP:**
- Table scorer with predefined combos and hard constraints.
- Feasibility-checked slot generation with static turn times and static pacing.
- Rule engine with: hold release at T−X, same-day cutoff, late alert, assisted no-show (host confirms), over-turn alert, upcoming-conflict alert.
- Walk-in suggestions.
- Turn countdown.
- Rule-based tags.
- VIP / allergy arrival alerts.

**v1:**
- Full-shift re-optimiser and lazy assignment.
- Loosening minimums near service.
- Pacing rules by occupancy.
- Slot shaping / min-turn targets.
- Learned turn-time *suggestions* (Square-aided).
- Simulation waitlist quotes and auto "table ready" prompt.
- Square webhook: Paid → table free soon; spend to CRM.
- Auto-cancel unconfirmed (opt-in).
- Auto no-show (opt-in).
- No-show risk score.
- Experiences with Square prepayment.

**v2:**
- Adjacency-suggested combos.
- ML turn-time model with guard-rails.
- Conservative overbooking.
- Course-level statuses and spend-threshold alerts (if Square open-ticket events prove available).
- Item-affinity tags.
- Per-guest arrival prediction.
- Quote calibration.

**Square-dependent items:**
- Paid / check-dropped status.
- Course statuses.
- Learned turn times (better with Square; reservation timestamps work without it).
- Spend tags and spend alerts.
- Live-floor waitlist accuracy (better with Square).
- Experiences / deposits (if Square is also the payment processor).

### Infrastructure notes for the Debian / Cloudflare Tunnel setup (inferred design guidance, not research)
- **Single writer for availability.** Booking creation must be serialised, for example a Postgres transaction with `SELECT … FOR UPDATE` on the shift/slot row, or an advisory lock per date. This prevents two online guests getting the last table at the same time.
- **Real-time host sync.** Use WebSocket or SSE from the server through the tunnel. Cloudflare Tunnel supports WebSockets. iPads at the host stand on the LAN can connect directly.
- **Expose only what is needed.** The public booking pages and `/webhooks/square` go through the tunnel. The host and admin UI is LAN-only or behind Cloudflare Access.
- **Plan for downtime.** If the server is down, online booking stops. Offer a static "call us" fallback page on Cloudflare and keep nightly off-site backups.
- **Timezone and clock correctness.** The whole §3 engine depends on this: NTP on, timezone set, and a DST-safe schedule if the restaurant's zone has DST.

---

## 7. Sources

**OpenTable**
- https://www.opentable.ca/restaurant-solutions/en/?p=74840 (table management, automated assignments)
- https://www.opentable.com/restaurant-solutions/?p=117140
- https://restaurant.opentable.ie/?p=73284 (Feature Drop Oct 2023, Smart Assign)
- https://www.opentable.co.uk/restaurant-solutions/?p=81582
- https://www.opentable.com.au/restaurant-solutions/?p=75244
- https://www.opentable.com/restaurant-solutions/?p=180210 (Table Automations, holds auto-release, turn times within shift)
- https://www.opentable.com/blog/?p=152599 (Aug 26 2026 suite, Turn Times & Availability Insights)
- https://www.opentable.com.au/restaurant-solutions/?p=74158 (automated pacing triggers)
- https://www.opentable.com.au/restaurant-solutions/?p=89902
- https://www.opentable.com/restaurant-solutions/?p=178104 (automatic spacing)
- https://www.opentable.com/restaurant-solutions/?p=180465 (max party size case)
- https://www.opentable.com/restaurant-solutions/?p=182560 (spend alerts)
- https://press.opentable.com/news-releases/news-release-details/opentable-releases-new-features-help-restaurants-maximize-table (2019 flexible turn controls)
- https://www.prnewswire.com/news-releases/opentable-releases-new-features-to-help-restaurants-maximize-table-availability-300947901
- https://www.restaurantdive.com/news/opentable-looks-to-improve-table-turnover-time-with-new-features/566303/
- https://www.fsrmagazine.com/forward/node/234074
- https://opentable.co.uk/blog/?p=10133 (Seating Options)
- https://www.opentable.com/blog/dining-areas/
- https://opentable.co.uk/blog/?p=15020 (Availability Alerts)
- https://www.opentable.co.uk/restaurant-solutions/?p=22570 (waitlist)
- https://www.docsie.io/tutorials/opentable/manage-a-waitlist/
- https://www.opentable.com/c/?p=18768 (terms)
- https://www.bookingholdings.com/press-releases/as-restaurants-recover-from-covid-19-no-shows-are-on-the-rise-opentable-announces-new-tool-that-empowers-restaurateurs-to-flag-negligent-diners/
- https://www.aol.com/news/restaurant-reservation-platform-opentable-tracks-123036855.html
- https://completeaitraining.com/news/opentable-launches-largest-feature-suite-to-date-with-ai.md (third-party, unconfirmed "Smart Availability")

**Square**
- https://squareup.com/help/us/en/article/7878-opentable-and-square-for-restaurants
- https://squareup.com/help/au/en/article/7920-seating-status-with-square-for-restaurants-and-reservation-integrations
- https://developer.squareup.com/reference/square/orders-api/webhooks/order.updated
- https://developer.squareup.com/forums/t/orders-api-webhook-call-on-orders-from-restaurant-application/6838
- https://developer.squareup.com/forums/t/square-orders-webhooks/26803

**Peer TMS documentation (for assignment and combination mechanics)**
- https://tock.zendesk.com/hc/en-us/articles/16885642433172
- https://knowledge.aleno.me/en/kb/automatic-table-assignment-shift-specific-settings
- https://knowledge.aleno.me/en/kb/automatic-table-assignment-customer-tags-and-shift-capacity
- https://knowledge.aleno.me/en/kb/automatische-tischzuteilung-reservierungen-automatisch-verschieben
- https://resos.com/support/how-to-set-up-the-table-assignment-strategy/
- https://libroreserve.zendesk.com/hc/en-us/articles/47402052589979-How-to-Configure-Table-Priorities
- https://libroreserve.zendesk.com/hc/en-us/articles/32064244745755
- https://getwisely.zendesk.com/hc/en-us/articles/5026226736155
- https://help.oddle.me/en/articles/8914838-how-do-i-set-up-table-combinations
- https://sevenrooms.com/platform/table-management/
- https://sevenrooms.com/blog/restaurant-waitlist-hospitality-guide/
- https://k-series-support.lightspeedhq.com/hc/en-us/articles/4415733540379-About-the-OpenTable-integration

**Other**
- https://sfstandard.com/2026/10/28/off-menu-restaurant-no-shows-san-francisco/
- https://gcn.com/restaurants-deposits-no-show-reservations/22729
