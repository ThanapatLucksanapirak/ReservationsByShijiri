BINDING FOR feat-guest AND guest pages: follow docs/design/guest-flow.md (copy is final unless Boss changes it)

# design-guest report

**Deliverables**
- `docs/design/guest-flow.md`: brief, flow map, screen specs (phone 390 first, tablet/desktop behaviour) for `/book` (Where, When, Details, Reserve, Confirmation), `/r/[token]` (manage, change, cancel with late-cancel warning, all reservation states) and `/w/[token]` (waitlist: waiting, table ready, seated, left variants, not found, reconnecting). Every state, focus order, screen-reader announcements, touch targets, all final UI copy, policy and consent wording (none / card hold / deposit), SMS + email templates, Do/Don't, prioritised feature ideas, contract gaps.
- Comp: `docs/design/comps/guest-times.html` (Step 2 "Plan your evening", uses `docs/design/tokens.css`; `?state=full`, `?theme=dark`) + screenshots `guest-times-390.png`, `guest-times-full-390.png`, `guest-times-dark-390.png`. Checked at 390 and 820 px, light and dark, no horizontal overflow.

**Key decisions**
- 4 steps: Where (skipped with one location) → When (party + date strip + time chips on one screen) → Details → Reserve (summary, policy, unchecked agreement, MOCK "Use test card •••• 1111", button) → Confirmation "Your table is set for {Friday}, {Aiko}."
- Policy amounts totalled for the party and the free-cancel deadline shown as a real date/time everywhere. Reminder recommended at cancel window + 4 h (before the fee kicks in).
- No urgency patterns, no auto-advance, no disabled primary buttons, no card-number input. Allergies structured (checkbox tiles) and serialised into the single `dietary` string in a fixed format.
- Tokens referenced by DESIGN.md role names (aligned after DESIGN.md landed).

**Needs Boss / core-domain (see guest-flow.md §9)**
1. Public confirm endpoint for the reminder's "I'll be there" (else hide).
2. Waitlist "on my way" endpoint + field (else hide the button).
3. `marketingConsent` field (else do not render the marketing checkbox).
4. Store the §3 Step 4 policy wording as `policyText` per version, with party total + free-until date filled server-side.
5. `PublicWaitlistStatus` needs `leftReason`, `notifiedAt`, grace minutes; `PublicReservation` needs `freeCancelUntil`, `cancelWindowHours`, payment kind/amounts.
6. Owner to confirm (inferred): "we will charge" vs "may charge"; reminder timing; party-size change into a deposit rule goes to phone.

**Note for design-system:** on plain `--bg` in dark mode, `--bg-grouped` equals `--bg`, so inset groups vanish; the comp uses `--bg-elevated` for inset groups in dark. Consider an `--inset` role.

Impeccable shape run without an owner interview (no answer mechanism); assumptions are marked "(inferred)" in the spec.
