// STUB created by core-ui - owned by feat-ops
import type { Metadata } from "next";
import { Card, EmptyState } from "@/components/ui";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Demo tools" };

export default function Page() {
  return (
    <>
      <PageHeader title="Demo tools" subtitle="Clock, mock messages and reset" />
      <PageBody>
        <Card padding="none">
          <EmptyState icon="flask" title="Demo tools are on their way" body="Move the demo clock, read the mock outbox and reset the data. Built by feat-ops." />
        </Card>
      </PageBody>
    </>
  );
}
