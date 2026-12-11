import { resetDemo } from "@/lib/server/commands";
import { handle, ok, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/** POST /api/demo/reset -> { version, clock } (seed + default demo clock restored) */
export async function POST() {
  return handle(() => ok(resetDemo(getStore())));
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
