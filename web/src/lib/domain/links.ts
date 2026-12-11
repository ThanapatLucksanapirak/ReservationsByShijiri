/**
 * G8: guest texts carry absolute links (a phone can't open "/r/..."). The origin is
 * deployment config (GUEST_LINK_ORIGIN, server only); the fallback is a reserved
 * .example host, never a real domain.
 */
export const DEFAULT_GUEST_LINK_ORIGIN = "https://reservations.example";

export function guestLinkOrigin(): string {
  const env = typeof process !== "undefined" ? process.env.GUEST_LINK_ORIGIN : undefined;
  return (env || DEFAULT_GUEST_LINK_ORIGIN).replace(/\/+$/, "");
}

/** "/r/abc" -> "https://reservations.example/r/abc" */
export function guestLink(path: string): string {
  return `${guestLinkOrigin()}${path.startsWith("/") ? path : `/${path}`}`;
}
