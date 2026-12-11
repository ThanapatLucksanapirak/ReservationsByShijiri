/**
 * Table assignment: candidate search + scoring (research 10 sections 1-2).
 * PURE. Lower score is better.
 */
import { buildBusy, firstConflict, nextBusyStart, previousBusyEnd, type BusyMap } from "./busy";
import { MINUTE_MS, formatTime, ms } from "./time";
import type {
  EngineState,
  ID,
  ISODateTime,
  LocationConfig,
  ReservationSource,
  ScoreBreakdown,
  Table,
  TableCandidate,
  TurnTimeRule,
} from "./types";

export const SCORE_WEIGHTS = {
  /** per wasted seat */
  waste: 10,
  /** per extra table in a combination */
  combo: 25,
  /** per priority rank */
  priority: 1,
  /** per oversize seat when table max >= 6 and party <= 4 */
  bigKeep: 8,
  /** per dead minute (capped) */
  fragmentation: 1,
  fragmentationCap: 120,
  /** preferred area mismatch */
  area: 15,
} as const;

/** Turn time for a party size. Falls back to the nearest rule, then 120 min. */
export function turnMinutes(rules: readonly TurnTimeRule[], partySize: number): number {
  if (rules.length === 0) return 120;
  const hit = rules.find((r) => partySize >= r.minParty && partySize <= r.maxParty);
  if (hit) return hit.minutes;
  const sorted = [...rules].sort((a, b) => a.minParty - b.minParty);
  if (partySize < sorted[0].minParty) return sorted[0].minutes;
  // Above every rule (or in a gap): use the largest rule at or below the party size.
  let best = sorted[0];
  for (const r of sorted) if (r.minParty <= partySize) best = r;
  return best.minutes;
}

/** A seatable unit: one table or one predefined combination. */
export interface SeatingUnit {
  tableIds: ID[];
  combinationId: ID | null;
  label: string;
  minSeats: number;
  maxSeats: number;
  priority: number;
  areaIds: ID[];
  onlineBookable: boolean;
}

export function tableLabelOf(cfg: LocationConfig, tableIds: readonly ID[]): string {
  const byId = new Map(cfg.tables.map((t) => [t.id, t] as const));
  const names = tableIds.map((id) => byId.get(id)?.name ?? "?");
  return names.length ? names.join(" + ") : "No table";
}

/** All active single tables and active combinations (whose members are all active). */
export function seatingUnits(cfg: LocationConfig): SeatingUnit[] {
  const byId = new Map<ID, Table>(cfg.tables.map((t) => [t.id, t] as const));
  const units: SeatingUnit[] = [];
  for (const t of cfg.tables) {
    if (!t.active) continue;
    units.push({
      tableIds: [t.id],
      combinationId: null,
      label: t.name,
      minSeats: t.minSeats,
      maxSeats: t.maxSeats,
      priority: t.priority,
      areaIds: [t.areaId],
      onlineBookable: t.onlineBookable,
    });
  }
  for (const c of cfg.combinations) {
    if (!c.active || c.tableIds.length < 2) continue;
    const members = c.tableIds.map((id) => byId.get(id));
    if (members.some((m) => !m || !m.active)) continue;
    units.push({
      tableIds: [...c.tableIds],
      combinationId: c.id,
      label: tableLabelOf(cfg, c.tableIds),
      minSeats: c.minSeats,
      maxSeats: c.maxSeats,
      priority: c.priority,
      areaIds: [...new Set(members.map((m) => (m as Table).areaId))],
      onlineBookable: c.onlineBookable,
    });
  }
  return units;
}

/** Units that can take this party size from this booking source. */
export function fittingUnits(cfg: LocationConfig, partySize: number, source: ReservationSource): SeatingUnit[] {
  return seatingUnits(cfg).filter(
    (u) => partySize >= u.minSeats && partySize <= u.maxSeats && (source !== "online" || u.onlineBookable),
  );
}

export interface ScoreInput {
  partySize: number;
  /** epoch ms */
  start: number;
  /** epoch ms, end of the turn including buffer */
  end: number;
  preferredAreaId?: ID | null;
}

/** Dead minutes created around [start, end) on the unit's tables. */
function deadMinutes(unit: SeatingUnit, input: ScoreInput, busy: BusyMap, minTurnMin: number): number {
  let dead = 0;
  for (const tableId of unit.tableIds) {
    const prevEnd = previousBusyEnd(busy, tableId, input.start);
    if (prevEnd !== null) {
      const gap = (input.start - prevEnd) / MINUTE_MS;
      if (gap > 0 && gap < minTurnMin) dead += gap;
    }
    const nextStart = nextBusyStart(busy, [tableId], input.end - 1);
    if (nextStart !== null) {
      const gap = (nextStart - input.end) / MINUTE_MS;
      if (gap > 0 && gap < minTurnMin) dead += gap;
    }
  }
  return Math.min(SCORE_WEIGHTS.fragmentationCap, Math.round(dead));
}

/** Score one unit for one party + interval. Lower is better. */
export function scoreCandidate(
  cfg: LocationConfig,
  unit: SeatingUnit,
  input: ScoreInput,
  busy: BusyMap,
): { score: number; breakdown: ScoreBreakdown; tier: 0 | 1 | 2 } {
  const spare = Math.max(0, unit.maxSeats - input.partySize);
  // Shortest turn of any party that fits this unit: a gap shorter than that is unusable.
  const minTurnMin = turnMinutes(cfg.turnTimeRules, Math.max(1, unit.minSeats));
  const breakdown: ScoreBreakdown = {
    waste: SCORE_WEIGHTS.waste * spare,
    combo: SCORE_WEIGHTS.combo * (unit.tableIds.length - 1),
    priority: SCORE_WEIGHTS.priority * Math.max(0, unit.priority),
    bigKeep: unit.maxSeats >= 6 && input.partySize <= 4 ? SCORE_WEIGHTS.bigKeep * spare : 0,
    fragmentation: SCORE_WEIGHTS.fragmentation * deadMinutes(unit, input, busy, minTurnMin),
    area:
      input.preferredAreaId && unit.areaIds.some((a) => a !== input.preferredAreaId) ? SCORE_WEIGHTS.area : 0,
  };
  const score =
    breakdown.waste + breakdown.combo + breakdown.priority + breakdown.bigKeep + breakdown.fragmentation + breakdown.area;
  const tier: 0 | 1 | 2 = spare === 0 ? (unit.combinationId ? 1 : 0) : 2;
  return { score, breakdown, tier };
}

export interface CandidateQuery {
  partySize: number;
  startsAt: ISODateTime;
  /** Default: turnMinutes(cfg.turnTimeRules, partySize). */
  durationMin?: number;
  source: ReservationSource;
  /** Demo-clock now (needed to treat over-time parties as still seated). */
  now: ISODateTime;
  ignoreReservationId?: ID | null;
  ignoreVisitId?: ID | null;
  /**
   * Also return units that are free at startsAt but not for the full turn
   * (fitsFullTurn = false, minutesAvailable set). The host may knowingly seat
   * a shorter stay.
   */
  allowShort?: boolean;
  preferredAreaId?: ID | null;
  /** Tables currently assigned to the reservation being seated / moved (flagged + listed first). */
  assignedTableIds?: readonly ID[];
  /** Pre-built busy map (performance, and the waitlist simulation). */
  busy?: BusyMap;
}

/** True when a hold on one of the tables starts exactly at `at`. */
function holdStartsAt(busy: BusyMap, tableIds: readonly ID[], at: number): boolean {
  return tableIds.some((id) => (busy.get(id) ?? []).some((b) => b.kind === "hold" && b.start === at));
}

function sameSet(a: readonly ID[], b: readonly ID[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

export function compareCandidates(a: TableCandidate, b: TableCandidate): number {
  if (a.fitsFullTurn !== b.fitsFullTurn) return a.fitsFullTurn ? -1 : 1;
  if (a.assigned !== b.assigned) return a.assigned ? -1 : 1;
  if (!a.fitsFullTurn && a.minutesAvailable !== b.minutesAvailable) {
    return (b.minutesAvailable ?? Infinity) - (a.minutesAvailable ?? Infinity);
  }
  if (a.tier !== b.tier) return a.tier - b.tier;
  if (a.score !== b.score) return a.score - b.score;
  return a.label.localeCompare(b.label, "en", { numeric: true });
}

/**
 * All single tables and predefined combinations that satisfy the hard
 * constraints, best first:
 *   exact-fit single > exact-fit combination > looser fits, then by score.
 * Hard constraints: seats fit, active, online-bookable when source is online,
 * and FREE for the whole turn (+buffer) counting locks, seated visits and
 * unreleased holds. With allowShort, "free at startsAt" is enough.
 */
export function findCandidates(cfg: LocationConfig, state: EngineState, q: CandidateQuery): TableCandidate[] {
  const tz = cfg.location.timeZone;
  const durationMin = q.durationMin ?? turnMinutes(cfg.turnTimeRules, q.partySize);
  const start = ms(q.startsAt);
  const bufferMs = Math.max(0, cfg.bookingRules.bufferMin) * MINUTE_MS;
  const end = start + durationMin * MINUTE_MS + bufferMs;
  const busy =
    q.busy ??
    buildBusy(cfg, state, q.now, { ignoreReservationId: q.ignoreReservationId, ignoreVisitId: q.ignoreVisitId });

  const out: TableCandidate[] = [];
  for (const unit of fittingUnits(cfg, q.partySize, q.source)) {
    const conflict = firstConflict(busy, unit.tableIds, start, end);
    let fitsFullTurn = true;
    let freeUntilMs: number | null;
    if (conflict) {
      // Occupied at the start itself: never a candidate.
      if (conflict.start <= start) continue;
      if (!q.allowShort) continue;
      // A hold is a promise to someone else: never offered as a short stay (H2).
      if (conflict.kind === "hold") continue;
      fitsFullTurn = false;
      freeUntilMs = conflict.start;
    } else {
      freeUntilMs = nextBusyStart(busy, unit.tableIds, start);
    }
    const minutesAvailable = freeUntilMs === null ? null : Math.floor((freeUntilMs - start) / MINUTE_MS);
    const scoreEnd = fitsFullTurn ? end : (freeUntilMs as number);
    const { score, breakdown, tier } = scoreCandidate(
      cfg,
      unit,
      { partySize: q.partySize, start, end: scoreEnd, preferredAreaId: q.preferredAreaId },
      busy,
    );
    const assigned = !!q.assignedTableIds && q.assignedTableIds.length > 0 && sameSet(q.assignedTableIds, unit.tableIds);

    const reasons: string[] = [];
    if (assigned) reasons.push("Assigned table");
    const spare = unit.maxSeats - q.partySize;
    reasons.push(spare === 0 ? "Exact fit" : `Seats ${unit.maxSeats} (${spare} spare)`);
    if (unit.combinationId) reasons.push(`Joins ${unit.tableIds.length} tables`);
    if (breakdown.bigKeep > 0) reasons.push("Large table: better kept for a big party");
    if (!fitsFullTurn) {
      reasons.push(`Only ${minutesAvailable} min: needed at ${formatTime(freeUntilMs as number, tz)}`);
    } else if (freeUntilMs === null) {
      reasons.push("Free for the rest of the day");
    } else if (holdStartsAt(busy, unit.tableIds, freeUntilMs)) {
      reasons.push(`Free until ${formatTime(freeUntilMs, tz)}, then held`);
    } else {
      reasons.push(`Free until ${formatTime(freeUntilMs, tz)}`);
    }
    if (breakdown.fragmentation > 0) reasons.push(`Leaves a ${breakdown.fragmentation} min gap`);
    if (breakdown.area > 0) reasons.push("Not the preferred area");

    out.push({
      tableIds: [...unit.tableIds],
      combinationId: unit.combinationId,
      label: unit.label,
      minSeats: unit.minSeats,
      maxSeats: unit.maxSeats,
      score,
      breakdown,
      freeUntil: freeUntilMs === null ? null : new Date(freeUntilMs).toISOString(),
      fitsFullTurn,
      minutesAvailable,
      reasons,
      tier,
      assigned,
    });
  }
  return out.sort(compareCandidates);
}

/** Best candidate that fits the full turn, or null. */
export function bestCandidate(cfg: LocationConfig, state: EngineState, q: CandidateQuery): TableCandidate | null {
  return findCandidates(cfg, state, { ...q, allowShort: false })[0] ?? null;
}

/**
 * Check an explicit set of tables chosen by a host (any active tables, not
 * only predefined combinations) for [start, start + duration + buffer).
 */
export function checkTables(
  cfg: LocationConfig,
  state: EngineState,
  q: {
    tableIds: readonly ID[];
    startsAt: ISODateTime;
    durationMin: number;
    now: ISODateTime;
    ignoreReservationId?: ID | null;
    ignoreVisitId?: ID | null;
  },
): {
  ok: boolean;
  reason: "ok" | "inactive" | "occupied" | "short";
  freeUntil: ISODateTime | null;
  minutesAvailable: number | null;
  combinationId: ID | null;
} {
  const byId = new Map(cfg.tables.map((t) => [t.id, t] as const));
  const combinationId =
    cfg.combinations.find((c) => c.active && sameSet(c.tableIds, q.tableIds))?.id ?? null;
  if (q.tableIds.length === 0 || q.tableIds.some((id) => !byId.get(id)?.active)) {
    return { ok: false, reason: "inactive", freeUntil: null, minutesAvailable: null, combinationId };
  }
  const start = ms(q.startsAt);
  const bufferMs = Math.max(0, cfg.bookingRules.bufferMin) * MINUTE_MS;
  const end = start + q.durationMin * MINUTE_MS + bufferMs;
  const busy = buildBusy(cfg, state, q.now, {
    ignoreReservationId: q.ignoreReservationId,
    ignoreVisitId: q.ignoreVisitId,
  });
  const conflict = firstConflict(busy, q.tableIds, start, end);
  if (!conflict) {
    const next = nextBusyStart(busy, q.tableIds, start);
    return {
      ok: true,
      reason: "ok",
      freeUntil: next === null ? null : new Date(next).toISOString(),
      minutesAvailable: next === null ? null : Math.floor((next - start) / MINUTE_MS),
      combinationId,
    };
  }
  if (conflict.start <= start) {
    return { ok: false, reason: "occupied", freeUntil: null, minutesAvailable: 0, combinationId };
  }
  return {
    ok: false,
    reason: "short",
    freeUntil: new Date(conflict.start).toISOString(),
    minutesAvailable: Math.floor((conflict.start - start) / MINUTE_MS),
    combinationId,
  };
}

/**
 * Seats offered by an explicit set of tables: the predefined combination's
 * maxSeats when the set is exactly one, otherwise the sum of the tables'
 * maxSeats (a host may push any tables together). Unknown tables count 0.
 */
export function seatsOfTables(cfg: LocationConfig, tableIds: readonly ID[]): number {
  const combo = cfg.combinations.find((c) => c.active && sameSet(c.tableIds, tableIds));
  if (combo) return combo.maxSeats;
  const byId = new Map(cfg.tables.map((t) => [t.id, t] as const));
  return tableIds.reduce((sum, id) => sum + (byId.get(id)?.maxSeats ?? 0), 0);
}

/** The most seats any single active table or active combination offers (0 when there is none). */
export function largestUnitSeats(cfg: LocationConfig): number {
  return seatingUnits(cfg).reduce((max, u) => Math.max(max, u.maxSeats), 0);
}
