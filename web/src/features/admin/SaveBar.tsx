"use client";

import { Button, Icon } from "@/components/ui";
import { cn } from "@/lib/ui/cn";
import { changesLabel } from "./model";
import { focusFirstError, type SaveState } from "./useConfigSection";

/**
 * Sticky bar at the bottom of a section while it has unsaved changes
 * (host-admin.md 6.2 / 3.2). Also hosts the "leaving with unsaved changes"
 * prompt and the short "Saved" confirmation.
 */
export function SaveBar({ state, saveLabel = "Save" }: { state: SaveState; saveLabel?: string }) {
  const { dirty, changeCount, saving, errors, attempted, justSaved, guard, save, discard } = state;
  const errorCount = Object.keys(errors).length;
  const leaving = guard.pendingHref !== null;
  if (!dirty && !justSaved) return null;

  return (
    <div
      role="region"
      aria-label={dirty ? "Unsaved changes" : "Saved"}
      className={cn(
        "sticky z-20 mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-bg-elevated px-4 py-2.5 shadow-elev-2",
        "bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+12px)] side:bottom-4",
        "border border-separator",
      )}
    >
      {!dirty ? (
        <p role="status" className="flex min-h-11 items-center gap-2 text-subhead font-semibold text-success-text">
          <Icon name="check-circle" size={18} />
          Saved · just now
        </p>
      ) : (
        <>
          <div className="min-w-0 flex-1" aria-live="polite">
            {leaving ? (
              <p className="text-subhead font-semibold text-text-primary">You have unsaved changes.</p>
            ) : attempted && errorCount > 0 ? (
              <p className="flex flex-wrap items-center gap-x-2 text-subhead font-semibold text-danger-text">
                <Icon name="alert" size={16} />
                {errorCount === 1 ? "1 thing needs fixing." : `${errorCount} things need fixing.`}
                <button
                  type="button"
                  onClick={focusFirstError}
                  className="relative min-h-11 rounded-sm px-1 font-semibold text-accent underline-offset-2 hover:underline"
                >
                  Show
                </button>
              </p>
            ) : (
              <p className="tabular text-subhead font-semibold text-text-primary">{changesLabel(changeCount)}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {leaving && (
              <Button variant="plain" onClick={guard.stay} disabled={saving}>
                Stay
              </Button>
            )}
            <Button
              variant="gray"
              disabled={saving}
              onClick={() => {
                discard();
                if (leaving) guard.proceed();
              }}
            >
              Discard
            </Button>
            <Button
              variant="filled"
              loading={saving}
              onClick={async () => {
                const ok = await save();
                if (ok && leaving) guard.proceed();
              }}
            >
              {saveLabel}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
