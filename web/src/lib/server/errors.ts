import type { ErrorCode, FieldErrors } from "@/lib/domain/types";

const STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400,
  NOT_FOUND: 404,
  SLOT_TAKEN: 409,
  INVALID_TRANSITION: 409,
  TABLE_UNAVAILABLE: 409,
  CONFLICT: 409,
  IDEMPOTENCY_CONFLICT: 409,
  METHOD_NOT_ALLOWED: 405,
  INTERNAL: 500,
};

/** Thrown by commands; mapped to `{ error: { code, message, details } }` by http.ts. */
export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;
  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.status = STATUS[code];
    this.details = details;
  }
}

export const notFound = (what: string) => new DomainError("NOT_FOUND", `${what} was not found.`);

/** 400 with `details.fields` = { "guest.phone": "Enter a phone number.", ... } */
export function validationError(fields: FieldErrors, message?: string): DomainError {
  const first = Object.values(fields)[0];
  return new DomainError("VALIDATION", message ?? first ?? "Please check the form.", { fields });
}

export function invalid(field: string, message: string): DomainError {
  return validationError({ [field]: message }, message);
}
