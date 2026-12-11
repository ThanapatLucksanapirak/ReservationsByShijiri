// STUB created by core-ui - owned by feat-waitlist
import type { Metadata } from "next";
import { Card, EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Your place in line" };

// Next 16: `params` is a Promise.
export default async function WaitlistStatusPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <>
      <h1 className="text-large-title text-label">Your place in line</h1>
      <Card className="mt-6" padding="none">
        <EmptyState
          icon="clock"
          title="Live waitlist status"
          body={
            <>
              Coming soon (feat-waitlist). Link code:{" "}
              <span className="font-mono text-subhead [overflow-wrap:anywhere]">{token}</span>
            </>
          }
        />
      </Card>
    </>
  );
}
