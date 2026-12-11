import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/ui/cn";
import { Icon, type IconName } from "./Icon";

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> {
  /** Required accessible name, e.g. "Close". */
  "aria-label": string;
  icon: IconName;
  variant?: "plain" | "gray" | "tinted" | "filled";
  /** Button box: md = 44px, sm = 36px visual with a 44px hit area. */
  size?: "sm" | "md";
  iconSize?: number;
}

const variants = {
  plain: "text-accent hover:bg-accent-tint active:bg-accent-tint",
  gray: "bg-fill text-text-primary hover:bg-fill-strong active:bg-fill-strong",
  tinted: "bg-accent-tint text-accent hover:bg-accent-bg-hover",
  filled: "bg-accent text-text-on-accent hover:bg-accent-pressed",
} as const;

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    { icon, variant = "plain", size = "md", iconSize, className, type, disabled, ...rest },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type ?? "button"}
        disabled={disabled}
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center rounded-full",
          "transition-[background-color,opacity,transform] duration-200 ease-ios active:scale-95",
          size === "md"
            ? "size-11"
            : "size-9 after:absolute after:-inset-1 after:content-['']",
          variants[variant],
          disabled && "pointer-events-none opacity-45",
          className,
        )}
        {...rest}
      >
        <Icon name={icon} size={iconSize ?? (size === "md" ? 22 : 18)} />
      </button>
    );
  },
);
