/**
 * Guest tag normalisation and display (pure). Tags are free text on the guest
 * ("VIP", "Regular", "Allergy: shellfish", "Prefers window"); a few well-known
 * ones get a glyph and a status role.
 */
import type { IconName, StatusRole } from "@/components/ui";

export type TagKind = "vip" | "allergy" | "regular" | "other";

export const MAX_TAG_LENGTH = 40;
export const MAX_TAGS = 12;

export function tagKind(tag: string): TagKind {
  const t = tag.trim().toLowerCase();
  if (t === "vip") return "vip";
  if (t === "regular") return "regular";
  if (t === "allergy" || t.startsWith("allergy:") || t.startsWith("allergy ")) return "allergy";
  return "other";
}

/** "allergy: Shellfish" -> "Shellfish"; "" when the tag names no allergen. */
export function allergen(tag: string): string {
  const m = /^allergy\s*:?\s*(.*)$/i.exec(tag.trim());
  return m ? m[1].trim() : "";
}

function capitalise(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/**
 * Canonical spelling for storage: trims, collapses spaces, caps length;
 * "vip" -> "VIP", "regular" -> "Regular", "allergy shellfish" -> "Allergy: shellfish".
 * Returns "" for empty input.
 */
export function normalizeTag(input: string): string {
  const t = input.replace(/\s+/g, " ").trim().slice(0, MAX_TAG_LENGTH).trim();
  if (!t) return "";
  const kind = tagKind(t);
  if (kind === "vip") return "VIP";
  if (kind === "regular") return "Regular";
  if (kind === "allergy") {
    const a = allergen(t);
    return a ? `Allergy: ${a.toLowerCase()}` : "Allergy";
  }
  return t;
}

const sameTag = (a: string, b: string) => normalizeTag(a).toLowerCase() === normalizeTag(b).toLowerCase();

export function hasTag(tags: readonly string[], tag: string): boolean {
  return tags.some((t) => sameTag(t, tag));
}

/** Adds a normalised tag (no duplicates, case-insensitive; max MAX_TAGS). */
export function addTag(tags: readonly string[], input: string): string[] {
  const t = normalizeTag(input);
  if (!t || hasTag(tags, t) || tags.length >= MAX_TAGS) return [...tags];
  return [...tags, t];
}

export function removeTag(tags: readonly string[], tag: string): string[] {
  return tags.filter((t) => !sameTag(t, tag));
}

const ORDER: Record<TagKind, number> = { vip: 0, allergy: 1, regular: 2, other: 3 };

/** VIP, allergies, Regular, then the rest in their saved order. */
export function sortTags(tags: readonly string[]): string[] {
  return tags
    .map((t, i) => ({ t, i }))
    .sort((a, b) => ORDER[tagKind(a.t)] - ORDER[tagKind(b.t)] || a.i - b.i)
    .map((x) => x.t);
}

export interface TagDisplay {
  tag: string;
  kind: TagKind;
  /** Visible text: "VIP", "Shellfish allergy", "Regular", "Prefers window". */
  text: string;
  /** Compact visible text for pills in tight rows: "VIP", "Shellfish", "Regular". */
  short: string;
  /** Screen-reader suffix for the compact text (" allergy"), so the allergen is never announced bare. */
  srSuffix: string;
  icon: IconName | null;
  role: StatusRole;
}

export function tagDisplay(tag: string): TagDisplay {
  const kind = tagKind(tag);
  switch (kind) {
    case "vip":
      return { tag, kind, text: "VIP", short: "VIP", srSuffix: "", icon: "star", role: "alert-vip" };
    case "allergy": {
      const a = allergen(tag);
      return a
        ? { tag, kind, text: `${capitalise(a)} allergy`, short: capitalise(a), srSuffix: " allergy", icon: "leaf", role: "alert-allergy" }
        : { tag, kind, text: "Allergy", short: "Allergy", srSuffix: "", icon: "leaf", role: "alert-allergy" };
    }
    case "regular":
      return { tag, kind, text: "Regular", short: "Regular", srSuffix: "", icon: "user", role: "status-seated" };
    default:
      return { tag, kind, text: tag.trim(), short: tag.trim(), srSuffix: "", icon: null, role: "neutral" };
  }
}

/** First `max` display tags + how many are hidden. */
export function visibleTags(tags: readonly string[], max?: number): { shown: TagDisplay[]; hidden: number } {
  const sorted = sortTags(tags.filter((t) => t.trim()));
  const limit = max === undefined || max < 0 ? sorted.length : max;
  return { shown: sorted.slice(0, limit).map(tagDisplay), hidden: Math.max(0, sorted.length - limit) };
}
