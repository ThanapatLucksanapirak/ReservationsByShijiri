import Link from "next/link";
import { cn } from "@/lib/ui/cn";
import { BrandMark } from "./BrandMark";

export interface WordmarkProps {
  /** Where the wordmark links to. Default "/". Pass null for plain text. */
  href?: string | null;
  size?: "sm" | "md";
  /** Suffix after the brand mark. Default "Reservations". Pass "" for the brand alone. */
  product?: string;
  className?: string;
}

/** Brand slot (BrandMark: logo or the text "Shijiri") + optional product name. No invented logo. */
export function Wordmark({
  href = "/",
  size = "md",
  product = "Reservations",
  className,
}: WordmarkProps) {
  const content = (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <BrandMark size={size} />
      {/* Real space so the text reads "Shijiri Reservations" (label-in-name, 2.5.3). */}
      {product && " "}
      {product && (
        <span className={cn("font-normal text-text-secondary", size === "md" ? "text-callout" : "text-subhead")}>
          {product}
        </span>
      )}
    </span>
  );
  if (href === null) return <span className={className}>{content}</span>;
  return (
    <Link
      href={href}
      className={cn("inline-flex min-h-11 items-center rounded-sm", className)}
      // Starts with the visible text (2.5.3 Label in Name), then says where it goes.
      aria-label={`${product ? `Shijiri ${product}` : "Shijiri"}, demo home`}
    >
      {content}
    </Link>
  );
}
