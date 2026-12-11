/**
 * Brand layer config (DESIGN.md "Brand layer"). The ONLY place brand assets are named.
 * When the owner's logo arrives, drop it in web/public/brand/ and set `logo` / `logoDark`.
 * Colour and display face are CSS tokens in globals.css: --brand-accent, --font-brand-display,
 * --brand-logo-height. Until then the wordmark is the plain text name (never an invented logo).
 */
export const brand = {
  name: "Shijiri",
  product: "Reservations",
  /** e.g. "/brand/logo.svg". null = text wordmark fallback. */
  logo: null as string | null,
  /** e.g. "/brand/logo-dark.svg". Falls back to `logo`. */
  logoDark: null as string | null,
} as const;
