// STUB created by core-ui - owned by feat-guest
import type { Metadata } from "next";
import { Button, Card, EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Book a table" };

export default function BookPage() {
  return (
    <>
      <h1 className="text-large-title text-label">Book a table</h1>
      <p className="mt-1 text-body text-label-2">Shijiri Demo (mock location)</p>
      <Card className="mt-6" padding="none">
        <EmptyState
          icon="calendar"
          title="Guest booking is on its way"
          body="Pick a date, party size and time, then hold the table with a mock card. Built by feat-guest."
          action={
            <Button href="/" variant="tinted">
              Demo home
            </Button>
          }
        />
      </Card>
    </>
  );
}
