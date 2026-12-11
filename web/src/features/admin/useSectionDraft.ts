"use client";

import { useCallback, useEffect, useState } from "react";
import { countChanges, deepEqual, stableKey } from "./model";

interface DraftState<T> {
  /** The saved value the draft started from. */
  base: T;
  draft: T;
  /** stableKey(base) */
  baseKey: string;
}

export interface SectionDraft<T> {
  /** undefined until the server value has loaded. */
  draft: T | undefined;
  base: T | undefined;
  setDraft: (update: (draft: T) => T) => void;
  dirty: boolean;
  changeCount: number;
  /** The server value changed underneath a dirty draft. */
  stale: boolean;
  /** Throw the draft away and start again from the latest server value. */
  discard: () => void;
  /** After a successful save: the saved value becomes the new base. */
  commit: (saved: T) => void;
}

/**
 * A local, editable copy of one settings section.
 * - While CLEAN, every new server value (3 s poll) is taken over.
 * - While DIRTY, polls never overwrite the draft; `stale` turns on instead so
 *   the page can show a calm notice.
 * - After `commit(saved)`, older polls that still carry the pre-save value are
 *   ignored until the server catches up (or 8 s pass).
 */
export function useSectionDraft<T>(server: T | undefined, opts: { ordered?: boolean } = {}): SectionDraft<T> {
  const serverKey = server === undefined ? null : stableKey(server);
  const [state, setState] = useState<DraftState<T> | null>(null);
  const [seenKey, setSeenKey] = useState<string | null>(null);
  const [awaitKey, setAwaitKey] = useState<string | null>(null);

  // Adjust state while rendering when the server value changes (React's
  // "storing information from previous renders" pattern; no effect needed).
  if (server !== undefined && serverKey !== null && serverKey !== seenKey) {
    if (awaitKey !== null && serverKey !== awaitKey) {
      // An older poll from before our save: ignore it.
    } else {
      setSeenKey(serverKey);
      if (awaitKey !== null) setAwaitKey(null);
      if (!state || deepEqual(state.base, state.draft)) {
        setState({ base: server, draft: server, baseKey: serverKey });
      }
    }
  }

  useEffect(() => {
    if (awaitKey === null) return;
    const t = window.setTimeout(() => setAwaitKey(null), 8000);
    return () => window.clearTimeout(t);
  }, [awaitKey]);

  const setDraft = useCallback((update: (draft: T) => T) => {
    setState((s) => (s ? { ...s, draft: update(s.draft) } : s));
  }, []);

  const discard = useCallback(() => {
    if (server === undefined || serverKey === null) return;
    setState({ base: server, draft: server, baseKey: serverKey });
    setSeenKey(serverKey);
    setAwaitKey(null);
  }, [server, serverKey]);

  const commit = useCallback((saved: T) => {
    const key = stableKey(saved);
    setState({ base: saved, draft: saved, baseKey: key });
    setSeenKey(key);
    setAwaitKey(key);
  }, []);

  const dirty = state ? !deepEqual(state.base, state.draft) : false;
  const changeCount = state && dirty ? Math.max(1, countChanges(state.base, state.draft, opts)) : 0;
  const stale = !!state && dirty && serverKey !== null && awaitKey === null && serverKey !== state.baseKey;

  return {
    draft: state?.draft,
    base: state?.base,
    setDraft,
    dirty,
    changeCount,
    stale,
    discard,
    commit,
  };
}
