import type { Metadata } from "next";
import { ManageReservation } from "@/features/booking";

export const metadata: Metadata = { title: "Your reservation" };

// Next 16: `params` is a Promise.
export default async function ManageReservationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ManageReservation token={token} />;
}
