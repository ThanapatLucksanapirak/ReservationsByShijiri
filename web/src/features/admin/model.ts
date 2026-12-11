/**
 * Admin settings: pure helpers (no React, no I/O).
 * Draft diffing, section <-> ConfigUpdateBody mapping, turn-range checks,
 * money parsing, combination suggestions, small layout helpers.
 */
import { FLOOR_GRID, clampRect, rectsOverlap, type FloorRect } from "@/components/floor";
import { MAX_PARTY_SIZE } from "@/lib/domain/validation";
import type {
  Area,
  BookingRules,
  ConfigUpdateBody,
  FieldErrors,
  ID,
  Location,
  LocationConfig,
  PaymentRule,
  ServicePeriod,
  Table,
  TableCombination,
  TurnTimeRule,
  Weekday,
} from "@/lib/domain/types";

// ------------------------------------------------------------------ sections

export type SectionSlug = "details" | "hours" | "floor" | "turn-times" | "booking" | "payments" | "staff";

export interface SectionInfo {
  slug: SectionSlug;
  title: string;
  /** One line under the large title. */
  lead: string;
  icon: "info" | "clock" | "table" | "hourglass" | "list" | "card" | "users";
}

export const SECTIONS: readonly SectionInfo[] = [
  { slug: "details", title: "Details", lead: "Name, address and time zone guests see.", icon: "info" },
  { slug: "hours", title: "Hours", lead: "When guests can book, and how many parties can start at once.", icon: "clock" },
  { slug: "floor", title: "Floor & tables", lead: "Draw the room the way your hosts see it.", icon: "table" },
  { slug: "turn-times", title: "Turn times", lead: "How long each party keeps its table.", icon: "hourglass" },
  { slug: "booking", title: "Booking rules", lead: "Who can book online, how far ahead, and when the host is alerted.", icon: "list" },
  {
    slug: "payments",
    title: "Payments",
    lead: "Card holds and deposits protect your seats. The first rule that matches a booking applies. Fees are only charged after a manager approves.",
    icon: "card",
  },
  { slug: "staff", title: "Staff", lead: "Who can use the host stand and settings.", icon: "users" },
];

/** Alternative slugs that redirect to a real section (the section is titled "Booking rules"). */
export const SECTION_ALIASES: Readonly<Record<string, SectionSlug>> = {
  "booking-rules": "booking",
  "turn-time": "turn-times",
  "turntimes": "turn-times",
  "tables": "floor",
};

export function sectionInfo(slug: string): SectionInfo | null {
  return SECTIONS.find((s) => s.slug === slug) ?? null;
}

/** Config sections each editor screen owns (a present key replaces that whole section). */
export interface FloorDraft {
  areas: Area[];
  tables: Table[];
  combinations: TableCombination[];
}

export type ConfigSection =
  | { kind: "hours"; draft: ServicePeriod[] }
  | { kind: "floor"; draft: FloorDraft }
  | { kind: "turn-times"; draft: TurnTimeRule[] }
  | { kind: "booking"; draft: BookingRules }
  | { kind: "payments"; draft: PaymentRule[]; base?: PaymentRule[] };

export function selectHours(cfg: LocationConfig): ServicePeriod[] {
  return cfg.servicePeriods;
}
export function selectFloor(cfg: LocationConfig): FloorDraft {
  return { areas: cfg.areas, tables: cfg.tables, combinations: cfg.combinations };
}
export function selectTurnTimes(cfg: LocationConfig): TurnTimeRule[] {
  return cfg.turnTimeRules;
}
export function selectBooking(cfg: LocationConfig): BookingRules {
  return cfg.bookingRules;
}
export function selectPayments(cfg: LocationConfig): PaymentRule[] {
  return [...cfg.paymentRules].sort((a, b) => a.sortOrder - b.sortOrder);
}

export type DetailsDraft = Pick<Location, "name" | "address" | "phone" | "timeZone" | "active"> & { blurb: string };

export function selectDetails(location: Location): DetailsDraft {
  return {
    name: location.name,
    address: location.address,
    phone: location.phone,
    timeZone: location.timeZone,
    active: location.active,
    blurb: location.blurb ?? "",
  };
}

/** Error-key prefixes that belong to each config section. */
export const SECTION_ERROR_PREFIXES: Record<ConfigSection["kind"], readonly string[]> = {
  hours: ["servicePeriods"],
  floor: ["areas", "tables", "combinations"],
  "turn-times": ["turnTimeRules"],
  booking: ["bookingRules"],
  payments: ["paymentRules"],
};

/** Keep only the errors whose key starts with one of the prefixes ("tables", "tables[2].x", "bookingRules.x"). */
export function errorsFor(errors: FieldErrors, prefixes: readonly string[]): FieldErrors {
  const out: FieldErrors = {};
  for (const [key, message] of Object.entries(errors)) {
    if (prefixes.some((p) => key === p || key.startsWith(`${p}[`) || key.startsWith(`${p}.`))) out[key] = message;
  }
  return out;
}

/** The location config with one section replaced by its draft (for validateConfig). */
export function mergeSection(cfg: LocationConfig, section: ConfigSection): LocationConfig {
  switch (section.kind) {
    case "hours":
      return { ...cfg, servicePeriods: section.draft };
    case "floor":
      return { ...cfg, ...section.draft };
    case "turn-times":
      return { ...cfg, turnTimeRules: section.draft };
    case "booking":
      return { ...cfg, bookingRules: section.draft };
    case "payments":
      return { ...cfg, paymentRules: section.draft };
  }
}

function stripLocation<T extends { locationId?: ID }>(row: T): Omit<T, "locationId"> {
  const { locationId: _drop, ...rest } = row;
  void _drop;
  return rest;
}

/**
 * The PUT body for ONE section: only that section's key(s), each with the
 * complete list. New rows keep their "new..." ids so rows created together can
 * reference each other (the server maps them). Payment rules get sortOrder from
 * their list position and a new policyVersion when their guest wording changed.
 */
export function toConfigBody(section: ConfigSection): ConfigUpdateBody {
  switch (section.kind) {
    case "hours":
      return { servicePeriods: section.draft.map(stripLocation) };
    case "floor":
      return {
        areas: section.draft.areas.map((a, i) => ({ ...stripLocation(a), sortOrder: i + 1 })),
        tables: section.draft.tables.map(stripLocation),
        combinations: section.draft.combinations.map(stripLocation),
      };
    case "turn-times":
      return {
        turnTimeRules: [...section.draft].sort((a, b) => a.minParty - b.minParty).map(stripLocation),
      };
    case "booking": {
      const { locationId: _drop, ...rules } = section.draft;
      void _drop;
      return { bookingRules: rules };
    }
    case "payments":
      return {
        paymentRules: section.draft.map((r, i) => {
          const before = section.base?.find((b) => b.id === r.id);
          const policyVersion = before && wordingChanged(before, r) ? nextPolicyVersion(before.policyVersion) : r.policyVersion;
          return { ...stripLocation(r), sortOrder: i + 1, policyVersion };
        }),
      };
  }
}

// ------------------------------------------------------------- draft diffing

/** Structural equality for plain JSON-like data (NaN equals NaN). */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  const ak = Object.keys(a as object).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const bk = Object.keys(b as object).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  if (ak.length !== bk.length) return false;
  return ak.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Stable string key for comparing server snapshots (object keys sorted). */
export function stableKey(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)));
    }
    return v;
  });
}

function countRows<T extends { id: ID }>(base: readonly T[], draft: readonly T[], ordered: boolean): number {
  const baseById = new Map(base.map((r) => [r.id, r]));
  const draftIds = new Set(draft.map((r) => r.id));
  let n = 0;
  for (const r of draft) {
    const before = baseById.get(r.id);
    if (!before || !deepEqual(before, r)) n++;
  }
  for (const r of base) if (!draftIds.has(r.id)) n++;
  if (ordered && n === 0) {
    const same = base.length === draft.length && base.every((r, i) => r.id === draft[i].id);
    if (!same) n++;
  }
  return n;
}

/**
 * How many things changed between the saved value and the draft:
 * rows added / removed / edited for lists (a pure reorder counts once when
 * `ordered`), changed keys for plain objects.
 */
export function countChanges(base: unknown, draft: unknown, opts: { ordered?: boolean } = {}): number {
  if (Array.isArray(base) && Array.isArray(draft)) {
    const rowsWithIds = [...base, ...draft].every((r) => r && typeof r === "object" && "id" in r);
    if (rowsWithIds) return countRows(base as { id: ID }[], draft as { id: ID }[], !!opts.ordered);
    return deepEqual(base, draft) ? 0 : 1;
  }
  if (base && draft && typeof base === "object" && typeof draft === "object") {
    const keys = new Set([...Object.keys(base), ...Object.keys(draft)]);
    let n = 0;
    for (const k of keys) {
      const a = (base as Record<string, unknown>)[k];
      const b = (draft as Record<string, unknown>)[k];
      if (Array.isArray(a) && Array.isArray(b)) n += countChanges(a, b, opts);
      else if (!deepEqual(a, b)) n++;
    }
    return n;
  }
  return deepEqual(base, draft) ? 0 : 1;
}

export function changesLabel(n: number): string {
  return n === 1 ? "1 unsaved change" : `${n} unsaved changes`;
}

let tempCounter = 0;
/** Client id for a row that does not exist on the server yet (server assigns the real one). */
export function newTempId(kind: string): ID {
  tempCounter += 1;
  return `new_${kind}_${Date.now().toString(36)}_${tempCounter}`;
}

export function isTempId(id: ID): boolean {
  return id.startsWith("new");
}

// ----------------------------------------------------------- number parsing

/** Whole-number input: "" or junk -> NaN (validation reports it). */
export function parseIntInput(text: string): number {
  const t = text.trim();
  if (!/^-?\d+$/.test(t)) return Number.NaN;
  return Number.parseInt(t, 10);
}

/** Optional whole number: "" -> null (no limit). */
export function parseOptionalInt(text: string): number | null {
  return text.trim() === "" ? null : parseIntInput(text);
}

export function intToInput(value: number | null | undefined): string {
  return value === null || value === undefined || Number.isNaN(value) ? "" : String(value);
}

/**
 * Dollars typed by the owner -> cents. Accepts "25", "$25", "12.5", "12.50",
 * "1,200". Returns null for anything else (empty, negative, 3+ decimals).
 */
export function parseDollars(text: string): number | null {
  const t = text.trim().replace(/^\$\s*/, "").replace(/,/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  return Number.parseInt(whole, 10) * 100 + Number.parseInt((frac + "00").slice(0, 2), 10);
}

/** Cents -> the text shown in a dollars input: 2500 -> "25", 1250 -> "12.50". */
export function centsToDollarsInput(cents: number): string {
  if (!Number.isFinite(cents)) return "";
  const whole = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(whole) : `${whole}.${String(rest).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- turn times

/** "1–2", "7 or more" (a max at the party ceiling reads as open-ended). */
export function partyRangeText(minParty: number, maxParty: number | null): string {
  if (maxParty === null || maxParty >= MAX_PARTY_SIZE) return `${minParty} or more`;
  if (minParty === maxParty) return String(minParty);
  return `${minParty}–${maxParty}`;
}

/** "Parties of 3–4", "Parties of 7 or more", "A party of 1" */
export function partiesPhrase(minParty: number, maxParty: number | null): string {
  if (maxParty !== null && minParty === maxParty && maxParty < MAX_PARTY_SIZE) {
    return minParty === 1 ? "A party of 1" : `Parties of ${minParty}`;
  }
  return `Parties of ${partyRangeText(minParty, maxParty)}`;
}

export interface TurnRangeIssue {
  /** Index in the given (unsorted) list, or null for a list-wide problem. */
  index: number | null;
  message: string;
}

/**
 * Turn-time ranges must cover 1..largestParty with no gaps or overlaps.
 * Mirrors validateConfig but returns every problem, row by row, in plain words.
 */
export function validateTurnRanges(rules: readonly Pick<TurnTimeRule, "minParty" | "maxParty" | "minutes">[], largestParty: number): TurnRangeIssue[] {
  const issues: TurnRangeIssue[] = [];
  if (rules.length === 0) return [{ index: null, message: "Add at least one turn time." }];
  rules.forEach((r, index) => {
    if (!Number.isInteger(r.minParty) || !Number.isInteger(r.maxParty) || r.minParty < 1) {
      issues.push({ index, message: "Enter whole party sizes, starting at 1 or more." });
    } else if (r.maxParty < r.minParty) {
      issues.push({ index, message: `The range ends (${r.maxParty}) before it starts (${r.minParty}).` });
    }
    if (!Number.isInteger(r.minutes) || r.minutes < 15 || r.minutes > 600) {
      issues.push({ index, message: "Turn time must be between 15 min and 10 h." });
    } else if (r.minutes % 15 !== 0) {
      issues.push({ index, message: "Use 15-minute steps." });
    }
  });
  const sorted = rules
    .map((r, index) => ({ r, index }))
    .filter(({ r }) => Number.isInteger(r.minParty) && Number.isInteger(r.maxParty) && r.maxParty >= r.minParty)
    .sort((a, b) => a.r.minParty - b.r.minParty);
  if (sorted.length === 0) return issues;
  if (sorted[0].r.minParty !== 1) {
    issues.push({ index: sorted[0].index, message: `Nothing covers a party of 1${sorted[0].r.minParty > 2 ? `–${sorted[0].r.minParty - 1}` : ""}. Start the first range at 1.` });
  }
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1].r;
    const cur = sorted[i].r;
    if (cur.minParty > prev.maxParty + 1) {
      const from = prev.maxParty + 1;
      const to = cur.minParty - 1;
      issues.push({ index: sorted[i].index, message: `Gap: no turn time for ${from === to ? `a party of ${from}` : `parties of ${from}–${to}`}.` });
    } else if (cur.minParty <= prev.maxParty) {
      issues.push({ index: sorted[i].index, message: `Overlaps the ${partyRangeText(prev.minParty, prev.maxParty)} range at a party of ${cur.minParty}.` });
    }
  }
  const last = sorted[sorted.length - 1].r;
  if (last.maxParty < largestParty) {
    issues.push({ index: sorted[sorted.length - 1].index, message: `Your largest table or combination seats ${largestParty}, but turn times stop at ${last.maxParty}.` });
  }
  return issues;
}

/** The next range to add after the existing ones (or 1–2 when empty). */
export function nextTurnRange(rules: readonly TurnTimeRule[]): Pick<TurnTimeRule, "minParty" | "maxParty" | "minutes"> {
  if (rules.length === 0) return { minParty: 1, maxParty: 2, minutes: 120 };
  const sorted = [...rules].sort((a, b) => a.minParty - b.minParty);
  const last = sorted[sorted.length - 1];
  const start = Math.min(MAX_PARTY_SIZE, (Number.isInteger(last.maxParty) ? last.maxParty : last.minParty) + 1);
  return { minParty: start, maxParty: Math.min(MAX_PARTY_SIZE, start + 1), minutes: Math.min(600, last.minutes + 30) };
}

// ------------------------------------------------------------- combinations

/** "T5 + T6" in the order the tables were picked. */
export function comboName(tables: readonly Pick<Table, "name">[]): string {
  return tables.map((t) => t.name).join(" + ");
}

/**
 * Seat range for a new combination: max = sum of the tables' max seats,
 * min = largest single table max + 1 (smaller parties fit one table).
 */
export function suggestComboSeats(tables: readonly Pick<Table, "maxSeats">[]): { minSeats: number; maxSeats: number } {
  if (tables.length === 0) return { minSeats: 1, maxSeats: 1 };
  const maxSeats = Math.min(MAX_PARTY_SIZE, tables.reduce((s, t) => s + t.maxSeats, 0));
  const largest = Math.max(...tables.map((t) => t.maxSeats));
  return { minSeats: Math.min(maxSeats, largest + 1), maxSeats };
}

/** Same table set, any order. */
export function sameTableSet(a: readonly ID[], b: readonly ID[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((id) => s.has(id));
}

// ------------------------------------------------------------------- floor

export const TABLE_PRESETS = {
  two: { label: "2-top", shape: "square", minSeats: 1, maxSeats: 2, w: 9, h: 9 },
  four: { label: "4-top", shape: "rect", minSeats: 2, maxSeats: 4, w: 14, h: 9 },
  round6: { label: "Round 6", shape: "round", minSeats: 4, maxSeats: 6, w: 12, h: 12 },
} as const satisfies Record<string, { label: string; shape: Table["shape"]; minSeats: number; maxSeats: number; w: number; h: number }>;

export type TablePreset = keyof typeof TABLE_PRESETS;

/** "T9" style: first unused "T<n>". */
export function nextTableName(tables: readonly Pick<Table, "name">[], prefix = "T"): string {
  const used = new Set(tables.map((t) => t.name.trim().toLowerCase()));
  for (let n = 1; n < 1000; n++) {
    const name = `${prefix}${n}`;
    if (!used.has(name.toLowerCase())) return name;
  }
  return `${prefix}${tables.length + 1}`;
}

/** First free spot (scanning rows) where a w x h table overlaps nothing; else the centre. */
export function findFreeSpot(tables: readonly FloorRect[], w: number, h: number): FloorRect {
  for (let y = 2; y + h <= FLOOR_GRID.h; y += 2) {
    for (let x = 2; x + w <= FLOOR_GRID.w; x += 2) {
      const r = { x, y, w, h };
      const padded = { x: x - 1, y: y - 1, w: w + 2, h: h + 2 };
      if (!tables.some((t) => rectsOverlap(padded, t))) return r;
    }
  }
  return clampRect({ x: (FLOOR_GRID.w - w) / 2, y: (FLOOR_GRID.h - h) / 2, w, h });
}

/** Pairs of tables that overlap on the plan (by name, for a warning). */
export function overlappingPairs<T extends FloorRect & { id: ID; name: string }>(tables: readonly T[]): [T, T][] {
  const out: [T, T][] = [];
  for (let i = 0; i < tables.length; i++) {
    for (let j = i + 1; j < tables.length; j++) {
      if (rectsOverlap(tables[i], tables[j])) out.push([tables[i], tables[j]]);
    }
  }
  return out;
}

/** Move a rect by (dx, dy) grid units, kept inside the canvas. */
export function nudgeRect(rect: FloorRect, dx: number, dy: number): FloorRect {
  return clampRect({ ...rect, x: rect.x + dx, y: rect.y + dy });
}

/** Totals for the floor footer: active tables and their seats. */
export function floorTotals(draft: FloorDraft): { tables: number; seats: number; combinations: number } {
  const active = draft.tables.filter((t) => t.active);
  return {
    tables: active.length,
    seats: active.reduce((s, t) => s + (Number.isFinite(t.maxSeats) ? t.maxSeats : 0), 0),
    combinations: draft.combinations.filter((c) => c.active).length,
  };
}

/** Largest party any active table or combination can seat. */
export function largestSeatable(draft: Pick<FloorDraft, "tables" | "combinations">): number {
  const sizes = [
    ...draft.tables.filter((t) => t.active).map((t) => t.maxSeats),
    ...draft.combinations.filter((c) => c.active).map((c) => c.maxSeats),
  ].filter((n) => Number.isFinite(n));
  return Math.max(1, ...sizes);
}

/** Move an item from one index to another (returns a new array). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

// ----------------------------------------------------------------- payments

/** Does a change alter what the guest reads (so consent needs a new version)? */
export function wordingChanged(a: Pick<PaymentRule, "kind" | "amountPerGuestCents" | "cancelWindowHours">, b: Pick<PaymentRule, "kind" | "amountPerGuestCents" | "cancelWindowHours">): boolean {
  return a.kind !== b.kind || a.amountPerGuestCents !== b.amountPerGuestCents || a.cancelWindowHours !== b.cancelWindowHours;
}

/** "hold-v1" -> "hold-v2"; "custom" -> "custom-v2". */
export function nextPolicyVersion(version: string): string {
  const m = /^(.*-v)(\d+)$/.exec(version);
  if (m) return `${m[1]}${Number.parseInt(m[2], 10) + 1}`;
  return `${version || "policy"}-v2`;
}

/** Monday-first week, the order owners read days in. */
export const WEEK_MON_FIRST: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export function toggleWeekday(days: readonly Weekday[], day: Weekday): Weekday[] {
  const set = new Set(days);
  if (set.has(day)) set.delete(day);
  else set.add(day);
  return WEEK_MON_FIRST.filter((d) => set.has(d));
}

// --------------------------------------------------------------- timezones

export const COMMON_US_ZONES: readonly string[] = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
];

/**
 * Time zones for the picker: common US zones first, then the rest A–Z,
 * filtered by a case-insensitive substring ("york", "los angeles").
 * The current value is always kept so the select never loses it.
 */
export function timeZoneOptions(all: readonly string[], filter: string, current: string): { common: string[]; other: string[] } {
  const q = filter.trim().toLowerCase().replace(/\s+/g, "_");
  const match = (z: string) => q === "" || z.toLowerCase().includes(q);
  const commonSet = new Set(COMMON_US_ZONES);
  const common = COMMON_US_ZONES.filter((z) => match(z) || z === current);
  const other = [...new Set(all)]
    .filter((z) => !commonSet.has(z) && (match(z) || z === current))
    .sort((a, b) => a.localeCompare(b));
  return { common, other };
}

/** Every IANA zone the runtime knows (falls back to the US list). */
export function supportedTimeZones(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: "timeZone") => string[] };
  try {
    const list = intl.supportedValuesOf?.("timeZone");
    if (list && list.length) return list;
  } catch {
    // older runtimes
  }
  return [...COMMON_US_ZONES, "UTC"];
}

/** "America/Los_Angeles" -> "Los Angeles (America)" */
export function timeZoneLabel(zone: string): string {
  const parts = zone.split("/");
  if (parts.length === 1) return zone.replace(/_/g, " ");
  const city = parts.slice(1).join(" / ").replace(/_/g, " ");
  return `${city} (${parts[0]})`;
}

/** DOM id for a field error key ("tables[2].maxSeats" -> "f-tables-2-maxSeats"). */
export function fieldId(key: string): string {
  return `f-${key.replace(/[^a-zA-Z0-9]+/g, "-").replace(/-+$/, "")}`;
}
