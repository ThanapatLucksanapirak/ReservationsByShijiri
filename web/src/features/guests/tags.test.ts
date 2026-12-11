import { describe, expect, it } from "vitest";
import { addTag, allergen, hasTag, normalizeTag, removeTag, sortTags, tagDisplay, tagKind, visibleTags, MAX_TAGS } from "./tags";

describe("tag normalisation", () => {
  it("recognises well-known tags in any case", () => {
    expect(tagKind("vip")).toBe("vip");
    expect(tagKind(" Regular ")).toBe("regular");
    expect(tagKind("Allergy: shellfish")).toBe("allergy");
    expect(tagKind("allergy peanuts")).toBe("allergy");
    expect(tagKind("Allergic to fun")).toBe("other");
    expect(tagKind("Prefers window")).toBe("other");
  });

  it("canonical spelling", () => {
    expect(normalizeTag("  vip ")).toBe("VIP");
    expect(normalizeTag("REGULAR")).toBe("Regular");
    expect(normalizeTag("allergy:  Shellfish")).toBe("Allergy: shellfish");
    expect(normalizeTag("Allergy peanuts")).toBe("Allergy: peanuts");
    expect(normalizeTag("allergy")).toBe("Allergy");
    expect(normalizeTag("allergy: ")).toBe("Allergy");
    expect(normalizeTag("  prefers   the window ")).toBe("prefers the window");
    expect(normalizeTag("   ")).toBe("");
    expect(normalizeTag("x".repeat(80))).toHaveLength(40);
    expect(allergen("Allergy: tree nuts")).toBe("tree nuts");
  });

  it("add / remove without duplicates", () => {
    expect(addTag(["VIP"], "vip")).toEqual(["VIP"]);
    expect(addTag(["VIP"], "allergy: Sesame")).toEqual(["VIP", "Allergy: sesame"]);
    expect(addTag([], "  ")).toEqual([]);
    expect(removeTag(["VIP", "Allergy: sesame"], "allergy: SESAME")).toEqual(["VIP"]);
    expect(hasTag(["Regular"], "regular")).toBe(true);
    const many = Array.from({ length: MAX_TAGS }, (_, i) => `t${i}`);
    expect(addTag(many, "one more")).toHaveLength(MAX_TAGS);
  });

  it("sorts VIP, allergies, Regular, then the rest in saved order", () => {
    expect(sortTags(["Window", "Regular", "Allergy: nuts", "VIP", "Birthday"])).toEqual([
      "VIP",
      "Allergy: nuts",
      "Regular",
      "Window",
      "Birthday",
    ]);
  });
});

describe("tag display", () => {
  it("glyph + text, allergen words not just 'Allergy'", () => {
    expect(tagDisplay("VIP")).toMatchObject({ text: "VIP", icon: "star", role: "alert-vip" });
    expect(tagDisplay("Allergy: shellfish")).toMatchObject({
      text: "Shellfish allergy",
      short: "Shellfish",
      srSuffix: " allergy",
      icon: "leaf",
      role: "alert-allergy",
    });
    expect(tagDisplay("Allergy")).toMatchObject({ text: "Allergy", short: "Allergy" });
    expect(tagDisplay("Regular")).toMatchObject({ icon: "user", role: "status-seated" });
    expect(tagDisplay("Window")).toMatchObject({ icon: null, role: "neutral", text: "Window" });
  });

  it("max then +N", () => {
    const v = visibleTags(["Window", "VIP", "Regular"], 2);
    expect(v.shown.map((d) => d.text)).toEqual(["VIP", "Regular"]);
    expect(v.hidden).toBe(1);
    expect(visibleTags(["VIP"]).hidden).toBe(0);
    expect(visibleTags(["", " "], 2)).toEqual({ shown: [], hidden: 0 });
  });
});
