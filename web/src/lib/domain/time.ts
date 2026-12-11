/**
 * Time helpers. PURE: no Date.now(); time-zone math uses Intl only.
 * Instants are ISO-8601 UTC strings, calendar days are "YYYY-MM-DD" and clock
 * times "HH:mm", both in the LOCATION's IANA zone (never the server's).
 */
import type { ISODateTime, LocalDate, LocalTime, ServicePeriod, Weekday } from "./types";

export const MINUTE_MS = 60_000;

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(tz, f);
  }
  return f;
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz || typeof tz !== "string") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export interface LocalParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** Epoch ms of an ISO string (or pass-through for numbers). */
export function ms(t: ISODateTime | number | Date): number {
  if (typeof t === "number") return t;
  if (t instanceof Date) return t.getTime();
  return Date.parse(t);
}
export function iso(t: number | Date | ISODateTime): ISODateTime {
  return new Date(ms(t)).toISOString();
}

function partsAt(utcMs: number, tz: string): LocalParts {
  const out: LocalParts = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 };
  for (const p of formatterFor(tz).formatToParts(new Date(utcMs))) {
    if (p.type === "year") out.year = Number(p.value);
    else if (p.type === "month") out.month = Number(p.value);
    else if (p.type === "day") out.day = Number(p.value);
    else if (p.type === "hour") out.hour = Number(p.value) % 24;
    else if (p.type === "minute") out.minute = Number(p.value);
    else if (p.type === "second") out.second = Number(p.value);
  }
  return out;
}

/** Offset of `tz` from UTC at the given instant, in ms (positive = east of UTC). */
export function tzOffsetMs(t: ISODateTime | number, tz: string): number {
  const utcMs = Math.floor(ms(t) / 1000) * 1000;
  const p = partsAt(utcMs, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - utcMs;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function parseLocalDate(date: LocalDate): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new RangeError(`Invalid local date: ${date}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}
export function parseLocalTime(time: LocalTime): { hour: number; minute: number } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) throw new RangeError(`Invalid local time: ${time}`);
  return { hour: Number(m[1]), minute: Number(m[2]) };
}
export function isLocalDate(v: unknown): v is LocalDate {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const { year, month, day } = parseLocalDate(v);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}
export function isLocalTime(v: unknown): v is LocalTime {
  if (typeof v !== "string" || !/^\d{2}:\d{2}$/.test(v)) return false;
  const { hour, minute } = parseLocalTime(v);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}
export function isIsoDateTime(v: unknown): v is ISODateTime {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
}

/** Minutes after midnight for "HH:mm". */
export function timeToMinutes(time: LocalTime): number {
  const { hour, minute } = parseLocalTime(time);
  return hour * 60 + minute;
}
export function minutesToTime(min: number): LocalTime {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/**
 * Wall-clock time in a zone -> UTC instant. Correct across DST changes and
 * independent of the server zone. A wall time skipped by "spring forward"
 * maps to the instant one hour later; a repeated one ("fall back") maps to the
 * first occurrence.
 */
export function zonedToUtc(date: LocalDate, time: LocalTime, tz: string): ISODateTime {
  const { year, month, day } = parseLocalDate(date);
  const { hour, minute } = parseLocalTime(time);
  const wall = Date.UTC(year, month - 1, day, hour, minute, 0);
  // Two candidate offsets: the one in force a day before and a day after.
  const before = tzOffsetMs(wall - 24 * 3_600_000, tz);
  const after = tzOffsetMs(wall + 24 * 3_600_000, tz);
  const candidates = before === after ? [before] : [Math.max(before, after), Math.min(before, after)];
  for (const off of candidates) {
    const t = wall - off;
    if (tzOffsetMs(t, tz) === off) return new Date(t).toISOString();
  }
  // In a spring-forward gap: use the pre-transition offset (lands after the gap).
  return new Date(wall - Math.min(before, after)).toISOString();
}

export function utcToLocal(
  t: ISODateTime | number,
  tz: string,
): { date: LocalDate; time: LocalTime; weekday: Weekday; parts: LocalParts } {
  const p = partsAt(ms(t), tz);
  const date = `${String(p.year).padStart(4, "0")}-${pad(p.month)}-${pad(p.day)}`;
  return { date, time: `${pad(p.hour)}:${pad(p.minute)}`, weekday: weekdayOf(date), parts: p };
}
export function localDateOf(t: ISODateTime | number, tz: string): LocalDate {
  return utcToLocal(t, tz).date;
}
export function localTimeOf(t: ISODateTime | number, tz: string): LocalTime {
  return utcToLocal(t, tz).time;
}

/** Day of week of a calendar date (0 = Sunday). Pure calendar math, no zone. */
export function weekdayOf(date: LocalDate): Weekday {
  const { year, month, day } = parseLocalDate(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() as Weekday;
}
/** Day of week at an instant in a zone. */
export function weekdayAt(t: ISODateTime | number, tz: string): Weekday {
  return weekdayOf(localDateOf(t, tz));
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const { year, month, day } = parseLocalDate(date);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return `${String(d.getUTCFullYear()).padStart(4, "0")}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
/** Whole calendar days from a to b (b - a). */
export function diffDays(a: LocalDate, b: LocalDate): number {
  const pa = parseLocalDate(a);
  const pb = parseLocalDate(b);
  return Math.round(
    (Date.UTC(pb.year, pb.month - 1, pb.day) - Date.UTC(pa.year, pa.month - 1, pa.day)) / 86_400_000,
  );
}

export function addMinutes(t: ISODateTime | number, minutes: number): ISODateTime {
  return new Date(ms(t) + minutes * MINUTE_MS).toISOString();
}
/** a - b in minutes (fractional). */
export function diffMinutes(a: ISODateTime | number, b: ISODateTime | number): number {
  return (ms(a) - ms(b)) / MINUTE_MS;
}
/** Half-open interval overlap: [aStart, aEnd) vs [bStart, bEnd). */
export function overlaps(
  aStart: ISODateTime | number,
  aEnd: ISODateTime | number,
  bStart: ISODateTime | number,
  bEnd: ISODateTime | number,
): boolean {
  return ms(aStart) < ms(bEnd) && ms(bStart) < ms(aEnd);
}
export function maxIso(a: ISODateTime, b: ISODateTime): ISODateTime {
  return ms(a) >= ms(b) ? a : b;
}

// ------------------------------------------------------------------ formatting
// Hand-rolled (not toLocaleString) so server and browser render the same text.

/** "7:30 PM" for "19:30". */
export function formatLocalTime(time: LocalTime): string {
  const { hour, minute } = parseLocalTime(time);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${pad(minute)} ${hour < 12 ? "AM" : "PM"}`;
}
/** "7:30 PM" in the location zone. */
export function formatTime(t: ISODateTime | number, tz: string): string {
  return formatLocalTime(localTimeOf(t, tz));
}
/** "Fri, Dec 11" for a calendar date. */
export function formatLocalDate(date: LocalDate): string {
  const { month, day } = parseLocalDate(date);
  return `${WEEKDAYS_SHORT[weekdayOf(date)]}, ${MONTHS_SHORT[month - 1]} ${day}`;
}
/** "Friday, December 11, 2026" for a calendar date. */
export function formatLocalDateLong(date: LocalDate): string {
  const { year, month, day } = parseLocalDate(date);
  return `${WEEKDAYS_LONG[weekdayOf(date)]}, ${MONTHS_LONG[month - 1]} ${day}, ${year}`;
}
/** "Fri, Dec 11" for an instant in a zone. */
export function formatDate(t: ISODateTime | number, tz: string): string {
  return formatLocalDate(localDateOf(t, tz));
}
/** "Fri, Dec 11 at 7:30 PM" */
export function formatDateTime(t: ISODateTime | number, tz: string): string {
  return `${formatDate(t, tz)} at ${formatTime(t, tz)}`;
}
export function weekdayName(w: Weekday, style: "short" | "long" = "short"): string {
  return style === "short" ? WEEKDAYS_SHORT[w] : WEEKDAYS_LONG[w];
}
/** "Every day", "Sat – Sun", "Mon, Wed, Fri" */
export function formatWeekdays(days: readonly Weekday[]): string {
  const set = [...new Set(days)].sort((a, b) => a - b);
  if (set.length === 0) return "Closed";
  if (set.length === 7) return "Every day";
  // Treat the week as Monday-first for ranges ("Sat – Sun" reads naturally).
  const mondayFirst = [...set].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const contiguous = mondayFirst.every((d, i) => i === 0 || (d + 6) % 7 === ((mondayFirst[i - 1] + 6) % 7) + 1);
  if (contiguous && mondayFirst.length >= 2) {
    return `${WEEKDAYS_SHORT[mondayFirst[0]]} – ${WEEKDAYS_SHORT[mondayFirst[mondayFirst.length - 1]]}`;
  }
  return mondayFirst.map((d) => WEEKDAYS_SHORT[d]).join(", ");
}
/** 90 -> "1 h 30 min", 120 -> "2 h", 45 -> "45 min" */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  if (r === 0) return `${h} h`;
  return `${h} h ${r} min`;
}

// ------------------------------------------------------------ slot generation

export interface SlotTime {
  localTime: LocalTime;
  startsAt: ISODateTime;
}

/** Does this service period run on the given calendar date? */
export function periodRunsOn(period: ServicePeriod, date: LocalDate): boolean {
  return period.active && period.weekdays.includes(weekdayOf(date));
}

/**
 * Seating slots of one service period on a calendar date: every
 * slotIntervalMin from firstSeating to lastSeating inclusive.
 */
export function generateSlots(period: ServicePeriod, date: LocalDate, tz: string): SlotTime[] {
  const first = timeToMinutes(period.firstSeating);
  const last = timeToMinutes(period.lastSeating);
  const step = Math.max(5, Math.floor(period.slotIntervalMin) || 15);
  const out: SlotTime[] = [];
  const seen = new Set<string>();
  for (let m = first; m <= last; m += step) {
    const localTime = minutesToTime(m);
    const startsAt = zonedToUtc(date, localTime, tz);
    // A wall time skipped by DST maps onto the next real instant: keep one.
    if (seen.has(startsAt)) continue;
    seen.add(startsAt);
    out.push({ localTime, startsAt });
  }
  return out;
}

/** Start of the pacing bucket (slot) that an instant falls in, or null when outside first..last seating. */
export function slotBucketStart(period: ServicePeriod, t: ISODateTime | number, tz: string): ISODateTime | null {
  const local = utcToLocal(t, tz);
  if (!periodRunsOn(period, local.date)) return null;
  const first = timeToMinutes(period.firstSeating);
  const step = Math.max(5, Math.floor(period.slotIntervalMin) || 15);
  const minute = timeToMinutes(local.time);
  if (minute < first) return null;
  const bucket = first + Math.floor((minute - first) / step) * step;
  return zonedToUtc(local.date, minutesToTime(bucket), tz);
}
