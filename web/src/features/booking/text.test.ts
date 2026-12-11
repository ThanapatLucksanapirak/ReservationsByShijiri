import { describe, expect, it } from "vitest";
import type { PublicHours, SlotOption } from "@/lib/domain/types";
import {
  confirmationDay,
  confirmationHeadline,
  formatTurn,
  freeCancelReminder,
  groupSlotsByPeriod,
  isClosedDay,
  policyCopy,
  sellOutNote,
  stripDates,
  zoneCity,
} from "./text";
import {
  EMPTY_DETAILS,
  firstInvalidField,
  mapServerFields,
  prettifyPhone,
  serializeDietary,
  serializeNotes,
  validateDetails,
} from "./details";

const hours: PublicHours[] = [
  { name: "Dinner", weekdays: [0, 1, 2, 3, 4, 5, 6], opensAt: "17:00", closesAt: "23:00", firstSeating: "17:00", lastSeating: "21:00" },
  { name: "Weekend Lunch", weekdays: [0, 6], opensAt: "11:30", closesAt: "15:30", firstSeating: "11:30", lastSeating: "13:30" },
];
const slot = (localTime: string, sp: string, startsAt: string): SlotOption => ({
  startsAt,
  localTime,
  label: localTime,
  servicePeriodId: sp,
  servicePeriodName: "",
  durationMin: 120,
  available: true,
  reason: null,
});

describe("text helpers", () => {
  it("formats the turn length", () => {
    expect(formatTurn(120)).toBe("2 hours");
    expect(formatTurn(150)).toBe("2½ hours");
    expect(formatTurn(60)).toBe("1 hour");
    expect(formatTurn(105)).toBe("1 hour 45 minutes");
  });
  it("groups slots by service period in time order", () => {
    const g = groupSlotsByPeriod(
      [slot("17:00", "sp_dinner", "2026-12-12T22:00:00Z"), slot("11:30", "sp_lunch", "2026-12-12T16:30:00Z")],
      hours,
      "2026-12-12",
    );
    expect(g.map((x) => x.label)).toEqual(["Lunch", "Dinner"]);
  });
  it("builds the date strip within the booking window", () => {
    expect(stripDates("2026-12-10", "2027-02-08")).toHaveLength(14);
    expect(stripDates("2026-12-10", "2026-12-12")).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
  });
  it("knows closed days and zone names", () => {
    expect(isClosedDay("2026-12-14", [{ ...hours[0], weekdays: [2, 3, 4, 5, 6] }])).toBe(true);
    expect(zoneCity("America/New_York")).toBe("New York");
  });
  it("words the confirmation day", () => {
    expect(confirmationDay("2026-12-10", "2026-12-10")).toBe("tonight");
    expect(confirmationDay("2026-12-11", "2026-12-10")).toBe("tomorrow");
    expect(confirmationDay("2026-12-12", "2026-12-10")).toBe("Saturday");
    expect(confirmationDay("2026-12-19", "2026-12-10")).toBe("Saturday, December 19");
  });
  it("writes the confirmation headline (usability-13)", () => {
    expect(confirmationHeadline("Aiko", "Friday")).toBe("Your table is set for Friday, Aiko.");
    expect(confirmationHeadline("Aiko", "tonight")).toBe("Your table is set for tonight, Aiko.");
    expect(confirmationHeadline("Ana")).toBe("Your table is set, Ana.");
    expect(confirmationHeadline("  ", "tomorrow")).toBe("Your table is set for tomorrow.");
  });
  it("matches the sell-out note to the count (usability-07)", () => {
    expect(sellOutNote(1, "2026-12-10", "2026-12-10")).toBe("1 time left today");
    expect(sellOutNote(3, "2026-12-10", "2026-12-10")).toBe("A few times remain today");
    expect(sellOutNote(2, "2026-12-12", "2026-12-10")).toBe("A few times remain on Saturday");
    expect(sellOutNote(0, "2026-12-10", "2026-12-10")).toBeNull();
    expect(sellOutNote(4, "2026-12-10", "2026-12-10")).toBeNull();
  });
  it("says the free-cancel window ended instead of naming a past date", () => {
    const hold = {
      kind: "card_hold" as const,
      status: "card_saved" as const,
      amountCents: 5000,
      cardLabel: null,
      mockRef: null,
      amountPerGuestCents: 2500,
      cancelWindowHours: 24,
      feePending: false,
    };
    const until = "2026-12-10T23:00:00.000Z";
    expect(freeCancelReminder(hold, until, "America/New_York")).toBe(
      "Free cancellation until Thursday, December 10 at 6:00 PM.",
    );
    expect(freeCancelReminder(hold, until, "America/New_York", false)).toBe(
      "Free cancellation ended Thursday, December 10 at 6:00 PM.",
    );
    // G1: booked after the window had already closed -> no past date, just the deal.
    expect(freeCancelReminder(hold, until, "America/New_York", false, "2026-12-11T01:00:00.000Z")).toBe(
      "This booking is inside 24 hours, so the $25 per guest fee applies if you cancel or don't arrive.",
    );
    // Booked earlier, window since closed -> still names the ended date.
    expect(freeCancelReminder(hold, until, "America/New_York", false, "2026-12-01T01:00:00.000Z")).toBe(
      "Free cancellation ended Thursday, December 10 at 6:00 PM.",
    );
  });
  it("computes the policy total and deadline in the location zone", () => {
    const hold = policyCopy({
      kind: "card_hold",
      amountPerGuestCents: 2500,
      cancelWindowHours: 24,
      partySize: 2,
      startsAt: "2026-12-13T00:30:00.000Z", // Sat Dec 12, 7:30 PM New York
      timeZone: "America/New_York",
      now: new Date("2026-12-10T22:40:00Z"),
    });
    expect(hold.totalLine).toContain("$50 for 2 guests");
    expect(hold.deadlineLine).toBe("You can change or cancel free of charge until Friday, December 11 at 7:30 PM.");
    const dep = policyCopy({
      kind: "deposit",
      amountPerGuestCents: 2000,
      cancelWindowHours: 48,
      partySize: 6,
      startsAt: "2026-12-11T00:30:00.000Z",
      timeZone: "America/New_York",
      now: new Date("2026-12-10T22:40:00Z"),
    });
    expect(dep.buttonLabel).toBe("Pay $120 and reserve");
    expect(dep.deadlineLine).toBe("This reservation is within 48 hours, so the deposit is non-refundable.");
  });
});

describe("details form", () => {
  it("validates with guest copy and finds the first invalid field", () => {
    const e = validateDetails({ ...EMPTY_DETAILS, phone: "12", email: "x@" });
    expect(e.firstName).toBe("Enter a first name.");
    expect(e.phone).toMatch(/area code/);
    expect(e.email).toMatch(/name@example.com/);
    expect(firstInvalidField(e)).toBe("firstName");
    const ok = validateDetails({ ...EMPTY_DETAILS, firstName: "Ada", lastName: "Park", phone: "212 555 0142", email: "a@b.co" });
    expect(ok).toEqual({});
    expect(validateDetails({ ...EMPTY_DETAILS, forSomeoneElse: true }).bookerName).toBe("Enter your name.");
  });
  it("serialises dietary and notes in a fixed order", () => {
    expect(serializeDietary({ allergies: ["Tree nuts", "Shellfish"], preferences: ["Vegan"], kitchen: " broth too " })).toBe(
      "Allergies: Shellfish, Tree nuts. Preferences: Vegan. Details: broth too",
    );
    expect(serializeDietary({ allergies: [], preferences: [], kitchen: "" })).toBe("");
    expect(serializeNotes({ forSomeoneElse: true, bookerName: "Kim", notes: "Window please" })).toBe("Booked by Kim. Window please");
    expect(serializeNotes({ forSomeoneElse: false, bookerName: "Kim", notes: " hi " })).toBe("hi");
  });
  it("maps server field keys back", () => {
    const m = mapServerFields({ "guest.phone": "bad", policyAgreed: "agree", mockPayment: "card", x: "y" });
    expect(m.details.phone).toBe("bad");
    expect(m.policyAgreed).toBe("agree");
    expect(m.mockPayment).toBe("card");
    expect(m.other).toEqual(["y"]);
  });
  it("prettifies US phones only", () => {
    expect(prettifyPhone("2125550142")).toBe("(212) 555-0142");
    expect(prettifyPhone("+44 20 7946 0958")).toBe("+44 20 7946 0958");
    expect(prettifyPhone("12")).toBe("12");
  });
});
