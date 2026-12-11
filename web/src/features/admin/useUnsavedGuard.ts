"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

export interface UnsavedGuard {
  /** Where the user tried to go while the section had unsaved changes. */
  pendingHref: string | null;
  /** Stay on the page. */
  stay: () => void;
  /** Continue to the pending destination (after Save or Discard). */
  proceed: () => void;
}

/**
 * Warn before leaving with unsaved changes.
 * - Tab close / reload / external link: the browser's own beforeunload prompt.
 * - In-app links (any <a href> on the page, including the sidebar and tab bar):
 *   the click is held and `pendingHref` is set, so the save bar can say
 *   "You have unsaved changes." with Discard / Save / Stay (host-admin.md 3.2).
 */
export function useUnsavedGuard(dirty: boolean): UnsavedGuard {
  const router = useRouter();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Some browsers still need returnValue set.
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return; // beforeunload covers it
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      setPendingHref(url.pathname + url.search + url.hash);
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  const stay = useCallback(() => setPendingHref(null), []);
  const proceed = useCallback(() => {
    const href = pendingHref;
    setPendingHref(null);
    if (href) router.push(href);
  }, [router, pendingHref]);

  return { pendingHref: dirty ? pendingHref : null, stay, proceed };
}
