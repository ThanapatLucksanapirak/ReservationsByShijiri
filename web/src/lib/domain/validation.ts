/**
 * Input validators returning field errors. PURE.
 */
import { seatingUnits } from "./scoring";
import { isLocalTime, isValidTimeZone, timeToMinutes } from "./time";
import type { FieldErrors, GuestInput, LocationConfig, Occasion } from "./types";

export const OCCASIONS: readonly Occasion[] = [
  "none",
  "birthday",
  "anniversary",
  "date",
  "business",
  "celebration",
  "other",
];

export const MAX_NOTE_LENGTH = 500;
export const MAX_NAME_LENGTH = 60;
/** Absolute ceiling for any party size field. */
export const MAX_PARTY_SIZE = 40;

/**
 * "+15550100142" for US 10-digit numbers ("(555) 010-0142", "555.010.0142",
 * "1 555 010 0142"); international numbers must start with "+". null = invalid.
 */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!/^[+\d\s().-]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

export function validatePhone(input: unknown): string | null {
  if (typeof input !== "string" || input.trim() === "") return "Enter a phone number.";
  return normalizePhone(input) ? null : "Enter a valid phone number, for example (555) 010-0142.";
}

export function validateEmail(input: unknown, required = false): string | null {
  if (input === null || input === undefined || (typeof input === "string" && input.trim() === "")) {
    return required ? "Enter an email address." : null;
  }
  if (typeof input !== "string") return "Enter a valid email address.";
  const v = input.trim();
  if (v.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
    return "Enter a valid email address, for example name@example.com.";
  }
  return null;
}

export function validateName(input: unknown, label: string, required = true): string | null {
  if (typeof input !== "string" || input.trim() === "") return required ? `Enter a ${label}.` : null;
  if (input.trim().length > MAX_NAME_LENGTH) return `Keep the ${label} under ${MAX_NAME_LENGTH} characters.`;
  return null;
}

export function validatePartySize(input: unknown, min = 1, max = MAX_PARTY_SIZE): string | null {
  if (typeof input !== "number" || !Number.isInteger(input)) return "Party size must be a whole number.";
  if (input < min) return `Party size must be at least ${min}.`;
  if (input > max) return `Party size must be ${max} or fewer.`;
  return null;
}

export function validateText(input: unknown, label: string, max = MAX_NOTE_LENGTH): string | null {
  if (input === undefined || input === null || input === "") return null;
  if (typeof input !== "string") return `${label} must be text.`;
  if (input.length > max) return `Keep ${label.toLowerCase()} under ${max} characters.`;
  return null;
}

export function validateOccasion(input: unknown): string | null {
  if (input === undefined || input === null) return null;
  return OCCASIONS.includes(input as Occasion) ? null : "Choose an occasion from the list.";
}

/** Errors keyed "guest.firstName", "guest.phone", ... */
export function validateGuestInput(
  guest: Partial<GuestInput> | null | undefined,
  opts: { requireLastName?: boolean; requireEmail?: boolean; requirePhone?: boolean } = {},
): FieldErrors {
  const errors: FieldErrors = {};
  const g = guest ?? {};
  const add = (key: string, message: string | null) => {
    if (message) errors[`guest.${key}`] = message;
  };
  add("firstName", validateName(g.firstName, "first name"));
  add("lastName", validateName(g.lastName, "last name", opts.requireLastName ?? true));
  if (opts.requirePhone ?? true) add("phone", validatePhone(g.phone));
  else if (typeof g.phone === "string" && g.phone.trim() !== "") add("phone", validatePhone(g.phone));
  add("email", validateEmail(g.email, opts.requireEmail ?? false));
  return errors;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const isNonNegInt = (v: unknown): v is number => isInt(v) && v >= 0;

/**
 * Sanity checks for a whole location config. Keys are paths such as
 * "tables[2].maxSeats" or "turnTimeRules"; values are messages for the admin.
 */
export function validateConfig(cfg: LocationConfig): FieldErrors {
  const e: FieldErrors = {};
  const { location } = cfg;

  if (!location.name || location.name.trim() === "") e["location.name"] = "Enter a location name.";
  if (!isValidTimeZone(location.timeZone)) e["location.timeZone"] = "Choose a valid time zone.";

  // Areas
  if (cfg.areas.length === 0) e["areas"] = "Add at least one area.";
  const areaIds = new Set(cfg.areas.map((a) => a.id));
  cfg.areas.forEach((a, i) => {
    if (!a.name || a.name.trim() === "") e[`areas[${i}].name`] = "Enter an area name.";
  });

  // Tables
  const tableIds = new Set<string>();
  const tableNames = new Set<string>();
  cfg.tables.forEach((t, i) => {
    const p = `tables[${i}]`;
    if (!t.name || t.name.trim() === "") e[`${p}.name`] = "Enter a table name.";
    else if (tableNames.has(t.name.trim().toLowerCase())) e[`${p}.name`] = `Table name "${t.name}" is used twice.`;
    tableNames.add((t.name ?? "").trim().toLowerCase());
    if (tableIds.has(t.id)) e[`${p}.id`] = "Duplicate table id.";
    tableIds.add(t.id);
    if (!areaIds.has(t.areaId)) e[`${p}.areaId`] = `${t.name || "Table"}: choose an area that exists.`;
    if (!isInt(t.minSeats) || t.minSeats < 1) e[`${p}.minSeats`] = `${t.name}: minimum seats must be 1 or more.`;
    if (!isInt(t.maxSeats) || t.maxSeats < 1 || t.maxSeats > MAX_PARTY_SIZE) {
      e[`${p}.maxSeats`] = `${t.name}: maximum seats must be between 1 and ${MAX_PARTY_SIZE}.`;
    } else if (isInt(t.minSeats) && t.minSeats > t.maxSeats) {
      e[`${p}.minSeats`] = `${t.name}: minimum seats cannot be more than maximum seats.`;
    }
    if (!isNonNegInt(t.priority)) e[`${p}.priority`] = `${t.name}: priority must be 0 or more.`;
  });

  // Combinations
  cfg.combinations.forEach((c, i) => {
    const p = `combinations[${i}]`;
    const label = c.name || `Combination ${i + 1}`;
    if (!Array.isArray(c.tableIds) || c.tableIds.length < 2) {
      e[`${p}.tableIds`] = `${label}: a combination needs at least two tables.`;
    } else if (new Set(c.tableIds).size !== c.tableIds.length) {
      e[`${p}.tableIds`] = `${label}: a table is listed twice.`;
    } else if (c.tableIds.some((id) => !tableIds.has(id))) {
      e[`${p}.tableIds`] = `${label}: it uses a table that no longer exists.`;
    }
    if (!isInt(c.minSeats) || c.minSeats < 1) e[`${p}.minSeats`] = `${label}: minimum seats must be 1 or more.`;
    if (!isInt(c.maxSeats) || c.maxSeats < 1 || c.maxSeats > MAX_PARTY_SIZE) {
      e[`${p}.maxSeats`] = `${label}: maximum seats must be between 1 and ${MAX_PARTY_SIZE}.`;
    } else if (isInt(c.minSeats) && c.minSeats > c.maxSeats) {
      e[`${p}.minSeats`] = `${label}: minimum seats cannot be more than maximum seats.`;
    }
  });

  // Service periods
  cfg.servicePeriods.forEach((s, i) => {
    const p = `servicePeriods[${i}]`;
    const label = s.name || `Service period ${i + 1}`;
    if (!s.name || s.name.trim() === "") e[`${p}.name`] = "Enter a name, for example Dinner.";
    if (!Array.isArray(s.weekdays) || s.weekdays.some((d) => !isInt(d) || d < 0 || d > 6)) {
      e[`${p}.weekdays`] = `${label}: choose valid days.`;
    }
    const times = [s.opensAt, s.firstSeating, s.lastSeating, s.closesAt];
    if (!times.every(isLocalTime)) {
      e[`${p}.opensAt`] = `${label}: times must look like 17:00.`;
    } else {
      const [open, first, last, close] = times.map(timeToMinutes);
      if (close <= open) e[`${p}.closesAt`] = `${label}: closing time must be after opening time.`;
      if (first < open) e[`${p}.firstSeating`] = `${label}: first seating cannot be before opening.`;
      if (last < first) e[`${p}.lastSeating`] = `${label}: last seating cannot be before first seating.`;
      else if (last > close) e[`${p}.lastSeating`] = `${label}: last seating must be within opening hours.`;
    }
    if (!isInt(s.slotIntervalMin) || s.slotIntervalMin < 5 || s.slotIntervalMin > 120) {
      e[`${p}.slotIntervalMin`] = `${label}: slot length must be between 5 and 120 minutes.`;
    }
    if (s.maxCoversPerSlot !== null && (!isInt(s.maxCoversPerSlot) || s.maxCoversPerSlot < 1)) {
      e[`${p}.maxCoversPerSlot`] = `${label}: covers per slot must be 1 or more, or empty for no limit.`;
    }
    if (s.maxPartiesPerSlot !== null && (!isInt(s.maxPartiesPerSlot) || s.maxPartiesPerSlot < 1)) {
      e[`${p}.maxPartiesPerSlot`] = `${label}: parties per slot must be 1 or more, or empty for no limit.`;
    }
  });

  // Turn times must cover 1..N (largest seatable party) without gaps or overlaps.
  const largest = Math.max(1, ...seatingUnits(cfg).map((u) => u.maxSeats));
  const rules = [...cfg.turnTimeRules].sort((a, b) => a.minParty - b.minParty);
  if (rules.length === 0) {
    e["turnTimeRules"] = "Add at least one turn time.";
  } else {
    rules.forEach((r) => {
      const i = cfg.turnTimeRules.indexOf(r);
      if (!isInt(r.minParty) || !isInt(r.maxParty) || r.minParty < 1 || r.maxParty < r.minParty) {
        e[`turnTimeRules[${i}].minParty`] = "Party range is not valid.";
      }
      if (!isInt(r.minutes) || r.minutes < 15 || r.minutes > 600) {
        e[`turnTimeRules[${i}].minutes`] = "Turn time must be between 15 and 600 minutes.";
      }
    });
    if (rules[0].minParty !== 1) e["turnTimeRules"] = "Turn times must start at a party of 1.";
    for (let i = 1; i < rules.length && !e["turnTimeRules"]; i++) {
      if (rules[i].minParty > rules[i - 1].maxParty + 1) {
        e["turnTimeRules"] = `Turn times have a gap: no rule for a party of ${rules[i - 1].maxParty + 1}.`;
      } else if (rules[i].minParty <= rules[i - 1].maxParty) {
        e["turnTimeRules"] = `Turn times overlap at a party of ${rules[i].minParty}.`;
      }
    }
    if (!e["turnTimeRules"] && rules[rules.length - 1].maxParty < largest) {
      e["turnTimeRules"] = `Turn times stop at ${rules[rules.length - 1].maxParty} guests but tables seat up to ${largest}.`;
    }
  }

  // Booking rules
  const b = cfg.bookingRules;
  const br = (key: keyof typeof b, ok: boolean, message: string) => {
    if (!ok) e[`bookingRules.${key}`] = message;
  };
  br("bookingWindowDays", isInt(b.bookingWindowDays) && b.bookingWindowDays >= 1 && b.bookingWindowDays <= 365, "Booking window must be 1 to 365 days.");
  br("minPartySize", isInt(b.minPartySize) && b.minPartySize >= 1, "Smallest party must be 1 or more.");
  br(
    "maxOnlinePartySize",
    isInt(b.maxOnlinePartySize) && b.maxOnlinePartySize >= (isInt(b.minPartySize) ? b.minPartySize : 1) && b.maxOnlinePartySize <= MAX_PARTY_SIZE,
    `Largest online party must be between the smallest party and ${MAX_PARTY_SIZE}.`,
  );
  br("sameDayCutoffMin", isNonNegInt(b.sameDayCutoffMin) && b.sameDayCutoffMin <= 1440, "Same-day cutoff must be 0 to 1440 minutes.");
  br("bufferMin", isNonNegInt(b.bufferMin) && b.bufferMin <= 120, "Buffer must be 0 to 120 minutes.");
  br("holdReleaseMin", isNonNegInt(b.holdReleaseMin), "Hold release must be 0 or more minutes.");
  br("lateAlertMin", isNonNegInt(b.lateAlertMin), "Late alert must be 0 or more minutes.");
  br("noShowGraceMin", isNonNegInt(b.noShowGraceMin), "No-show grace must be 0 or more minutes.");
  br("overTurnAlertMin", isNonNegInt(b.overTurnAlertMin), "Over-turn alert must be 0 or more minutes.");
  br("conflictLookaheadMin", isNonNegInt(b.conflictLookaheadMin), "Conflict look-ahead must be 0 or more minutes.");
  br("waitlistNotifyGraceMin", isNonNegInt(b.waitlistNotifyGraceMin), "Waitlist grace must be 0 or more minutes.");
  br("arrivedWaitAlertMin", isNonNegInt(b.arrivedWaitAlertMin), "Waiting-at-the-stand alert must be 0 or more minutes.");
  br("nearFitMin", isNonNegInt(b.nearFitMin) && b.nearFitMin <= 60, "Near fit must be 0 to 60 minutes.");

  // Payment rules
  cfg.paymentRules.forEach((r, i) => {
    const p = `paymentRules[${i}]`;
    const label = r.name || `Payment rule ${i + 1}`;
    if (!["none", "card_hold", "deposit"].includes(r.kind)) e[`${p}.kind`] = `${label}: choose a rule type.`;
    if (!isInt(r.minParty) || r.minParty < 1) e[`${p}.minParty`] = `${label}: smallest party must be 1 or more.`;
    if (r.maxParty !== null && (!isInt(r.maxParty) || r.maxParty < r.minParty)) {
      e[`${p}.maxParty`] = `${label}: largest party cannot be below the smallest.`;
    }
    if (!isNonNegInt(r.amountPerGuestCents)) e[`${p}.amountPerGuestCents`] = `${label}: amount must be 0 or more.`;
    else if (r.kind !== "none" && r.amountPerGuestCents === 0) e[`${p}.amountPerGuestCents`] = `${label}: enter an amount per guest.`;
    if (!isNonNegInt(r.cancelWindowHours) || r.cancelWindowHours > 720) {
      e[`${p}.cancelWindowHours`] = `${label}: cancellation window must be 0 to 720 hours.`;
    }
    if (r.weekdays !== null && (!Array.isArray(r.weekdays) || r.weekdays.some((d) => !isInt(d) || d < 0 || d > 6))) {
      e[`${p}.weekdays`] = `${label}: choose valid days.`;
    }
  });

  return e;
}
