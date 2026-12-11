"use client";

import type { ApiErrorBody, ErrorCode, FieldErrors } from "@/lib/domain/types";

/** Thrown by apiGet / apiSend / every action for any non-2xx response. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | "NETWORK";
  readonly details: unknown;
  constructor(status: number, code: ErrorCode | "NETWORK", message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
  /** Field errors of a VALIDATION error, e.g. { "guest.phone": "Enter a phone number." } */
  get fields(): FieldErrors {
    const d = this.details as { fields?: FieldErrors } | undefined;
    return d && typeof d === "object" && d.fields ? d.fields : {};
  }
}

export function isApiError(err: unknown, code?: ApiError["code"]): err is ApiError {
  return err instanceof ApiError && (code === undefined || err.code === code);
}

async function parse<T>(res: Response): Promise<T> {
  let body: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  if (!res.ok) {
    const e = (body as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, e?.code ?? "INTERNAL", e?.message ?? `Request failed (${res.status}).`, e?.details);
  }
  return body as T;
}

async function request(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(path, { cache: "no-store", ...init });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "NETWORK", "Could not reach the server. Check the connection and try again.");
  }
}

export async function apiGet<T>(path: string, init: { signal?: AbortSignal } = {}): Promise<T> {
  return parse<T>(await request(path, { method: "GET", signal: init.signal }));
}

export async function apiSend<T>(method: "POST" | "PATCH" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  return parse<T>(
    await request(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    }),
  );
}

/** GET that understands 304: returns null when the server says "not modified". */
export async function apiGetIfChanged<T>(path: string): Promise<T | null> {
  const res = await request(path, { method: "GET" });
  if (res.status === 304) return null;
  return parse<T>(res);
}

/** "/api/x?a=1&b=2" from a params object (undefined / null / "" are skipped). */
export function withQuery(path: string, params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}
