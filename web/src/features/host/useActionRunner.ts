"use client";

import { useCallback, useRef, useState } from "react";
import { useToast } from "@/components/ui";
import { isApiError } from "@/lib/client";

export interface ActionRunner {
  /** Keys of requests in flight (disable the control that started them). */
  pending: ReadonlySet<string>;
  isPending: (key: string) => boolean;
  /**
   * Run an action once per key (double taps are ignored). Errors become a toast unless
   * `onError` returns true (handled at the point of action). Resolves to undefined on error.
   */
  run: <T>(key: string, fn: () => Promise<T>, opts?: { onError?: (err: unknown) => boolean | void }) => Promise<T | undefined>;
}

export function useActionRunner(): ActionRunner {
  const toast = useToast();
  const inflight = useRef(new Set<string>());
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());

  const run = useCallback(
    async <T>(key: string, fn: () => Promise<T>, opts?: { onError?: (err: unknown) => boolean | void }) => {
      if (inflight.current.has(key)) return undefined;
      inflight.current.add(key);
      setPending(new Set(inflight.current));
      try {
        return await fn();
      } catch (err) {
        if (!opts?.onError?.(err)) {
          const message = isApiError(err)
            ? err.code === "NETWORK"
              ? "That change didn't save. Check the connection and try again."
              : err.message
            : "That change didn't save. Try again.";
          toast.error(message);
        }
        return undefined;
      } finally {
        inflight.current.delete(key);
        setPending(new Set(inflight.current));
      }
    },
    [toast],
  );

  const isPending = useCallback((key: string) => pending.has(key), [pending]);
  return { pending, isPending, run };
}
