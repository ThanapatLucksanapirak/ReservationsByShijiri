// STUB created by core-ui - owned by feat-admin
import type { Metadata } from "next";
import { Card, EmptyState } from "@/components/ui";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return (
    <>
      <PageHeader title="Settings" subtitle="Locations, tables, hours and rules" />
      <PageBody>
        <Card padding="none">
          <EmptyState icon="gear" title="Settings are on their way" body="Add and edit locations, tables, turn times and deposit rules. Built by feat-admin." />
        </Card>
      </PageBody>
    </>
  );
}
