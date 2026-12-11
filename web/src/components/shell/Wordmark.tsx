import Link from "next/link";
import { cn } from "@/lib/ui/cn";

export interface WordmarkProps {
  /** Where the wordmark links to. Default "/". Pass null for plain text. */
  href?: string | null;
  size?: "sm" | "md";
  /** Second line / suffix. Default "Reservations". */
  product?: string;
  className?: string;
}

/** Text-only wordmark: "Shijiri Reservations". No logo. */
export function Wordmark({
  href = "/",
  size = "md",
  product = "Reservations",
  className,
}: WordmarkProps) {
  const content = (
    <span
      className={cn(
        "inline-flex items-baseline gap-1.5 whitespace-nowrap tracking-tight",
        size === "md" ? "text-title-3" : "text-headline",
      )}
    >
      <span className="font-bold text-label">Shijiri</span>
      {product && <span className="font-normal text-label-2">{product}</span>}
    </span>
  );
  if (href === null) return <span className={className}>{content}</span>;
  return (
    <Link
      href={href}
      className={cn("inline-flex min-h-11 items-center rounded-sm", className)}
      aria-label={`Shijiri ${product || "Reservations"} demo home`}
    >
      {content}
    </Link>
  );
}
