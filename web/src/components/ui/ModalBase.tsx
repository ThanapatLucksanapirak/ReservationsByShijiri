"use client";

import {
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/ui/cn";
import { trapTabKey } from "@/lib/ui/focus";

/* Shared plumbing for Sheet and ConfirmDialog: portal, stack, focus trap,
   Esc, backdrop click, scroll lock, focus return. Not exported from the barrel. */

const stack: symbol[] = [];
let lockCount = 0;
let savedOverflow = "";
let savedPaddingRight = "";

function lockScroll() {
  if (lockCount === 0) {
    const body = document.body;
    savedOverflow = body.style.overflow;
    savedPaddingRight = body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    body.style.overflow = "hidden";
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  }
  lockCount += 1;
}

function unlockScroll() {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) {
    document.body.style.overflow = savedOverflow;
    document.body.style.paddingRight = savedPaddingRight;
  }
}

const noopSubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

export interface ModalBaseProps {
  open: boolean;
  onClose: () => void;
  role: "dialog" | "alertdialog";
  labelledBy: string;
  describedBy?: string;
  /** Esc and backdrop click call onClose. Default true. */
  dismissible?: boolean;
  /** Element to focus on open. Default: the panel itself. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** "sheet" = bottom sheet under 768px, centred above. "center" = always centred. */
  placement: "sheet" | "center";
  panelClassName?: string;
  children: ReactNode;
}

export function ModalBase(props: ModalBaseProps) {
  const isClient = useIsClient();
  if (!props.open || !isClient) return null;
  return createPortal(<ModalLayer {...props} />, document.body);
}

function ModalLayer({
  onClose,
  role,
  labelledBy,
  describedBy,
  dismissible = true,
  initialFocusRef,
  placement,
  panelClassName,
  children,
}: ModalBaseProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  useEffect(() => {
    onCloseRef.current = onClose;
    dismissibleRef.current = dismissible;
  });

  useEffect(() => {
    const token = Symbol("modal");
    const opener = document.activeElement as HTMLElement | null;
    stack.push(token);
    lockScroll();

    // Everything behind the modal leaves the tab order and the accessibility
    // tree. Toasts (portalled to <body>) stay reachable so "Undo" keeps working.
    const layer = layerRef.current;
    const hidden: Element[] = [];
    for (const el of Array.from(document.body.children)) {
      if (el === layer || el.hasAttribute("inert")) continue;
      if (el.hasAttribute("data-toast-region") || el.tagName === "SCRIPT" || el.tagName === "STYLE") continue;
      el.setAttribute("inert", "");
      hidden.push(el);
    }

    const panel = panelRef.current;
    const target =
      initialFocusRef?.current ??
      panel?.querySelector<HTMLElement>("[data-autofocus]") ??
      panel;
    target?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      if (stack[stack.length - 1] !== token) return; // only the top-most modal reacts
      if (event.key === "Escape") {
        if (dismissibleRef.current) {
          event.stopPropagation();
          onCloseRef.current();
        }
        return;
      }
      if (panelRef.current) trapTabKey(event, panelRef.current);
    }
    function onFocusIn(event: FocusEvent) {
      if (stack[stack.length - 1] !== token) return;
      const node = event.target as Node | null;
      const current = panelRef.current;
      if (!current || !node || current.contains(node)) return;
      // Toasts live outside the dialog and stay reachable.
      if (node instanceof Element && node.closest("[data-toast-region]")) return;
      current.focus({ preventScroll: true });
    }
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("focusin", onFocusIn);

    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("focusin", onFocusIn);
      const index = stack.indexOf(token);
      if (index >= 0) stack.splice(index, 1);
      for (const el of hidden) el.removeAttribute("inert");
      unlockScroll();
      if (opener && opener.isConnected && typeof opener.focus === "function") {
        opener.focus({ preventScroll: true });
      }
    };
    // Runs once per open: the layer only exists while the modal is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={layerRef}
      data-modal-layer=""
      className={cn(
        "fixed inset-0 z-50 flex justify-center",
        placement === "sheet" ? "items-end md:items-center md:p-6" : "items-center p-4",
      )}
    >
      <div
        aria-hidden="true"
        data-modal-backdrop=""
        className="absolute inset-0 animate-fade-in bg-overlay"
        onClick={() => {
          if (dismissible) onClose();
        }}
      />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={cn(
          "relative flex w-full flex-col bg-bg-elevated text-text-primary shadow-elev-3 outline-none [--group-bg:var(--bg-elevated-2)] [--group-hover:var(--fill)]",
          placement === "sheet"
            ? "max-h-[92dvh] animate-sheet-up rounded-t-xl md:max-h-[min(86dvh,860px)] md:animate-pop-in md:rounded-xl"
            : "max-h-[86dvh] animate-pop-in rounded-xl",
          panelClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function useModalIds() {
  const id = useId();
  return { titleId: `${id}-title`, descriptionId: `${id}-desc` };
}
