"use client";

import { useEffect, type RefObject } from "react";

/**
 * Keeps keyboard focus inside a live list when an action re-renders or removes the focused control
 * (WCAG 2.4.3). Rows mark themselves with `data-focus-row="<stable id>"`; the row's main action
 * carries `data-row-primary`.
 *
 * When the focused control disappears (Arrived -> Seat, Notify -> Seat, a dismissed alert, a row
 * that moved to another tab) focus goes, in order, to:
 *   1. the same row's primary action (e.g. the new Seat button), else the row's first control;
 *   2. the row now at the same position in the same list (the next row), else the previous one;
 *   3. the selected tab of the panel, else the root itself.
 * A control that is only disabled while its request runs (loading) gets focus back when it is
 * enabled again. Nothing happens once the user has put focus somewhere else.
 */
export function useFocusRescue(rootRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    interface Last {
      el: HTMLElement;
      rowId: string | null;
      list: HTMLElement | null;
      index: number;
      /** Saw the control disabled while it still had (or had just lost) focus. */
      waiting: boolean;
    }
    let last: Last | null = null;

    const rowsOf = (list: HTMLElement) =>
      Array.from(list.children).filter((c): c is HTMLElement => c instanceof HTMLElement && c.hasAttribute("data-focus-row"));

    const focusables = (scope: HTMLElement) =>
      Array.from(scope.querySelectorAll<HTMLElement>("button, a[href], [tabindex]")).filter(
        (x) => !(x as HTMLButtonElement).disabled && x.tabIndex >= -1 && x.getAttribute("aria-hidden") !== "true",
      );

    const focusRow = (row: HTMLElement): boolean => {
      const primary = row.querySelector<HTMLElement>("[data-row-primary]:not([disabled])");
      const target = primary ?? focusables(row)[0] ?? null;
      if (target) {
        target.focus();
        return true;
      }
      if (!row.hasAttribute("tabindex")) row.tabIndex = -1;
      row.focus();
      return true;
    };

    const record = (el: HTMLElement) => {
      const row = el.closest<HTMLElement>("[data-focus-row]");
      if (!row || !root.contains(row)) {
        last = { el, rowId: null, list: null, index: -1, waiting: false };
        return;
      }
      const list = row.parentElement;
      last = { el, rowId: row.dataset.focusRow ?? null, list, index: list ? rowsOf(list).indexOf(row) : -1, waiting: false };
    };

    const focusLost = () => {
      const a = document.activeElement;
      return !a || a === document.body || a === document.documentElement;
    };

    const rescue = () => {
      const l = last;
      if (!l) return;
      if (document.activeElement === l.el) return;
      if (!focusLost()) return; // the user (or a dialog) moved focus on purpose
      if (l.el.isConnected) {
        if ((l.el as HTMLButtonElement).disabled || l.el.getAttribute("aria-busy") === "true") {
          l.waiting = true; // request in flight: wait for it
          return;
        }
        if (l.waiting) {
          l.waiting = false;
          l.el.focus();
        }
        return;
      }
      // 1. same row, re-rendered
      if (l.rowId) {
        const same = root.querySelector<HTMLElement>(`[data-focus-row="${CSS.escape(l.rowId)}"]`);
        if (same && focusRow(same)) return;
      }
      // 2. neighbour in the same list
      if (l.list && l.list.isConnected) {
        const rows = rowsOf(l.list);
        const next = rows[Math.min(Math.max(l.index, 0), rows.length - 1)];
        if (next && focusRow(next)) return;
      }
      // 3. the panel's selected tab, else the root
      const tab = root.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      if (tab) tab.focus();
      else {
        if (!root.hasAttribute("tabindex")) root.tabIndex = -1;
        root.focus();
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (e.target instanceof HTMLElement) record(e.target);
    };
    // Focus moved out of the list on purpose (not to a dialog, menu or the seat bar): stop tracking.
    const onDocFocusIn = (e: FocusEvent) => {
      const t = e.target;
      if (!(t instanceof HTMLElement) || root.contains(t)) return;
      if (t.closest('[role="dialog"],[role="alertdialog"],[role="menu"],[data-seat-bar],[data-toast-region]')) return;
      last = null;
    };
    // A pointer press elsewhere is a deliberate move too; a press inside re-records on focusin.
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target;
      if (t instanceof Node && root.contains(t)) return;
      if (t instanceof HTMLElement && t.closest('[role="dialog"],[role="alertdialog"],[role="menu"],[data-seat-bar],[data-toast-region]')) return;
      last = null;
    };

    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        rescue();
      });
    };
    const mo = new MutationObserver(schedule);
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "aria-busy"] });
    root.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusin", onDocFocusIn);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      mo.disconnect();
      if (raf) cancelAnimationFrame(raf);
      root.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusin", onDocFocusIn);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [rootRef]);
}
