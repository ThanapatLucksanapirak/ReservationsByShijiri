export type ClassValue =
  | string
  | number
  | null
  | undefined
  | false
  | ClassValue[]
  | { [className: string]: unknown };

/**
 * Join class names. Accepts strings, arrays and `{ "class": condition }` maps.
 * It does NOT de-duplicate conflicting Tailwind utilities: do not pass a class
 * that fights one the component already sets (ask for a prop instead).
 */
export function cn(...values: ClassValue[]): string {
  const out: string[] = [];
  for (const value of values) {
    if (!value && value !== 0) continue;
    if (typeof value === "string" || typeof value === "number") {
      out.push(String(value));
    } else if (Array.isArray(value)) {
      const inner = cn(...value);
      if (inner) out.push(inner);
    } else {
      for (const key of Object.keys(value)) {
        if (value[key]) out.push(key);
      }
    }
  }
  return out.join(" ");
}
