/**
 * The service name in the host header. PURE.
 */
import { addDays, ms, periodRunsOn, timeToMinutes, zonedToUtc } from "@/lib/domain/time";
import type { LocalDate, ServicePeriod, StaffSnapshot } from "@/lib/domain/types";

/** Start and end instants of a period on a business date (a close at or before the open rolls to the next morning). */
function periodWindow(p: ServicePeriod, date: LocalDate, tz: string): [number, number] {
  const start = ms(zonedToUtc(date, p.opensAt, tz));
  const nextDay = timeToMinutes(p.closesAt) <= timeToMinutes(p.opensAt);
  return [start, ms(zonedToUtc(nextDay ? addDays(date, 1) : date, p.closesAt, tz))];
}

/**
 * Service name for the header, named from the evening's bookings, not the weekday (E2):
 * the period running now; else, after the last close (late night, before the business day
 * ends), the period of tonight's latest booking; else the next period; other days: the
 * period that holds most of that day's bookings.
 */
export function periodLabel(snap: StaffSnapshot, date: LocalDate, nowMs: number | null): string {
  const tz = snap.config.location.timeZone;
  const periods = snap.config.servicePeriods
    .filter((p) => p.active !== false && periodRunsOn(p, date))
    .sort((a, b) => timeToMinutes(a.opensAt) - timeToMinutes(b.opensAt));
  if (periods.length === 0) return "Closed";
  const bookings = snap.reservations.filter(
    (r) => r.date === date && r.locationId === snap.config.location.id && r.status !== "cancelled",
  );
  const periodOf = (t: number) => periods.find((p) => {
    const [a, b] = periodWindow(p, date, tz);
    return t >= a && t < b;
  });
  if (date !== snap.today || nowMs === null) {
    const counts = new Map<string, number>();
    for (const r of bookings) {
      const p = periodOf(ms(r.startsAt));
      if (p) counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
    }
    const busiest = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return (busiest ? periods.find((p) => p.id === busiest[0]) : periods[0])?.name ?? periods[0].name;
  }
  const running = periodOf(nowMs);
  if (running) return running.name;
  const next = periods.find((p) => periodWindow(p, date, tz)[0] > nowMs);
  if (next) return next.name;
  // Past the last close: the service of tonight's latest booking that has started.
  const latest = bookings.filter((r) => ms(r.startsAt) <= nowMs).sort((a, b) => ms(b.startsAt) - ms(a.startsAt))[0];
  return (latest && periodOf(ms(latest.startsAt))?.name) || periods[periods.length - 1].name;
}
