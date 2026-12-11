import { describe, expect, it } from "vitest";
import { zonedToUtc } from "@/lib/domain/time";
import type { Alert, RuleEffect } from "@/lib/domain/types";
import { buildSnapshot } from "@/lib/server/queries";
import * as cmd from "@/lib/server/commands";
import type { Store } from "@/lib/server/store";
import {
  DAY,
  REAL_NOW,
  addBooking,
  addHold,
  addVisit,
  addWaiting,
  at,
  emptyState,
  makeConfig,
  makeStore,
  testLocation,
} from "@/lib/server/testkit";
import { alertKeys, evaluateRules } from "./rules";
import { liveAlertText, ruleHint, sortAlerts, walkedAway } from "./text";
import type { RuleInput } from "./types";

const LOC = "loc_demo";

/** Move the store's demo clock to a local time today (location zone). */
function setClock(s: Store, time: string, date = DAY): void {
  s.clock.offsetMs = Date.parse(at(time, date)) - REAL_NOW;
}
function input(s: Store): RuleInput {
  const snap = buildSnapshot(s, LOC);
  return { ...snap, now: snap.clock.now };
}
/** One server tick: evaluate + apply. */
function tick(s: Store): RuleEffect[] {
  const effects = evaluateRules(input(s));
  cmd.applyRuleEffects(s, LOC, effects);
  return effects;
}
const raises = (effects: RuleEffect[]) =>
  effects.filter((e): e is Extract<RuleEffect, { type: "raise_alert" }> => e.type === "raise_alert").map((e) => e.alert);
const resolves = (effects: RuleEffect[]) =>
  effects.filter((e): e is Extract<RuleEffect, { type: "resolve_alert" }> => e.type === "resolve_alert").map((e) => e.key);
const alertByKey = (s: Store, key: string): Alert | undefined => s.alerts.find((a) => a.key === key);

describe("seed timeline (default rules, New York)", () => {
  it("at 5:39 PM (one minute before the first time rule) only the smart-waitlist card fires", () => {
    const s = makeStore();
    setClock(s, "17:39");
    const effects = evaluateRules(input(s));
    expect(raises(effects).map((a) => [a.kind, a.title])).toEqual([["waitlist_fit", "T6 fits Harper (2). Notify?"]]);
    expect(effects).toHaveLength(1);
  });

  it("(c) late arrival at start + 10 min, with a running-late SMS for a consenting guest", () => {
    const s = makeStore();
    setClock(s, "17:40");
    const effects = tick(s);
    const late = raises(effects).find((a) => a.key === alertKeys.late("res_4"));
    expect(late).toMatchObject({ kind: "late_arrival", severity: "warning", reservationId: "res_4", tableId: "tbl_t4" });
    expect(late?.title).toBe("Clark · 2 · 10 min late");
    expect(late?.body).toBe("Party of 2 · T4 · 5:30 PM. No-show option at 5:50 PM.");
    const msg = effects.find((e) => e.type === "queue_message");
    expect(msg).toMatchObject({ type: "queue_message", key: "running_late_check:res_4" });
    const out = s.outbox.at(-1)!;
    expect(out).toMatchObject({ kind: "running_late_check", channel: "sms", status: "mock_sent", reservationId: "res_4" });
    expect(out.body).toContain("/r/");
  });

  it("no running-late SMS without consent", () => {
    const s = makeStore();
    const r = s.reservations.find((x) => x.id === "res_4")!;
    r.smsConsent = false;
    setClock(s, "17:40");
    const effects = tick(s);
    expect(raises(effects).some((a) => a.kind === "late_arrival")).toBe(true);
    expect(effects.some((e) => e.type === "queue_message")).toBe(false);
  });

  it("(d) no-show prompt at +20 replaces the late card; never at +19", () => {
    const s = makeStore();
    setClock(s, "17:40");
    tick(s);
    setClock(s, "17:49");
    expect(raises(tick(s)).some((a) => a.kind === "no_show_prompt")).toBe(false);
    setClock(s, "17:50");
    const effects = tick(s);
    const ns = raises(effects).find((a) => a.kind === "no_show_prompt");
    expect(ns).toMatchObject({ key: "no_show_prompt:res_4", severity: "critical" });
    expect(ns?.title).toBe("Clark · 2 · 20 min late. No-show?");
    expect(resolves(effects)).toContain("late_arrival:res_4");
    expect(alertByKey(s, "late_arrival:res_4")?.status).toBe("resolved");
    // The engine never marks the no-show itself.
    expect(s.reservations.find((r) => r.id === "res_4")?.status).toBe("confirmed");
  });

  it("a big jump straight past the grace raises only the no-show prompt (no late card)", () => {
    const s = makeStore();
    setClock(s, "17:55");
    const effects = tick(s);
    expect(raises(effects).some((a) => a.key === "late_arrival:res_4")).toBe(false);
    expect(raises(effects).some((a) => a.key === "no_show_prompt:res_4")).toBe(true);
    expect(effects.some((e) => e.type === "queue_message")).toBe(false);
  });

  it("(e) over turn at expectedEnd + 10 (P1 ends 5:35 -> 5:45), info when nothing needs P1", () => {
    const s = makeStore();
    setClock(s, "17:44");
    expect(raises(tick(s)).some((a) => a.kind === "over_turn")).toBe(false);
    setClock(s, "17:45");
    const ot = raises(tick(s)).find((a) => a.kind === "over_turn");
    expect(ot).toMatchObject({ key: alertKeys.overTurn("vis_3"), severity: "info", visitId: "vis_3", tableId: "tbl_p1" });
    expect(ot?.title).toBe("P1 · 10 min over · nothing waiting");
  });

  it("(e) over turn is a warning when a booking needs the table within the look-ahead", () => {
    const s = makeStore();
    setClock(s, "17:45");
    const inp = input(s);
    addBooking(inp, { tables: ["P1"], start: at("18:15"), minutes: 120, locationId: LOC });
    const ot = raises(evaluateRules(inp)).find((a) => a.kind === "over_turn");
    expect(ot).toMatchObject({ key: alertKeys.overTurnNeeded("vis_3"), severity: "warning" });
    expect(ot?.title).toBe("P1 · 10 min over · Party of 2 (2) due 6:15");
  });

  it("(e) a booking just outside the look-ahead keeps it info", () => {
    const s = makeStore();
    setClock(s, "17:45");
    const inp = input(s);
    addBooking(inp, { tables: ["P1"], start: at("18:16"), minutes: 120, locationId: LOC });
    expect(raises(evaluateRules(inp)).find((a) => a.kind === "over_turn")?.severity).toBe("info");
  });

  it("(e) a waitlist party that fits only the over-turn table makes it a warning", () => {
    const s = makeStore();
    setClock(s, "17:45");
    const inp = input(s);
    // Party of 1: fits P1 (1-2) but none of the open tables (T6/T7 min 2, T8 min 4).
    // Move the P2 hold to 7:00 so P2 can't take a 2 h turn either (held, not open).
    inp.holds.find((h) => h.id === "hold_1")!.startsAt = at("19:00");
    const w = addWaiting(inp, { party: 1, joinedAt: at("17:30") });
    w.locationId = LOC;
    w.name = "Ito";
    const ot = raises(evaluateRules(inp)).find((a) => a.kind === "over_turn");
    expect(ot?.severity).toBe("warning");
    expect(ot?.title).toBe("P1 · 10 min over · Ito (1) waiting for it");
  });

  it("(e) extend lets the over-turn alert fire again later", () => {
    const s = makeStore();
    setClock(s, "17:45");
    tick(s);
    cmd.visitAction(s, "vis_3", { action: "extend", minutes: 15 }); // ends 18:00
    expect(s.alerts.some((a) => a.kind === "over_turn")).toBe(false);
    setClock(s, "18:09");
    expect(raises(tick(s)).some((a) => a.kind === "over_turn")).toBe(false);
    setClock(s, "18:10");
    expect(raises(tick(s)).some((a) => a.kind === "over_turn")).toBe(true);
  });

  it("(g) waitlist no response at notified + 10 (Quinn notified 5:37 -> 5:47)", () => {
    const s = makeStore();
    setClock(s, "17:46");
    expect(raises(tick(s)).some((a) => a.kind === "waitlist_no_response")).toBe(false);
    setClock(s, "17:47");
    const w = raises(tick(s)).find((a) => a.kind === "waitlist_no_response");
    expect(w).toMatchObject({ key: "waitlist_no_response:wl_1", severity: "warning", waitlistEntryId: "wl_1" });
    expect(w?.title).toBe("Quinn · 2 · no reply 10 min");
  });

  it("(a) P2 hold releases at 6:00 PM (2 h before 8:00 PM), not at 5:59", () => {
    const s = makeStore();
    setClock(s, "17:59");
    expect(tick(s).some((e) => e.type === "release_hold")).toBe(false);
    setClock(s, "18:00");
    const effects = tick(s);
    expect(effects).toContainEqual({ type: "release_hold", holdId: "hold_1" });
    const a = raises(effects).find((x) => x.kind === "hold_released");
    expect(a).toMatchObject({ severity: "info", tableId: "tbl_p2" });
    expect(a?.title).toBe("P2 released for online booking");
    expect(s.holds.find((h) => h.id === "hold_1")).toMatchObject({ releasedBy: "system" });
  });

  it("(a) a hold whose table is already booked inside the window is kept", () => {
    const s = makeStore();
    setClock(s, "18:00");
    const inp = input(s);
    addBooking(inp, { tables: ["P2"], start: at("20:30"), minutes: 120, locationId: LOC });
    expect(evaluateRules(inp).some((e) => e.type === "release_hold")).toBe(false);
  });

  it("(a) the hold_released info alert resolves once the hold window is over", () => {
    const s = makeStore();
    setClock(s, "18:00");
    tick(s);
    setClock(s, "22:59");
    expect(resolves(tick(s))).not.toContain("hold_released:hold_1");
    setClock(s, "23:00");
    expect(resolves(tick(s))).toContain("hold_released:hold_1");
  });

  it("ticking twice changes nothing the second time (every minute 5:30 PM - 9:30 PM)", () => {
    const s = makeStore();
    for (let m = 17 * 60 + 30; m <= 21 * 60 + 30; m += 1) {
      setClock(s, `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
      tick(s);
      const again = evaluateRules(input(s));
      expect(again).toEqual([]);
      const version = s.version;
      expect(cmd.applyRuleEffects(s, LOC, again).applied).toBe(0);
      expect(s.version).toBe(version);
    }
    // Server-side dedupe also holds if a client replays an old batch.
    setClock(s, "17:40", DAY);
  });

  it("replaying the same effects to the server applies nothing new", () => {
    const s = makeStore();
    setClock(s, "17:50");
    const effects = evaluateRules(input(s));
    expect(cmd.applyRuleEffects(s, LOC, effects).applied).toBeGreaterThan(0);
    const r = cmd.applyRuleEffects(s, LOC, effects);
    expect(r.applied).toBe(0);
  });
});

describe("auto-resolve", () => {
  it("late resolves when the party arrives (engine path, without the server's own resolve)", () => {
    const s = makeStore();
    setClock(s, "17:40");
    tick(s);
    const inp = input(s);
    inp.reservations = inp.reservations.map((r) => (r.id === "res_4" ? { ...r, status: "arrived" } : r));
    expect(resolves(evaluateRules(inp))).toEqual(["late_arrival:res_4"]);
  });

  it("no-show prompt resolves when the booking is cancelled", () => {
    const s = makeStore();
    setClock(s, "17:50");
    tick(s);
    const inp = input(s);
    inp.reservations = inp.reservations.map((r) => (r.id === "res_4" ? { ...r, status: "cancelled" } : r));
    expect(resolves(evaluateRules(inp))).toContain("no_show_prompt:res_4");
  });

  it("over turn resolves when the table is cleared; the server resolves it on finish too", () => {
    const s = makeStore();
    setClock(s, "17:45");
    tick(s);
    const inp = input(s);
    inp.visits = inp.visits.map((v) => (v.id === "vis_3" ? { ...v, status: "finished" } : v));
    expect(resolves(evaluateRules(inp))).toContain(alertKeys.overTurn("vis_3"));
    cmd.visitAction(s, "vis_3", { action: "finish" });
    expect(alertByKey(s, alertKeys.overTurn("vis_3"))?.status).toBe("resolved");
    // Nothing else to do, except that the freed P1 now fits a waiting party (smart waitlist).
    expect(evaluateRules(input(s)).filter((e) => !(e.type === "raise_alert" && e.alert.kind === "waitlist_fit"))).toEqual([]);
  });

  it("waitlist alert resolves when the party is seated", () => {
    const s = makeStore();
    setClock(s, "17:47");
    tick(s);
    const inp = input(s);
    inp.waitlist = inp.waitlist.map((w) => (w.id === "wl_1" ? { ...w, status: "seated" } : w));
    expect(resolves(evaluateRules(inp))).toContain("waitlist_no_response:wl_1");
  });

  it("a dismissed alert never comes back", () => {
    const s = makeStore();
    setClock(s, "17:50");
    tick(s);
    const ns = alertByKey(s, "no_show_prompt:res_4")!;
    cmd.alertAction(s, ns.id, { action: "dismiss" });
    setClock(s, "17:55");
    const effects = tick(s);
    expect(raises(effects).some((a) => a.reservationId === "res_4")).toBe(false);
    expect(alertByKey(s, "no_show_prompt:res_4")?.status).toBe("dismissed");
  });
});

describe("(f) upcoming conflict", () => {
  /** A walk-in seated "anyway" on T1 until 7:40 PM; Brown (res_5) is booked on T1 at 6:00 PM. */
  function withShortWalkIn(s: Store): RuleInput {
    const inp = input(s);
    const v = addVisit(inp, { tables: ["T1"], seatedAt: at("17:20"), expectedEndAt: at("19:20") });
    v.locationId = LOC;
    v.name = "Walk-in";
    return inp;
  }

  it("fires when the booking comes inside the look-ahead (30 min), not one minute before", () => {
    const s = makeStore();
    setClock(s, "17:29");
    expect(raises(evaluateRules(withShortWalkIn(s))).some((a) => a.kind === "upcoming_conflict")).toBe(false);
    setClock(s, "17:30");
    const c = raises(evaluateRules(withShortWalkIn(s))).find((a) => a.kind === "upcoming_conflict");
    expect(c).toMatchObject({ key: "upcoming_conflict:res_5", severity: "warning", reservationId: "res_5", tableId: "tbl_t1" });
    expect(c?.title).toBe("T1 still seated · Brown (2) due 6:00");
  });

  it("names VIPs", () => {
    const s = makeStore();
    setClock(s, "19:00");
    const inp = input(s);
    const v = addVisit(inp, { tables: ["T2"], seatedAt: at("18:40"), expectedEndAt: at("20:40") });
    v.locationId = LOC;
    v.name = "Walk-in";
    const c = raises(evaluateRules(inp)).find((a) => a.key === "upcoming_conflict:res_8");
    expect(c?.title).toContain("Martin (VIP · 2) due 7:30");
  });

  it("an over-time party before the booking is left to the over-turn alert (no duplicate card)", () => {
    const s = makeStore();
    setClock(s, "17:45");
    const inp = input(s);
    addBooking(inp, { tables: ["P1"], start: at("18:00"), minutes: 120, locationId: LOC });
    const effects = raises(evaluateRules(inp));
    expect(effects.some((a) => a.kind === "upcoming_conflict")).toBe(false);
    expect(effects.find((a) => a.kind === "over_turn")?.severity).toBe("warning");
  });

  it("resolves when the walk-in leaves", () => {
    const s = makeStore();
    setClock(s, "17:40");
    const inp = withShortWalkIn(s);
    const e1 = evaluateRules(inp);
    cmd.applyRuleEffects(s, LOC, e1);
    const after = input(s); // store has no such visit: the table is free again
    expect(resolves(evaluateRules(after))).toContain("upcoming_conflict:res_5");
  });
});

describe("non-default thresholds", () => {
  it("uses config.bookingRules for every threshold", () => {
    const s = makeStore();
    const rules = s.bookingRules.find((b) => b.locationId === LOC)!;
    Object.assign(rules, { lateAlertMin: 5, noShowGraceMin: 15, overTurnAlertMin: 0, waitlistNotifyGraceMin: 3, holdReleaseMin: 180 });
    setClock(s, "17:34");
    const early = raises(tick(s));
    expect(early.some((a) => a.key === "late_arrival:res_4")).toBe(false);
    setClock(s, "17:35");
    const effects = tick(s);
    const keys = raises(effects).map((a) => a.key);
    expect(keys).toContain("late_arrival:res_4"); // 5 min
    expect(keys).toContain(alertKeys.overTurn("vis_3")); // +0
    setClock(s, "17:40");
    expect(raises(tick(s)).map((a) => a.key)).toContain("waitlist_no_response:wl_1"); // 5:37 + 3
    setClock(s, "17:45");
    expect(raises(tick(s)).map((a) => a.key)).toContain("no_show_prompt:res_4"); // 15 min
    // 8:00 PM - 3 h = 5:00 PM: the hold has released already.
    expect(s.holds.find((h) => h.id === "hold_1")?.releasedAt).not.toBeNull();
    expect(ruleHint("late_arrival", rules)).toBe("Late after 5 min · Admin › Booking rules");
    expect(ruleHint("hold_released", rules)).toBe("Released 3 h before the hold · Admin › Booking rules");
  });
});

describe("another time zone (Asia/Tokyo)", () => {
  const TZ = "Asia/Tokyo";
  const tokyo = (time: string) => zonedToUtc(DAY, time, TZ);

  it("evaluates and words everything in the location zone", () => {
    const cfg = makeConfig(undefined, testLocation({ timeZone: TZ }));
    const state = emptyState();
    addBooking(state, { tables: ["T3"], start: tokyo("18:00"), minutes: 120 });
    addVisit(state, { tables: ["T6"], seatedAt: tokyo("16:00"), expectedEndAt: tokyo("18:00") });
    addHold(state, { table: "T8", start: tokyo("20:10"), end: tokyo("22:00") }); // releases 6:10 PM
    const base = { ...state, config: cfg, alerts: [] as Alert[] };

    expect(evaluateRules({ ...base, now: tokyo("18:09") }).filter((e) => e.type === "raise_alert")).toEqual([]);
    const at1810 = raises(evaluateRules({ ...base, now: tokyo("18:10") }));
    const late = at1810.find((a) => a.kind === "late_arrival");
    expect(late?.title).toBe("Party of 2 · 10 min late");
    expect(late?.body).toBe("Party of 2 · T3 · 6:00 PM. No-show option at 6:20 PM.");
    expect(at1810.find((a) => a.kind === "over_turn")?.title).toBe("T6 · 10 min over · nothing waiting");
    expect(at1810.find((a) => a.kind === "hold_released")?.title).toBe("T8 released for online booking");
  });
});

describe("text helpers", () => {
  it("live text keeps minute counts current; sort is critical > warning > info then soonest", () => {
    const s = makeStore();
    setClock(s, "17:50");
    tick(s); // no-show res_4 (critical), over-turn P1 (info), waitlist wl_1 (warning)
    setClock(s, "17:52");
    const inp = input(s);
    const ns = alertByKey(s, "no_show_prompt:res_4")!;
    expect(liveAlertText(ns, inp, inp.now).title).toBe("Clark · 2 · 22 min late. No-show?");
    const active = s.alerts.filter((a) => a.status === "active");
    const order = sortAlerts(active, inp, inp.now).map((a) => a.kind);
    expect(order[0]).toBe("no_show_prompt");
    expect(order.at(-1)).toBe("over_turn");
  });
});

describe("one alert per problem (A1)", () => {
  /** Reyes (5) is booked on T5 + T6 at 8:00. Kim sits on T5 until 7:50; a walk-in sits on T6 until 7:50. */
  function reyesBlocked(s: Store): RuleInput {
    const inp = input(s);
    const v = addVisit(inp, { tables: ["T6"], seatedAt: at("17:50"), expectedEndAt: at("19:50") });
    v.locationId = LOC;
    v.name = "Walk-in";
    return inp;
  }

  it("a conflict on a combined booking is one card and replaces the over-turn cards of its tables", () => {
    const s = makeStore();
    setClock(s, "20:00");
    const effects = raises(evaluateRules(reyesBlocked(s)));
    const forReyes = effects.filter((a) => a.reservationId === "res_9" || ["tbl_t5", "tbl_t6"].includes(a.tableId ?? ""));
    expect(forReyes.map((a) => a.kind)).toEqual(["upcoming_conflict"]);
    expect(forReyes[0].title).toBe("T5 + T6 still seated · Reyes (5) was due 8:00");
  });

  it("once the guest is late, the late card replaces the conflict and says the table is still taken", () => {
    const s = makeStore();
    setClock(s, "20:10");
    const effects = raises(evaluateRules(reyesBlocked(s)));
    const forReyes = effects.filter((a) => a.reservationId === "res_9" || ["tbl_t5", "tbl_t6"].includes(a.tableId ?? ""));
    expect(forReyes.map((a) => a.kind)).toEqual(["late_arrival"]);
    expect(forReyes[0].title).toBe("Reyes · 5 · 10 min late");
    expect(forReyes[0].body).toContain("T5 + T6 is still seated");
  });
});

describe("heads-ups (H9, A3, W5)", () => {
  it("arrived but not seated for 10 min: 'Nguyen · 2 · waiting 10 min. T3 is ready.' (not at 9 min)", () => {
    const s = makeStore();
    setClock(s, "17:47"); // Nguyen arrived 5:38
    expect(raises(evaluateRules(input(s))).some((a) => a.kind === "guest_waiting")).toBe(false);
    setClock(s, "17:48");
    const w = raises(evaluateRules(input(s))).find((a) => a.kind === "guest_waiting");
    expect(w).toMatchObject({ key: "guest_waiting:res_3", severity: "warning", reservationId: "res_3", tableId: "tbl_t3" });
    expect(w?.title).toBe("Nguyen · 2 · waiting 10 min. T3 is ready.");
  });

  it("the waiting threshold is a booking rule", () => {
    const s = makeStore();
    setClock(s, "17:43");
    const inp = input(s);
    inp.config = { ...inp.config, bookingRules: { ...inp.config.bookingRules, arrivedWaitAlertMin: 5 } };
    expect(raises(evaluateRules(inp)).some((a) => a.kind === "guest_waiting")).toBe(true);
    expect(ruleHint("guest_waiting", inp.config.bookingRules)).toBe("Waiting after 5 min · Admin › Booking rules");
  });

  it("allergy and VIP heads-up 30 min before, replaced by the late card", () => {
    const s = makeStore();
    setClock(s, "17:59");
    expect(raises(evaluateRules(input(s))).some((a) => a.key === "heads_up:res_6")).toBe(false);
    setClock(s, "18:00");
    tick(s);
    const lopez = alertByKey(s, "heads_up:res_6");
    expect(lopez).toMatchObject({ kind: "heads_up", severity: "warning", status: "active" });
    expect(lopez?.title).toBe("Lopez · 4 · 6:30 · shellfish allergy");
    setClock(s, "18:40");
    const late = tick(s);
    expect(resolves(late)).toContain("heads_up:res_6");
    expect(raises(late).some((a) => a.key === "late_arrival:res_6")).toBe(true);

    setClock(s, "19:00");
    const martin = raises(evaluateRules(input(s))).find((a) => a.key === "heads_up:res_8");
    expect(martin?.title).toBe("Martin · VIP · 2 · 7:30");
  });

  it("smart waitlist: a free table for the full turn raises 'T fits Name (n). Notify?' once per table", () => {
    const s = makeStore();
    setClock(s, "17:40");
    tick(s);
    const fit = s.alerts.find((a) => a.kind === "waitlist_fit" && a.status === "active");
    // P2 is spoken for by Quinn (notified, on the way), as on the waitlist rows.
    expect(fit).toMatchObject({ waitlistEntryId: "wl_2", tableId: "tbl_t6", title: "T6 fits Harper (2). Notify?" });
    // Diaz family (4) gets nothing: no 4-top is free for 2 h 30 now.
    expect(s.alerts.some((a) => a.kind === "waitlist_fit" && a.waitlistEntryId === "wl_3")).toBe(false);
    cmd.waitlistAction(s, "wl_2", { action: "notify" });
    expect(resolves(evaluateRules(input(s)))).toContain(fit!.key);
  });

  it("a notified guest past twice the reply window reads as walked away", () => {
    const s = makeStore();
    setClock(s, "17:57"); // Quinn notified 5:37, reply window 10 min
    const inp = input(s);
    const quinn = inp.waitlist.find((w) => w.id === "wl_1")!;
    expect(walkedAway(inp, quinn, inp.now)).toBe(true);
    setClock(s, "17:56");
    const inp2 = input(s);
    expect(walkedAway(inp2, inp2.waitlist.find((w) => w.id === "wl_1")!, inp2.now)).toBe(false);
  });
});
