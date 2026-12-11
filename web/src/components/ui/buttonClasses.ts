import { cn } from "@/lib/ui/cn";

export type ButtonVariant =
  | "filled"
  | "tinted"
  | "plain"
  | "gray"
  | "destructive"
  | "plainDestructive";
export type ButtonSize = "sm" | "md" | "lg";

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

/** Button look as a class string, for custom elements (e.g. <summary>, <label>). */
export function buttonClasses({
  variant = "filled",
  size = "md",
  fullWidth,
  disabled,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  disabled?: boolean;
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
