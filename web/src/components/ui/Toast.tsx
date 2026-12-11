"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/ui/cn";
import { Icon, type IconName } from "./Icon";

export type ToastTone = "info" | "success" | "warning" | "error";

export interface ToastAction {
  label: string;
  onClick: () => void;
  /** "undo" reverses the host's own last change and is bound to Ctrl/Cmd+Z. Default "link". */
  kind?: "undo" | "link";
}

export interface ToastOptions {
  title: string;
  description?: string;
  /** Default "info". "error" is announced assertively. */
  tone?: ToastTone;
  /**
   * One inline action, e.g. { label: "Undo", kind: "undo", onClick }. Only an action with
   * kind "undo" answers Ctrl/Cmd+Z; anything else (e.g. "Open") is a plain button.
   */
  action?: ToastAction;
  /** Milliseconds before auto-dismiss. 0 = stay until dismissed. */
  duration?: number;
}

interface ToastItem extends Required<Pick<ToastOptions, "title" | "tone" | "duration">> {
  id: string;
  description?: string;
  action?: ToastOptions["action"];
}

export interface ToastApi {
  (options: ToastOptions): string;
  /** Same function, so `const { toast } = useToast()` also works. */
  toast: (options: ToastOptions) => string;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const toneStyles: Record<ToastTone, { icon: IconName; color: string }> = {
  info: { icon: "info", color: "text-accent" },
  success: { icon: "check-circle", color: "text-success-text" },
  warning: { icon: "alert", color: "text-warning-text" },
  error: { icon: "x-circle", color: "text-danger-text" },
};

function makeApi(
  push: (options: ToastOptions) => string,
  dismiss: (id: string) => void,
): ToastApi {
  const api = ((options: ToastOptions) => push(options)) as ToastApi;
  api.toast = push;
  api.success = (title, description) => push({ title, description, tone: "success" });
  api.error = (title, description) => push({ title, description, tone: "error" });
  api.info = (title, description) => push({ title, description, tone: "info" });
  api.warning = (title, description) => push({ title, description, tone: "warning" });
  api.dismiss = dismiss;
  return api;
}

/** Bottom of the main pane holds at most two toasts (host-admin.md 5.3). */
const MAX_VISIBLE = 2;
let counter = 0;

/** True when the key event comes from a place where Ctrl/Cmd+Z means text undo. */
function isTextEditingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    const nonText = ["button", "checkbox", "radio", "range", "color", "file", "submit", "reset", "image"];
    return !nonText.includes(target.type);
  }
  return false;
}

function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    "";
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/**
 * The region lives in its own element inserted as the FIRST child of <body>, so
 * a toast action is the first Tab stop from the top of the page (ahead of the
 * skip link and page content). It is a direct child of <body> marked
 * data-toast-region, which ModalBase never makes inert, so "Undo" keeps working
 * while a sheet is open.
 *
 * Visually it sits at the BOTTOM CENTRE of the main pane (host-admin.md 5.3), never
 * over the top bar: horizontally centred on `[data-toast-anchor]` (the host floor) or
 * `#main`, and vertically just above the anchor's bottom edge, the bottom tab bar, or
 * the viewport edge, whichever is highest on screen.
 */
function useToastHost(): HTMLElement | null {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const el = document.createElement("div");
    el.setAttribute("data-toast-region", "");
    el.className =
      "pointer-events-none fixed bottom-0 left-0 right-0 z-[70] flex flex-col-reverse items-center gap-2 px-3";
    document.body.prepend(el);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the portal target only exists after mount
    setHost(el);
    return () => {
      el.remove();
    };
  }, []);
  return host;
}

/** Place the region over the main pane, above the bottom chrome. Pure DOM measuring, safe to call often. */
export function placeToastRegion(el: HTMLElement): void {
  if (typeof window === "undefined") return;
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const anchor =
    document.querySelector<HTMLElement>("[data-toast-anchor]") ?? document.getElementById("main");
  let left = 0;
  let width = vw;
  let bottom = 12;
  const tabbar = document.querySelector<HTMLElement>('nav[aria-label="Staff"].fixed');
  if (tabbar && tabbar.getBoundingClientRect().height > 0) {
    bottom = Math.max(bottom, vh - tabbar.getBoundingClientRect().top + 12);
  }
  if (anchor) {
    const r = anchor.getBoundingClientRect();
    if (r.width > 0) {
      left = Math.max(0, r.left);
      width = Math.min(vw, r.right) - left;
    }
    // Sit just inside the anchor's bottom edge when that edge is on screen (keeps the
    // host seat bar below the floor uncovered).
    if (r.bottom > vh * 0.45 && r.bottom < vh) bottom = Math.max(bottom, vh - r.bottom + 12);
  }
  el.style.left = `${left}px`;
  el.style.right = "auto";
  el.style.width = `${width}px`;
  el.style.bottom = `max(${bottom}px, env(safe-area-inset-bottom))`;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((options: ToastOptions) => {
    counter += 1;
    const id = `toast-${counter}`;
    const tone = options.tone ?? "info";
    const duration =
      options.duration ?? (tone === "error" || options.action ? 8000 : 5000);
    setToasts((current) =>
      [...current, { ...options, id, tone, duration }].slice(-MAX_VISIBLE),
    );
    return id;
  }, []);

  const api = useMemo(() => makeApi(push, dismiss), [push, dismiss]);
  const host = useToastHost();

  // Re-measure the main pane whenever toasts appear and while the window changes size.
  const hasToasts = toasts.length > 0;
  useEffect(() => {
    if (!host || !hasToasts) return;
    const place = () => placeToastRegion(host);
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [host, hasToasts, toasts]);

  // Ctrl+Z / Cmd+Z runs the NEWEST Undo action unless focus is in a text field, where
  // the key keeps its native text-undo meaning. Other actions ("Open") never answer it.
  const newestWithAction = [...toasts].reverse().find((t) => t.action?.kind === "undo");
  const newestRef = useRef(newestWithAction);
  useEffect(() => {
    newestRef.current = newestWithAction;
  });
  const hasShortcut = !!newestWithAction;
  useEffect(() => {
    if (!hasShortcut) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.shiftKey) return;
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      if (isTextEditingTarget(event.target)) return;
      const toast = newestRef.current;
      if (toast?.action?.kind !== "undo") return;
      event.preventDefault();
      toast.action.onClick();
      dismiss(toast.id);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [hasShortcut, dismiss]);

  const polite = toasts.filter((t) => t.tone !== "error");
  const assertive = toasts.filter((t) => t.tone === "error");
  const shortcutId = newestWithAction?.id;

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Bottom centre of the main pane, above the host seat bar and the tab bar
          (placeToastRegion). Newest nearest the bottom edge. */}
      {host &&
        createPortal(
          <>
            {/* Both live regions always exist so announcements are reliable. */}
            <div role="status" aria-live="polite" className="flex w-full flex-col items-center gap-2">
              {polite.map((t) => (
                <ToastCard key={t.id} toast={t} onDismiss={dismiss} shortcut={t.id === shortcutId} />
              ))}
            </div>
            <div role="alert" aria-live="assertive" className="flex w-full flex-col items-center gap-2">
              {assertive.map((t) => (
                <ToastCard key={t.id} toast={t} onDismiss={dismiss} shortcut={t.id === shortcutId} />
              ))}
            </div>
          </>,
          host,
        )}
    </ToastContext.Provider>
  );
}

function ToastCard({
  toast,
  onDismiss,
  shortcut,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
  /** This toast's action answers Ctrl/Cmd+Z (only the newest Undo toast). */
  shortcut: boolean;
}) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(toast.duration);
  const { icon, color } = toneStyles[toast.tone];
  const hintId = `${toast.id}-shortcut`;
  const apple = isApplePlatform();

  useEffect(() => {
    if (toast.duration <= 0 || paused) return;
    const started = Date.now();
    const timer = window.setTimeout(() => onDismiss(toast.id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(1000, remaining.current - (Date.now() - started));
    };
  }, [paused, toast.duration, toast.id, onDismiss]);

  return (
    <div
      data-tone={toast.tone}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape") onDismiss(toast.id);
      }}
      className={cn(
        "pointer-events-auto flex w-full max-w-[440px] animate-toast-in items-start gap-3 rounded-lg",
        "bg-bg-elevated py-2 pl-4 pr-2 text-text-primary shadow-elev-2",
      )}
    >
      <Icon name={icon} size={22} className={cn("mt-[11px]", color)} />
      <div className="min-w-0 flex-1 py-[9px]">
        <p className="text-subhead font-semibold [overflow-wrap:anywhere]">{toast.title}</p>
        {toast.description && (
          <p className="text-subhead text-label-2 [overflow-wrap:anywhere]">{toast.description}</p>
        )}
        {toast.action && shortcut && (
          <span id={hintId} className="sr-only">
            {`Press ${apple ? "Command" : "Control"} Z to ${toast.action.label.toLowerCase()}.`}
          </span>
        )}
      </div>
      {toast.action && (
        <button
          type="button"
          aria-describedby={shortcut ? hintId : undefined}
          aria-keyshortcuts={shortcut ? (apple ? "Meta+Z" : "Control+Z") : undefined}
          title={shortcut ? `${toast.action.label} (${apple ? "⌘Z" : "Ctrl+Z"})` : undefined}
          className="min-h-11 shrink-0 rounded-sm px-3 text-subhead font-semibold text-accent-text hover:bg-accent-bg"
          onClick={() => {
            toast.action?.onClick();
            onDismiss(toast.id);
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss notification"
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-label-2 hover:bg-fill"
        onClick={() => onDismiss(toast.id)}
      >
        <Icon name="x" size={16} strokeWidth={2.25} />
      </button>
    </div>
  );
}

const fallbackApi = makeApi(
  (options) => {
    if (process.env.NODE_ENV !== "production") {
      console.warn("useToast() called outside <ToastProvider>:", options.title);
    }
    return "";
  },
  () => {},
);

/**
 * `const toast = useToast(); toast({ title, description?, tone?, action? })`
 * plus `toast.success(title)`, `toast.error(title)`, `toast.dismiss(id)`.
 */
export function useToast(): ToastApi {
  return useContext(ToastContext) ?? fallbackApi;
}
