/**
 * Route-handler helpers. Standard Request/Response only (no next/server), so
 * handlers can be called directly from vitest.
 *
 * Errors are always `{ error: { code, message, details? } }`:
 *   400 VALIDATION · 404 NOT_FOUND · 409 SLOT_TAKEN | INVALID_TRANSITION |
 *   TABLE_UNAVAILABLE | CONFLICT · 500 INTERNAL
 */
import { isLocalDate } from "@/lib/domain/time";
import type { ApiErrorBody, LocalDate } from "@/lib/domain/types";
import { DomainError, invalid } from "./errors";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export function ok<T>(data: T, status = 200): Response {
  return Response.json(data, { status, headers: NO_STORE });
}

export function notModified(): Response {
  return new Response(null, { status: 304, headers: NO_STORE });
}

export function fail(err: unknown): Response {
  if (err instanceof DomainError) {
    const body: ApiErrorBody = { error: { code: err.code, message: err.message } };
    if (err.details !== undefined) body.error.details = err.details;
    return Response.json(body, { status: err.status, headers: NO_STORE });
  }
  console.error("[api] unexpected error", err);
  const body: ApiErrorBody = { error: { code: "INTERNAL", message: "Something went wrong. Please try again." } };
  return Response.json(body, { status: 500, headers: NO_STORE });
}

/** Wrap a handler body: any thrown error becomes a JSON error response. */
export async function handle(fn: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    return fail(err);
  }
}

/** Parse a JSON object body (max ~200 KB). Throws VALIDATION when it is not one. */
export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  let text: string;
  try {
    text = await req.text();
  } catch {
    throw invalid("body", "The request body could not be read.");
  }
  if (text.length > 200_000) throw invalid("body", "The request body is too large.");
  if (text.trim() === "") throw invalid("body", "A JSON body is required.");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw invalid("body", "The request body is not valid JSON.");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid("body", "The request body must be a JSON object.");
  return value as T;
}

export function query(req: Request): URLSearchParams {
  return new URL(req.url).searchParams;
}

export function requireParam(params: URLSearchParams, name: string): string {
  const v = params.get(name);
  if (v === null || v.trim() === "") throw invalid(name, `Missing "${name}".`);
  return v;
}

export function intParam(params: URLSearchParams, name: string, opts: { min?: number; max?: number } = {}): number {
  const raw = requireParam(params, name);
  const n = Number(raw);
  if (!/^-?\d+$/.test(raw.trim()) || !Number.isInteger(n)) throw invalid(name, `"${name}" must be a whole number.`);
  if (opts.min !== undefined && n < opts.min) throw invalid(name, `"${name}" must be at least ${opts.min}.`);
  if (opts.max !== undefined && n > opts.max) throw invalid(name, `"${name}" must be ${opts.max} or fewer.`);
  return n;
}

export function dateParam(params: URLSearchParams, name: string): LocalDate {
  const raw = requireParam(params, name);
  if (!isLocalDate(raw)) throw invalid(name, `"${name}" must be a date like 2026-12-31.`);
  return raw;
}

/** Best-effort client IP for the consent record (never trusted for anything else). */
export function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim().slice(0, 64) || null;
  return req.headers.get("x-real-ip")?.slice(0, 64) ?? null;
}

export type RouteContext<K extends string> = { params: Promise<Record<K, string>> };

/**
 * A handler for an HTTP method a route does not support: 405 with the JSON
 * error envelope and an Allow header (Next's default 405 has an empty body).
 * Usage in a route file: `export const DELETE = methodNotAllowed("GET, PATCH");`
 */
export function methodNotAllowed(allow: string): () => Response {
  return () => {
    const body: ApiErrorBody = {
      error: { code: "METHOD_NOT_ALLOWED", message: `This address does not support that method. Use ${allow}.`, details: { allow } },
    };
    return Response.json(body, { status: 405, headers: { ...NO_STORE, Allow: allow } });
  };
}
