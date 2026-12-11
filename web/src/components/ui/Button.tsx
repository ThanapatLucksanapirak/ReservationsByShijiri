"use client";

import Link from "next/link";
import {
  forwardRef,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";
import { cn } from "@/lib/ui/cn";
import { buttonClasses } from "./buttonClasses";
import { Spinner } from "./Spinner";

import type { ButtonSize, ButtonVariant } from "./buttonClasses";

export type { ButtonSize, ButtonVariant };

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
