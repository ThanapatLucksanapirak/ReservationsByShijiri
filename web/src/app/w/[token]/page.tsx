import type { Metadata } from "next";
import { GuestWaitlistStatus } from "@/features/waitlist";

export const metadata: Metadata = { title: "Your place in line", robots: { index: false, follow: false } };

// Next 16: `params` is a Promise.
export default async function WaitlistStatusPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <GuestWaitlistStatus token={token} />;
}
