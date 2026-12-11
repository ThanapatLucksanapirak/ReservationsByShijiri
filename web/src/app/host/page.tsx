// STUB created by core-ui - owned by feat-host
import type { Metadata } from "next";
import { Card, EmptyState } from "@/components/ui";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Host" };

export default function Page() {
  return (
    <>
      <PageHeader title="Host" subtitle="Shijiri Demo (mock location)" />
      <PageBody>
        <Card padding="none">
          <EmptyState icon="table" title="The host stand is on its way" body="Live floor, today's reservations, walk-ins and the waitlist. Built by feat-host." />
        </Card>
      </PageBody>
    </>
  );
}
