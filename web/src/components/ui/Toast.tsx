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
import { cn } from "@/lib/ui/cn";
import { Icon, type IconName } from "./Icon";

export type ToastTone = "info" | "success" | "warning" | "error";

export interface ToastOptions {
  title: string;
  description?: string;
  /** Default "info". "error" is announced assertively. */
  tone?: ToastTone;
  /** One inline action, e.g. { label: "Undo", onClick }. */
  action?: { label: string; onClick: () => void };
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

const MAX_VISIBLE = 3;
let counter = 0;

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

  const polite = toasts.filter((t) => t.tone !== "error");
  const assertive = toasts.filter((t) => t.tone === "error");

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        data-toast-region=""
        className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex flex-col items-center gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))]"
      >
        {/* Both live regions always exist so announcements are reliable. */}
        <div role="status" aria-live="polite" className="flex w-full flex-col items-center gap-2">
          {polite.map((t) => (
            <ToastCard key={t.id} toast={t} onDismiss={dismiss} />
          ))}
        </div>
        <div role="alert" aria-live="assertive" className="flex w-full flex-col items-center gap-2">
          {assertive.map((t) => (
            <ToastCard key={t.id} toast={t} onDismiss={dismiss} />
          ))}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(toast.duration);
  const { icon, color } = toneStyles[toast.tone];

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
      </div>
      {toast.action && (
        <button
          type="button"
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
