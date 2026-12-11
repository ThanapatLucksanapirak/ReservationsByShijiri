import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { BookFlow } from "@/features/booking";

export const metadata: Metadata = { title: "Book a table" };

export default function BookPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton width={90} height={16} />
          <Skeleton width="70%" height={40} />
          <Skeleton shape="block" height={56} className="mt-6 rounded-md" />
        </div>
      }
    >
      <BookFlow />
    </Suspense>
  );
}
