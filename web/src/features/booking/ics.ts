/**
 * iCalendar (.ics, RFC 5545) for "Add to calendar". PURE: build the text here,
 * download it with `downloadIcs` (browser only).
 */

export interface IcsEvent {
  /** Globally unique id, e.g. "SHJ-4F7K@shijiri.demo". */
  uid: string;
  startsAt: string; // ISO instant
  endsAt: string; // ISO instant
  summary: string;
  location?: string;
  description?: string;
  url?: string;
  /** DTSTAMP; defaults to now. */
  stamp?: string | Date;
}

/** "2026-12-12T00:30:00.000Z" -> "20261212T003000Z" */
export function icsDateTime(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid date: ${String(value)}`);
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Escape TEXT values: backslash, semicolon, comma and newlines. */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

const encoder = new TextEncoder();

/**
 * Fold a content line at 75 octets (UTF-8); continuation lines start with one
 * space, which counts toward their 75. Never splits a multi-byte character.
 */
export function foldIcsLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let currentBytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = encoder.encode(ch).length;
    if (currentBytes + b > limit) {
      parts.push(current);
      current = "";
      currentBytes = 0;
      limit = 74; // the leading space takes one octet
    }
    current += ch;
    currentBytes += b;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function buildIcs(ev: IcsEvent): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Shijiri Reservations//Demo//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(ev.uid)}`,
    `DTSTAMP:${icsDateTime(ev.stamp ?? new Date())}`,
    `DTSTART:${icsDateTime(ev.startsAt)}`,
    `DTEND:${icsDateTime(ev.endsAt)}`,
    `SUMMARY:${escapeIcsText(ev.summary)}`,
  ];
  if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
  if (ev.description) lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
  if (ev.url) lines.push(`URL:${ev.url}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

/** Google Calendar "create event" link for the same event. */
export function googleCalendarUrl(ev: IcsEvent): string {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.summary,
    dates: `${icsDateTime(ev.startsAt)}/${icsDateTime(ev.endsAt)}`,
  });
  if (ev.location) p.set("location", ev.location);
  if (ev.description) p.set("details", ev.description);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** Browser only: save the .ics through a Blob link. */
export function downloadIcs(filename: string, ics: string): void {
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
