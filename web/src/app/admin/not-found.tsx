import Link from "next/link";
import { EmptyState } from "@/components/ui";

/** 404 inside the admin shell (unknown location id or section). Status code is 404. */
export default function AdminNotFound() {
  return (
    <div className="px-4 py-10 md:px-6">
      <EmptyState
        icon="map-pin"
        titleAs="h1"
        title="We can't find that setting"
        body="This location or section doesn't exist. It may have been removed when the demo data was reset."
        action={
          <Link href="/admin" className="inline-flex min-h-11 items-center font-semibold text-accent">
            Back to locations
          </Link>
        }
      />
    </div>
  );
}
