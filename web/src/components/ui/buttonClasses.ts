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
  /* DESIGN.md: filled = --accent + --text-on-accent; hover ~6% toward the text colour; pressed = --accent-pressed. */
  filled:
    "bg-accent text-text-on-accent hover:bg-[color-mix(in_srgb,var(--accent)_92%,var(--text-primary))] active:bg-accent-pressed",
  tinted:
    "bg-accent-tint text-accent hover:bg-accent-bg-hover active:bg-accent-bg-hover",
  plain: "bg-transparent text-accent hover:bg-accent-tint active:bg-accent-tint",
  gray: "bg-fill text-text-primary hover:bg-fill-strong active:bg-fill-strong",
  destructive:
    "bg-danger-solid text-text-on-accent hover:bg-danger-solid-pressed active:bg-danger-solid-pressed",
  plainDestructive: "bg-transparent text-danger-text hover:bg-danger-bg active:bg-danger-bg",
};

/* sm is visually 36px tall but keeps a 44px hit area via the ::after expander. */
const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3.5 text-subhead font-semibold rounded-sm gap-1.5 after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
  md: "min-h-11 px-4 text-headline rounded-sm gap-2",
  lg: "min-h-[50px] px-5 text-headline rounded-md gap-2",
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
    "transition-[background-color,opacity,transform] duration-[var(--duration-fast)] ease-standard active:scale-[0.98]",
    variantClasses[variant],
    sizeClasses[size],
    fullWidth && "w-full",
    /* DESIGN.md: disabled = --fill + --text-tertiary label, no opacity tricks */
    disabled &&
      "pointer-events-none !bg-fill !text-text-tertiary",
    className,
  );
}
