import { createPublicReservation } from "@/lib/server/commands";
import { clientIp, handle, ok, readJson, methodNotAllowed } from "@/lib/server/http";
import { toPublicReservation } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";
import type { PublicCreateReservationBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/**
 * POST /api/public/reservations -> 201 { reservation: PublicReservation }
 * Same idempotencyKey again -> 200 with the ORIGINAL reservation.
 * Slot gone -> 409 SLOT_TAKEN with details.alternatives.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson<PublicCreateReservationBody>(req);
    // Everything after this line is synchronous: the atomic section.
    const store = getStore();
    const { reservation, replayed } = createPublicReservation(store, body, { ip: clientIp(req) });
    return ok({ reservation: toPublicReservation(store, reservation), replayed }, replayed ? 200 : 201);
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
