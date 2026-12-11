import { cn } from "@/lib/ui/cn";
import { brand } from "./brand";

export interface BrandMarkProps {
  className?: string;
  /** Visual size: "md" = title-3 (default), "sm" = headline. */
  size?: "sm" | "md";
}

/**
 * Brand slot. Shows the owner's logo (brand.logo / brand.logoDark at --brand-logo-height)
 * when configured, otherwise the name "Shijiri" as live text in --font-brand-display and
 * --brand-accent. The text fallback is not a logo: do not decorate it.
 */
export function BrandMark({ className, size = "md" }: BrandMarkProps) {
  if (brand.logo) {
    const dark = brand.logoDark ?? brand.logo;
    return (
      <picture className={cn("inline-flex", className)}>
        <source srcSet={dark} media="(prefers-color-scheme: dark)" />
        <img src={brand.logo} alt={brand.name} style={{ height: "var(--brand-logo-height)", width: "auto" }} />
      </picture>
    );
  }
  return (
    <span
      data-brand-mark=""
      className={cn(
        "font-brand-display whitespace-nowrap font-semibold tracking-[0.04em] text-brand-accent",
        size === "md" ? "text-title-3" : "text-headline",
        className,
      )}
    >
      {brand.name}
    </span>
  );
}
