import Link from "next/link";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/ui/cn";
import { Icon } from "./Icon";

export interface GroupedListProps {
  /** Small caption above the group (also its accessible name). */
  header?: ReactNode;
  /** Explanatory text under the group. */
  footer?: ReactNode;
  /** Action shown at the right of the header (e.g. a plain "Add" button). */
  headerAction?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Accessible name when there is no visible header. */
  "aria-label"?: string;
  /** Set false when rows are not ListRow <li> elements. Default true. */
  asList?: boolean;
  /** Heading level of the header so it fits the page outline. Default 3 (h3). */
  headingLevel?: 2 | 3 | 4;
}

/** Inset grouped list: rounded surface, hairline separators between rows. */
export function GroupedList({
  header,
  footer,
  headerAction,
  children,
  className,
  asList = true,
  headingLevel = 3,
  ...aria
}: GroupedListProps) {
  const headerId = useId();
  const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
  const labelProps = header
    ? { "aria-labelledby": headerId }
    : { "aria-label": aria["aria-label"] };
  return (
    <section className={cn("w-full", className)} {...labelProps}>
      {(header || headerAction) && (
        <div className="flex min-h-8 items-end justify-between gap-3 px-4 pb-1.5">
          {header ? (
            <Heading
              id={headerId}
              className="text-footnote font-semibold text-text-secondary"
            >
              {header}
            </Heading>
          ) : (
            <span />
          )}
          {headerAction}
        </div>
      )}
      {asList ? (
        <ul role="list" className="overflow-hidden rounded-md bg-[var(--group-bg)] shadow-[var(--group-shadow)]">
          {children}
        </ul>
      ) : (
        <div className="overflow-hidden rounded-md bg-[var(--group-bg)] shadow-[var(--group-shadow)]">{children}</div>
      )}
      {footer && <p className="px-4 pt-2 text-footnote text-text-secondary">{footer}</p>}
    </section>
  );
}

export interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Icon / avatar at the start. */
  leading?: ReactNode;
  /** Value, badge, switch or button at the end. */
  trailing?: ReactNode;
  /** Disclosure chevron (defaults to true for href rows). */
  chevron?: boolean;
  onClick?: () => void;
  href?: string;
  selected?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  /** Extra content under the title block (full width). */
  children?: ReactNode;
  className?: string;
  "aria-label"?: string;
}

/** One row of a GroupedList. Renders <li> with a link, button or static row. */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  chevron,
  onClick,
  href,
  selected = false,
  destructive = false,
  disabled = false,
  children,
  className,
  ...aria
}: ListRowProps) {
  const interactive = !disabled && (!!href || !!onClick);
  const showChevron = chevron ?? !!href;
  const inner = (
    <>
      {leading && <span className="flex shrink-0 items-center text-label-2">{leading}</span>}
      <span className="flex min-w-0 flex-1 flex-col py-2.5 text-left">
        <span
          className={cn(
            "text-body [overflow-wrap:anywhere]",
            destructive ? "text-danger-text" : selected ? "font-semibold text-label" : "text-label",
          )}
        >
          {title}
        </span>
        {subtitle && (
          <span className="text-subhead text-label-2 [overflow-wrap:anywhere]">{subtitle}</span>
        )}
        {children}
      </span>
      {trailing && (
        <span className="flex shrink-0 items-center gap-2 text-body text-label-2">{trailing}</span>
      )}
      {selected && <Icon name="check" size={20} className="text-accent" strokeWidth={2.25} />}
      {showChevron && <Icon name="chevron-right" size={16} className="text-label-3" strokeWidth={2.25} />}
    </>
  );
  const rowClasses = cn(
    "flex min-h-[var(--row-min)] w-full items-center gap-3 px-4",
    interactive &&
      "transition-colors duration-[var(--duration-fast)] hover:bg-[var(--group-hover)] active:bg-fill focus-visible:-outline-offset-2",
    disabled && "opacity-45",
  );
  return (
    <li
      className={cn(
        "relative before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-separator before:content-[''] first:before:hidden",
        selected && "bg-accent-tint",
        className,
      )}
    >
      {href && !disabled ? (
        <Link
          href={href}
          className={rowClasses}
          aria-current={selected ? "true" : undefined}
          onClick={onClick}
          {...aria}
        >
          {inner}
        </Link>
      ) : onClick ? (
        <button
          type="button"
          className={rowClasses}
          onClick={onClick}
          disabled={disabled}
          aria-pressed={selected || undefined}
          {...aria}
        >
          {inner}
        </button>
      ) : (
        <div className={rowClasses} {...aria}>
          {inner}
        </div>
      )}
    </li>
  );
}
