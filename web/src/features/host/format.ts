/**
 * Host-stand text helpers. PURE (no React, no clock): pass minutes in.
 */

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Turn countdown for a seated table: 85 -> "1:25 left", -8 -> "+0:08 over", 0 -> "0:00 left". */
export function formatCountdown(minutesRemaining: number): string {
  const m = Math.round(minutesRemaining);
  const abs = Math.abs(m);
  const text = `${Math.floor(abs / 60)}:${pad2(abs % 60)}`;
  return m < 0 ? `+${text} over` : `${text} left`;
}

/** Spoken duration for screen readers: 85 -> "1 hour 25 minutes", 1 -> "1 minute", 120 -> "2 hours". */
export function spokenDuration(minutes: number): string {
  const m = Math.max(0, Math.round(Math.abs(minutes)));
  const h = Math.floor(m / 60);
  const r = m % 60;
  const hours = h === 0 ? "" : `${h} ${h === 1 ? "hour" : "hours"}`;
  const mins = r === 0 ? "" : `${r} ${r === 1 ? "minute" : "minutes"}`;
  if (!hours && !mins) return "0 minutes";
  return [hours, mins].filter(Boolean).join(" ");
}

/** "1 hour 25 minutes left" / "8 minutes over" / "time is up". */
export function spokenCountdown(minutesRemaining: number): string {
  const m = Math.round(minutesRemaining);
  if (m === 0) return "time is up";
  return m > 0 ? `${spokenDuration(m)} left` : `${spokenDuration(-m)} over`;
}

/** Compact duration for tight labels: 125 -> "2 h 05 m", 50 -> "50 min", 120 -> "2 h". */
export function compactDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  if (r === 0) return `${h} h`;
  return `${h} h ${pad2(r)} m`;
}

/** Last word of a display name ("Ava Martin" -> "Martin"); keeps "Walk-in · 2" style names whole. */
export function surname(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "Guest";
  if (/walk-?in/i.test(trimmed)) return trimmed;
  const parts = trimmed.split(/\s+/);
  return parts[parts.length - 1];
}

/** "party of 4" / "party of 1". */
export function partyPhrase(n: number): string {
  return `party of ${n}`;
}

/** Digits only, for phone matching. */
export function digitsOf(s: string | null | undefined): string {
  return (s ?? "").replace(/\D/g, "");
}

/**
 * Does a search query match a guest / reservation? Name (any part, case-insensitive),
 * phone (3+ digits anywhere in the number) or reservation code ("SHJ-4F7K", with or without dash).
 */
export function matchesSearch(
  query: string,
  fields: { name: string; phone?: string | null; code?: string | null },
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (fields.name.toLowerCase().includes(q)) return true;
  const qDigits = digitsOf(q);
  if (qDigits.length >= 3 && /^[\d\s()+-]+$/.test(q) && digitsOf(fields.phone).includes(qDigits)) return true;
  // Codes look like "SHJ-4F7K": only try them when the query could be one (a digit or the prefix),
  // so a name search never hits a random code.
  if (fields.code && (/\d/.test(q) || q.startsWith("shj"))) {
    const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (bare(q).length >= 3 && bare(fields.code).includes(bare(q))) return true;
  }
  return false;
}
