import Link from "next/link";
import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/ui/cn";

export interface CardProps extends HTMLAttributes<HTMLElement> {
  padding?: "none" | "sm" | "md" | "lg";
  /** Renders the whole card as a link with hover / press feedback. */
  href?: string;
  /** Element to render when not a link. Default "div". */
  as?: "div" | "section" | "article" | "li";
  /** Flat = no shadow (for cards sitting on a surface). */
  flat?: boolean;
}

const paddings = { none: "", sm: "p-3", md: "p-4", lg: "p-5 md:p-6" } as const;

export const Card = forwardRef<HTMLElement, CardProps>(function Card(
  { padding = "md", href, as = "div", flat = false, className, children, ...rest },
  ref,
) {
  const classes = cn(
    "block rounded-md bg-[var(--group-bg)] text-text-primary",
    !flat && "shadow-[var(--group-shadow)]",
    paddings[padding],
    href &&
      "transition-[transform,box-shadow,background-color] duration-200 ease-ios hover:shadow-elev-2 active:scale-[0.99]",
    className,
  );
  if (href) {
    return (
      <Link
        href={href}
        ref={ref as React.Ref<HTMLAnchorElement>}
        className={classes}
        {...(rest as HTMLAttributes<HTMLAnchorElement>)}
      >
        {children}
      </Link>
    );
  }
  const Tag = as as "div";
  return (
    <Tag ref={ref as React.Ref<HTMLDivElement>} className={classes} {...rest}>
      {children}
    </Tag>
  );
});
