/**
 * /book URL state: `?loc=&date=&party=&time=&step=&token=`. PURE (no React, no window),
 * so refresh, browser Back and deep links all restore the same screen.
 */

export type BookStep = "where" | "when" | "details" | "reserve" | "done";

export const BOOK_STEPS: readonly BookStep[] = ["where", "when", "details", "reserve", "done"];

export interface BookingQuery {
  loc: string | null;
  date: string | null; // YYYY-MM-DD in the LOCATION zone
  party: number | null;
  time: string | null; // HH:mm in the LOCATION zone
  step: BookStep | null;
  token: string | null; // manage token on the confirmation step
}

export const EMPTY_QUERY: BookingQuery = {
  loc: null,
  date: null,
  party: null,
  time: null,
  step: null,
  token: null,
};

export const DEFAULT_PARTY = 2;

type ParamSource = URLSearchParams | { get(name: string): string | null } | Record<string, string | string[] | undefined>;

function read(src: ParamSource, key: string): string | null {
  if (typeof (src as URLSearchParams).get === "function") {
    return (src as URLSearchParams).get(key);
  }
  const v = (src as Record<string, string | string[] | undefined>)[key];
  if (Array.isArray(v)) return v[0] ?? null;
  return v ?? null;
}

const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

/** Parse and sanitise the query; anything malformed becomes null. */
export function parseBookingQuery(src: ParamSource): BookingQuery {
  const loc = read(src, "loc");
  const date = read(src, "date");
  const partyRaw = read(src, "party");
  const time = read(src, "time");
  const step = read(src, "step");
  const token = read(src, "token");
  const party = partyRaw !== null && /^\d{1,2}$/.test(partyRaw) ? Number(partyRaw) : null;
  return {
    loc: loc && ID_RE.test(loc) ? loc : null,
    date: date && DATE_RE.test(date) ? date : null,
    party: party !== null && party >= 1 && party <= 40 ? party : null,
    time: time && TIME_RE.test(time) ? time : null,
    step: step && (BOOK_STEPS as readonly string[]).includes(step) ? (step as BookStep) : null,
    token: token && /^[A-Za-z0-9_-]{4,200}$/.test(token) ? token : null,
  };
}

/** Stable, ordered query string (no leading "?"); null values are dropped. */
export function toQueryString(q: Partial<BookingQuery>): string {
  const p = new URLSearchParams();
  const order: (keyof BookingQuery)[] = ["loc", "date", "party", "time", "step", "token"];
  for (const k of order) {
    const v = q[k];
    if (v === null || v === undefined || v === "") continue;
    p.set(k, String(v));
  }
  return p.toString();
}

export function bookHref(q: Partial<BookingQuery>): string {
  const s = toQueryString(q);
  return s ? `/book?${s}` : "/book";
}

/** Steps shown to the guest (the step counter never counts a skipped step). */
export function visibleSteps(skipWhere: boolean): BookStep[] {
  return skipWhere ? ["when", "details", "reserve"] : ["where", "when", "details", "reserve"];
}

/** "Step 2 of 4"; null for the confirmation (or a step that is not shown). */
export function stepLabel(step: BookStep, skipWhere: boolean): string | null {
  const steps = visibleSteps(skipWhere);
  const i = steps.indexOf(step);
  if (i < 0) return null;
  return `Step ${i + 1} of ${steps.length}`;
}

/** The step "Back" goes to; null on the first visible step and on the confirmation. */
export function previousStep(step: BookStep, skipWhere: boolean): BookStep | null {
  if (step === "done") return null;
  const steps = visibleSteps(skipWhere);
  const i = steps.indexOf(step);
  return i > 0 ? steps[i - 1] : null;
}

export const STEP_HEADINGS: Record<BookStep, string> = {
  where: "Choose a location",
  when: "Choose a date and time",
  details: "Your details",
  reserve: "Review and reserve",
  done: "Reservation confirmed",
};

/** Accessible name of the Back button, e.g. "Back to choose a date and time". */
export function backLabel(to: BookStep): string {
  const h = STEP_HEADINGS[to];
  return `Back to ${h.charAt(0).toLowerCase()}${h.slice(1)}`;
}

export interface StepContext {
  /** True when there is a location to book (from ?loc= or the only location). */
  hasLocation: boolean;
  /** Where is not shown (one location, or arrived with ?loc=). */
  skipWhere: boolean;
  /** Details form passes validation. */
  detailsComplete: boolean;
}

/**
 * The step to actually render for a query: never lets a deep link skip a
 * required earlier choice (no time -> When, no details -> Details).
 */
export function resolveStep(q: BookingQuery, ctx: StepContext): BookStep {
  if (q.step === "done" && q.token) return "done";
  if (!ctx.hasLocation) return "where";
  const wanted: BookStep = q.step && q.step !== "done" ? q.step : ctx.skipWhere ? "when" : q.loc ? "when" : "where";
  if (wanted === "where") return "where";
  if (wanted === "when") return "when";
  if (!q.date || !q.time) return "when";
  if (wanted === "details") return "details";
  // reserve
  return ctx.detailsComplete ? "reserve" : "details";
}
