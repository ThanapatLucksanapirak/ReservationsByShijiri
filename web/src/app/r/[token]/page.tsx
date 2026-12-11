// STUB created by core-ui - owned by feat-guest
import type { Metadata } from "next";
import { Card, EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Your reservation" };

// Next 16: `params` is a Promise.
export default async function ManageReservationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <>
      <h1 className="text-large-title text-label">Your reservation</h1>
      <Card className="mt-6" padding="none">
        <EmptyState
          icon="calendar"
          title="Manage or cancel a booking"
          body={
            <>
              Coming soon (feat-guest). Link code:{" "}
              <span className="font-mono text-subhead [overflow-wrap:anywhere]">{token}</span>
            </>
          }
        />
      </Card>
    </>
  );
}
