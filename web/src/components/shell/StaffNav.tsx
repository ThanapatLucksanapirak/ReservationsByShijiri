"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/ui/cn";
import { Icon, type IconName } from "@/components/ui/Icon";

export interface StaffNavItem {
  href: string;
  label: string;
  /** Shorter label for the bottom tab bar. */
  tabLabel?: string;
  icon: IconName;
}

export const STAFF_NAV: readonly StaffNavItem[] = [
  { href: "/host", label: "Host", icon: "table" },
  { href: "/admin", label: "Admin", icon: "gear" },
  { href: "/ops", label: "Demo", icon: "flask" },
];

export const GUEST_BOOKING_LINK: StaffNavItem = {
  href: "/book",
  label: "Guest booking",
  tabLabel: "Book",
  icon: "calendar",
};

function isActive(pathname: string | null, href: string) {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Vertical navigation for the sidebar (>= 1180px). */
export function SidebarNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Staff" className="flex flex-col gap-1">
      <ul role="list" className="flex flex-col gap-1">
        {STAFF_NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-sm px-3 text-body transition-colors duration-200",
                  active
                    ? "bg-accent-tint font-semibold text-accent"
                    : "text-label hover:bg-fill",
                )}
              >
                <Icon name={item.icon} size={22} className={active ? "text-accent" : "text-label-2"} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div aria-hidden="true" className="mx-3 my-2 h-px bg-separator" />
      <Link
        href={GUEST_BOOKING_LINK.href}
        className="flex min-h-11 items-center gap-3 rounded-sm px-3 text-body text-label transition-colors duration-200 hover:bg-fill"
      >
        <Icon name={GUEST_BOOKING_LINK.icon} size={22} className="text-label-2" />
        <span className="flex-1">{GUEST_BOOKING_LINK.label}</span>
        <Icon name="external" size={16} className="text-label-3" />
      </Link>
    </nav>
  );
}

/** Horizontal navigation inside the top bar (StaffShell layout="bar", >= 1180px). */
export function TopBarNav() {
  const pathname = usePathname();
  const items = [...STAFF_NAV, GUEST_BOOKING_LINK];
  return (
    <nav aria-label="Staff">
      <ul role="list" className="flex items-center gap-1">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-sm px-3 text-subhead font-medium transition-colors duration-200",
                  active ? "bg-accent-tint font-semibold text-accent" : "text-text-secondary hover:bg-fill hover:text-text-primary",
                )}
              >
                <Icon name={item.icon} size={20} />
                {item.tabLabel ?? item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Bottom tab bar for tablet and phone (< 1180px). */
export function TabBarNav() {
  const pathname = usePathname();
  const items = [...STAFF_NAV, GUEST_BOOKING_LINK];
  return (
    <nav
      aria-label="Staff"
      className="material-bar hairline-t fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] side:hidden"
    >
      <ul role="list" className="mx-auto flex h-[var(--tabbar-h)] max-w-[640px] items-stretch">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="flex min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-sm text-caption font-medium",
                  "transition-colors duration-200 focus-visible:-outline-offset-2",
                  active ? "text-accent" : "text-text-secondary hover:text-text-primary",
                )}
              >
                <Icon name={item.icon} size={24} strokeWidth={active ? 2.1 : 1.75} />
                <span className="truncate">{item.tabLabel ?? item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
