/**
 * Step 3 (Details) form model: validation with the guest-flow copy, dietary
 * serialisation and the request body pieces. PURE.
 */
import { MAX_NOTE_LENGTH, normalizePhone, validateEmail, validateName, validatePhone } from "@/lib/domain";
import type { Occasion } from "@/lib/domain/types";

export const ALLERGIES = ["Shellfish", "Fish", "Tree nuts", "Peanuts", "Dairy", "Gluten", "Egg", "Soy", "Sesame"] as const;
export const PREFERENCES = ["Vegetarian", "Pescatarian", "Vegan", "No pork", "No alcohol"] as const;
export const KITCHEN_MAX = 300;

export const OCCASION_LABELS: Record<Occasion, string> = {
  none: "None",
  birthday: "Birthday",
  anniversary: "Anniversary",
  date: "Date night",
  business: "Business",
  celebration: "Celebration",
  other: "Something else",
};

export interface DetailsForm {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  forSomeoneElse: boolean;
  bookerName: string;
  occasion: Occasion;
  allergies: string[];
  preferences: string[];
  kitchen: string;
  notes: string;
  smsConsent: boolean;
}

export const EMPTY_DETAILS: DetailsForm = {
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  forSomeoneElse: false,
  bookerName: "",
  occasion: "none",
  allergies: [],
  preferences: [],
  kitchen: "",
  notes: "",
  smsConsent: false,
};

export type DetailsField =
  | "firstName"
  | "lastName"
  | "phone"
  | "email"
  | "bookerName"
  | "kitchen"
  | "notes";

export type DetailsErrors = Partial<Record<DetailsField, string>>;

/** Order used for "focus the first invalid field". */
export const DETAILS_FIELD_ORDER: DetailsField[] = [
  "firstName",
  "lastName",
  "phone",
  "email",
  "bookerName",
  "kitchen",
  "notes",
];

/** DOM id for each field (the page and the focus logic share these). */
export const DETAILS_FIELD_IDS: Record<DetailsField, string> = {
  firstName: "bk-first-name",
  lastName: "bk-last-name",
  phone: "bk-phone",
  email: "bk-email",
  bookerName: "bk-booker",
  kitchen: "bk-kitchen",
  notes: "bk-notes",
};

/** Validate with the domain validators, messages from guest-flow.md §3 Step 3. */
export function validateDetails(f: DetailsForm): DetailsErrors {
  const e: DetailsErrors = {};
  if (validateName(f.firstName, "first name")) {
    e.firstName = f.firstName.trim() ? "Please keep this under 60 characters." : "Enter a first name.";
  }
  if (validateName(f.lastName, "last name")) {
    e.lastName = f.lastName.trim() ? "Please keep this under 60 characters." : "Enter a last name.";
  }
  if (!f.phone.trim()) e.phone = "Enter a mobile number.";
  else if (validatePhone(f.phone)) e.phone = "Enter a mobile number with area code, like (555) 010-0199.";
  if (!f.email.trim()) e.email = "Enter an email address.";
  else if (validateEmail(f.email, true)) e.email = "Enter an email address like name@example.com.";
  if (f.forSomeoneElse && !f.bookerName.trim()) e.bookerName = "Enter your name.";
  if (f.kitchen.length > KITCHEN_MAX) e.kitchen = `Please keep this under ${KITCHEN_MAX} characters.`;
  if (serializeNotes(f).length > MAX_NOTE_LENGTH) e.notes = `Please keep this under ${MAX_NOTE_LENGTH} characters.`;
  return e;
}

export function firstInvalidField(errors: DetailsErrors): DetailsField | null {
  return DETAILS_FIELD_ORDER.find((k) => errors[k]) ?? null;
}

/** "Allergies: Shellfish, Tree nuts. Preferences: Vegetarian. Details: ..." (empty parts omitted, fixed order). */
export function serializeDietary(f: Pick<DetailsForm, "allergies" | "preferences" | "kitchen">): string {
  const parts: string[] = [];
  const allergies = ALLERGIES.filter((a) => f.allergies.includes(a));
  const prefs = PREFERENCES.filter((p) => f.preferences.includes(p));
  if (allergies.length) parts.push(`Allergies: ${allergies.join(", ")}.`);
  if (prefs.length) parts.push(`Preferences: ${prefs.join(", ")}.`);
  const details = f.kitchen.trim();
  if (details) parts.push(`Details: ${details}`);
  return parts.join(" ");
}

/** Notes, prefixed with "Booked by {name}." when booking for someone else. */
export function serializeNotes(f: Pick<DetailsForm, "forSomeoneElse" | "bookerName" | "notes">): string {
  const notes = f.notes.trim();
  if (f.forSomeoneElse && f.bookerName.trim()) {
    const by = `Booked by ${f.bookerName.trim()}.`;
    return notes ? `${by} ${notes}` : by;
  }
  return notes;
}

/** Map server VALIDATION keys ("guest.phone", "notes", ...) to form fields. */
export function mapServerFields(fields: Record<string, string>): {
  details: DetailsErrors;
  policyAgreed?: string;
  mockPayment?: string;
  other: string[];
} {
  const details: DetailsErrors = {};
  const out: { details: DetailsErrors; policyAgreed?: string; mockPayment?: string; other: string[] } = {
    details,
    other: [],
  };
  for (const [key, msg] of Object.entries(fields)) {
    switch (key) {
      case "guest.firstName":
        details.firstName = msg;
        break;
      case "guest.lastName":
        details.lastName = msg;
        break;
      case "guest.phone":
        details.phone = msg;
        break;
      case "guest.email":
        details.email = msg;
        break;
      case "dietary":
        details.kitchen = msg;
        break;
      case "notes":
        details.notes = msg;
        break;
      case "policyAgreed":
        out.policyAgreed = msg;
        break;
      case "mockPayment":
        out.mockPayment = msg;
        break;
      default:
        out.other.push(msg);
    }
  }
  return out;
}

/** Pretty phone on blur for US numbers; "+" international numbers are left alone. */
export function prettifyPhone(input: string): string {
  const trimmed = input.trim();
  if (trimmed.startsWith("+") && !trimmed.startsWith("+1")) return trimmed;
  const n = normalizePhone(trimmed);
  if (!n || !n.startsWith("+1") || n.length !== 12) return input;
  const d = n.slice(2);
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
