/**
 * Business days. PURE.
 *
 * A restaurant's "day" does not end at midnight when service runs late, and a
 * party seated at 00:30 after a late service still belongs to the evening
 * before. A business day `d` therefore ends at the LATER of local midnight
 * after `d` and the latest closing time of the service periods running on `d`
 * (a period whose closesAt is not after its opensAt closes the next morning).
 */
import { addDays, localDateOf, ms, periodRunsOn, timeToMinutes, zonedToUtc } from "./time";
import type { ISODateTime, LocalDate, LocalTime, LocationConfig, ServicePeriod } from "./types";

/** Instant of a period's local time on `date`, rolled to the next day when it is before the period opens. */
function periodTimeMs(p: ServicePeriod, date: LocalDate, time: LocalTime, tz: string): number {
  const nextDay = timeToMinutes(time) < timeToMinutes(p.opensAt);
  return ms(zonedToUtc(nextDay ? addDays(date, 1) : date, time, tz));
}

/** Latest closing instant of the periods that run on `date` (null when closed that day). */
export function serviceCloseMs(cfg: LocationConfig, date: LocalDate): number | null {
  const tz = cfg.location.timeZone;
  let best: number | null = null;
  for (const p of cfg.servicePeriods) {
    if (!periodRunsOn(p, date)) continue;
    const t = periodTimeMs(p, date, p.closesAt, tz);
    if (best === null || t > best) best = t;
  }
  return best;
}

/** Latest last-seating instant of the periods that run on `date` (null when closed that day). */
export function lastSeatingMs(cfg: LocationConfig, date: LocalDate): number | null {
  const tz = cfg.location.timeZone;
  let best: number | null = null;
  for (const p of cfg.servicePeriods) {
    if (!periodRunsOn(p, date)) continue;
    const t = periodTimeMs(p, date, p.lastSeating, tz);
    if (best === null || t > best) best = t;
  }
  return best;
}

/** The instant business day `date` is over: max(local midnight after it, its latest service close). */
export function businessDayEndMs(cfg: LocationConfig, date: LocalDate): number {
  const midnight = ms(zonedToUtc(addDays(date, 1), "00:00", cfg.location.timeZone));
  const close = serviceCloseMs(cfg, date);
  return close === null ? midnight : Math.max(midnight, close);
}

/** The instant business day `date` starts (= the end of the day before). */
export function businessDayStartMs(cfg: LocationConfig, date: LocalDate): number {
  return businessDayEndMs(cfg, addDays(date, -1));
}

/** The business day an instant belongs to. */
export function businessDateOf(cfg: LocationConfig, t: ISODateTime | number): LocalDate {
  const local = localDateOf(t, cfg.location.timeZone);
  const prev = addDays(local, -1);
  return ms(t) < businessDayEndMs(cfg, prev) ? prev : local;
}

/** True when the instant belongs to a business day that is already over at `now`. */
export function isFromEarlierBusinessDay(cfg: LocationConfig, t: ISODateTime | number, now: ISODateTime | number): boolean {
  return businessDateOf(cfg, t) < businessDateOf(cfg, now);
}
