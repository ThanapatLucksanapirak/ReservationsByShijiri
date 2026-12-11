import { createStaffReservation } from "@/lib/server/commands";
import { handle, ok, readJson, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { StaffCreateReservationBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** POST /api/reservations (staff / phone) -> 201 { reservation: Reservation, replayed } */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson<StaffCreateReservationBody>(req);
    const result = createStaffReservation(getStore(), body);
    return ok(result, result.replayed ? 200 : 201);
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
