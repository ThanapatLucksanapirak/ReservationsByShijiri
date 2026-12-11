import Link from "next/link";
import {
  forwardRef,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";
import { cn } from "@/lib/ui/cn";
import { Spinner } from "./Spinner";

export type ButtonVariant =
  | "filled"
  | "tinted"
  | "plain"
  | "gray"
  | "destructive"
  | "plainDestructive";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonOwnProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, sets aria-busy and blocks clicks. */
  loading?: boolean;
  fullWidth?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  disabled?: boolean;
  /** When set the button renders as a link (<a>, client-side for "/..." paths). */
  href?: string;
}

export type ButtonProps = ButtonOwnProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof ButtonOwnProps> &
  Pick<AnchorHTMLAttributes<HTMLAnchorElement>, "target" | "rel" | "download">;

const variantClasses: Record<ButtonVariant, string> = {
  filled:
    "bg-accent-solid text-on-accent hover:bg-accent-solid-hover active:bg-accent-solid-hover",
  tinted: "bg-accent-bg text-accent-text hover:bg-accent-bg-hover active:bg-accent-bg-hover",
  plain: "bg-transparent text-accent-text hover:bg-accent-bg active:bg-accent-bg",
  gray: "bg-fill text-label hover:bg-fill-hover active:bg-fill-hover",
  destructive:
    "bg-red-solid text-on-accent hover:bg-red-solid-hover active:bg-red-solid-hover",
  plainDestructive: "bg-transparent text-red-text hover:bg-red-bg active:bg-red-bg",
};

/* sm is visually 36px tall but keeps a 44px hit area via the ::after expander. */
const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3.5 text-subhead rounded-sm gap-1.5 after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
  md: "min-h-11 px-4 text-body rounded-md gap-2",
  lg: "min-h-[50px] px-5 text-body rounded-md gap-2",
};

export function buttonClasses({
  variant = "filled",
  size = "md",
  fullWidth,
  disabled,
  className,
}: Pick<ButtonOwnProps, "variant" | "size" | "fullWidth" | "disabled"> & {
  className?: string;
}) {
  return cn(
    "relative inline-flex select-none items-center justify-center whitespace-nowrap font-semibold",
    "transition-[background-color,opacity,transform] duration-200 ease-ios active:scale-[0.98]",
    variantClasses[variant],
    sizeClasses[size],
    fullWidth && "w-full",
    disabled && "pointer-events-none opacity-45",
    className,
  );
}

export const Button = forwardRef<HTMLButtonElement | HTMLAnchorElement, ButtonProps>(
  function Button(
    {
      variant = "filled",
      size = "md",
      loading = false,
      fullWidth = false,
      leading,
      trailing,
      disabled = false,
      href,
      className,
      children,
      type,
      target,
      rel,
      download,
      onClick,
      ...rest
    },
    ref,
  ) {
    const inactive = disabled || loading;
    const classes = buttonClasses({
      variant,
      size,
      fullWidth,
      disabled: disabled && !loading,
      className: cn(loading && "cursor-progress", className),
    });
    const content = (
      <>
        {loading ? <Spinner size={size === "sm" ? 16 : 18} label={null} /> : leading}
        <span className="min-w-0 truncate">{children}</span>
        {!loading && trailing}
        {loading && <span className="sr-only">Loading</span>}
      </>
    );

    if (href !== undefined) {
      const anchorProps = {
        className: classes,
        target,
        rel: rel ?? (target === "_blank" ? "noopener noreferrer" : undefined),
        download,
        "aria-disabled": inactive || undefined,
        "aria-busy": loading || undefined,
        tabIndex: inactive ? -1 : undefined,
        onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
          if (inactive) {
            event.preventDefault();
            return;
          }
          (onClick as unknown as React.MouseEventHandler<HTMLAnchorElement> | undefined)?.(
            event,
          );
        },
        "aria-label": rest["aria-label"],
        "aria-describedby": rest["aria-describedby"],
        id: rest.id,
        title: rest.title,
      };
      const internal = href.startsWith("/") && !href.startsWith("//") && !download;
      return internal ? (
        <Link href={href} ref={ref as Ref<HTMLAnchorElement>} {...anchorProps}>
          {content}
        </Link>
      ) : (
        <a href={href} ref={ref as Ref<HTMLAnchorElement>} {...anchorProps}>
          {content}
        </a>
      );
    }

    return (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        type={type ?? "button"}
        className={classes}
        disabled={disabled}
        aria-disabled={loading || undefined}
        aria-busy={loading || undefined}
        onClick={(event) => {
          if (loading) {
            event.preventDefault();
            return;
          }
          onClick?.(event);
        }}
        {...rest}
      >
        {content}
      </button>
    );
  },
);
