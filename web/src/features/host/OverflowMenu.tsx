"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "@/components/ui";
import { cn } from "@/lib/ui";

export interface MenuItem {
  label: string;
  icon?: IconName;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

export interface OverflowMenuProps {
  /** Accessible name of the trigger, e.g. "More actions for Lindqvist". */
  label: string;
  items: MenuItem[];
  className?: string;
}

const MENU_W = 220;

/**
 * "…" button + popover menu (role=menu). Arrow keys move, Esc closes and returns focus,
 * Tab closes. Rendered in a portal with fixed position so scrolling lists never clip it.
 */
export function OverflowMenu({ label, items, className }: OverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const visible = items.filter((i) => !i.disabled);

  const close = useCallback((focusTrigger: boolean) => {
    setOpen(false);
    setPos(null);
    if (focusTrigger) triggerRef.current?.focus();
  }, []);

  const place = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const estH = visible.length * 46 + 12;
    const up = r.bottom + estH + 8 > window.innerHeight && r.top - estH - 8 > 0;
    const left = Math.max(8, Math.min(window.innerWidth - MENU_W - 8, r.right - MENU_W));
    setPos({ top: up ? r.top - estH - 4 : r.bottom + 4, left, up });
  }, [visible.length]);

  useLayoutEffect(() => {
    if (!open) return;
    place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const first = menuRef.current?.querySelector<HTMLButtonElement>("[role=menuitem]");
    first?.focus();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      close(false);
    };
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      close(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [open, close, place]);

  function onMenuKey(e: React.KeyboardEvent<HTMLDivElement>) {
    const els = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? []);
    const i = els.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      els[(i + 1) % els.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      els[(i - 1 + els.length) % els.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      els[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      els[els.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") {
      close(false);
    }
  }

  if (visible.length === 0) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary",
          "hover:bg-fill active:bg-fill-strong",
          "outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring",
          open && "bg-fill",
          className,
        )}
      >
        <Icon name="more" size={20} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            id={id}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKey}
            data-theme-scope
            className="fixed z-[60] overflow-hidden rounded-[12px] bg-bg-elevated-2 py-1.5 text-text-primary shadow-elev-3 ring-1 ring-separator"
            style={{ top: pos.top, left: pos.left, width: MENU_W }}
          >
            {visible.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  close(true);
                  item.onSelect();
                }}
                className={cn(
                  "flex min-h-11 w-full items-center gap-2.5 px-3.5 text-left text-callout",
                  "outline-none hover:bg-fill focus-visible:bg-fill",
                  item.destructive ? "text-danger-text" : "text-text-primary",
                )}
              >
                {item.icon && <Icon name={item.icon} size={18} className={item.destructive ? "" : "text-text-secondary"} />}
                {item.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
