import { applyRuleEffects } from "@/lib/server/commands";
import { invalid } from "@/lib/server/errors";
import { handle, ok, readJson, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { OpsApplyBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** POST /api/ops/apply { locationId, effects: RuleEffect[] } -> { applied, skipped, version }. Idempotent by key. */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson<OpsApplyBody>(req);
    if (typeof body.locationId !== "string") throw invalid("locationId", "Missing locationId.");
    return ok(applyRuleEffects(getStore(), body.locationId, body.effects));
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
