"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon, roleColor, type IconName, type StatusRole } from "@/components/ui";
import { cn } from "@/lib/ui";

const ITEMS: { label: string; role: StatusRole; icon: IconName; border: string; fill?: string; hatch?: boolean }[] = [
  { label: "Open", role: "status-available", icon: "circle", border: "border-2 border-solid" },
  { label: "Reserved soon", role: "status-reserved-soon", icon: "clock", border: "border-2 border-dashed" },
  { label: "Seated", role: "status-seated", icon: "user", border: "border-2 border-solid", fill: "bg-status-seated-bg" },
  { label: "Over turn", role: "status-over-turn", icon: "alert", border: "border-[3px] border-solid", fill: "bg-status-over-turn-bg" },
  { label: "Held", role: "status-blocked", icon: "lock", border: "border-2 border-solid", hatch: true },
];

function Swatch({ item }: { item: (typeof ITEMS)[number] }) {
  const color = roleColor(item.role);
  return (
    <span
      aria-hidden
      className={cn("inline-block h-3.5 w-5 shrink-0 rounded-[4px]", item.border, item.fill)}
      style={{
        borderColor: color,
        backgroundImage: item.hatch
          ? `repeating-linear-gradient(135deg, color-mix(in srgb, ${color} 40%, transparent) 0 1.5px, transparent 1.5px 5px)`
          : undefined,
      }}
    />
  );
}

export function Legend({ vertical = false }: { vertical?: boolean }) {
  return (
    <ul aria-label="Table status key" className={cn("flex text-footnote text-text-secondary", vertical ? "flex-col gap-2.5" : "flex-wrap items-center gap-x-5 gap-y-1")}>
      {ITEMS.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-2">
          <Swatch item={item} />
          <Icon name={item.icon} size={13} strokeWidth={2} />
          {item.label}
        </li>
      ))}
      <li className="inline-flex items-center gap-2">
        <span aria-hidden className="inline-flex size-5 items-center justify-center rounded-full bg-accent text-caption font-bold text-text-on-accent">
          1
        </span>
        Suggested
      </li>
    </ul>
  );
}

/** At 1024 the legend collapses to a "Key" button with a small popover. */
export function LegendKeyButton() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        ref.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] px-3 text-subhead font-semibold text-accent outline-none hover:bg-fill focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
      >
        <Icon name="info" size={16} />
        Key
      </button>
      {open && (
        <div id={id} className="absolute right-0 top-full z-40 mt-1 w-56 rounded-[12px] bg-bg-elevated-2 p-3.5 shadow-elev-3 ring-1 ring-separator">
          <Legend vertical />
        </div>
      )}
    </div>
  );
}
