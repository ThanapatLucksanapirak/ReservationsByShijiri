"use client";

import { Badge, Banner, ListRow, SegmentedControl } from "@/components/ui";
import { useStaffRole } from "@/lib/client";
import type { ID, StaffRole } from "@/lib/domain/types";
import { Group, SectionFrame } from "../parts";

const ROLES: { value: StaffRole; label: string; can: string }[] = [
  { value: "owner", label: "Owner", can: "Everything, including locations, payments and staff." },
  { value: "manager", label: "Manager", can: "Settings for their location, fees and refunds, the host stand." },
  { value: "host", label: "Host", can: "The host stand: bookings, walk-ins, the waitlist and the floor." },
];

const MOCK_STAFF: { name: string; role: StaffRole; email: string }[] = [
  { name: "Shijiri Owner", role: "owner", email: "owner@example.com" },
  { name: "Maya Chen", role: "manager", email: "maya@example.com" },
  { name: "Jordan Reyes", role: "host", email: "jordan@example.com" },
  { name: "Ama Owusu", role: "host", email: "ama@example.com" },
];

const ROLE_LABEL: Record<StaffRole, string> = { owner: "Owner", manager: "Manager", host: "Host" };

export function StaffSection({ locationId }: { locationId: ID }) {
  const { role, setRole } = useStaffRole();
  return (
    <SectionFrame locationId={locationId} slug="staff">
      <Banner tone="mock" title="Placeholder">
        Sign-in and roles arrive with the real database (Phase 2). Nothing here limits what anyone can do yet.
      </Banner>

      <section aria-labelledby="staff-viewing" className="flex flex-col gap-2">
        <h2 id="staff-viewing" className="px-4 text-footnote font-semibold text-text-secondary">
          Viewing as
        </h2>
        <div className="rounded-md bg-[var(--group-bg)] p-4 shadow-[var(--group-shadow)]">
          <SegmentedControl
            aria-labelledby="staff-viewing"
            options={ROLES.map((r) => ({ value: r.value, label: r.label }))}
            value={role}
            onChange={setRole}
            fullWidth
          />
        </div>
        <p className="px-4 text-footnote text-text-secondary">
          Only on this device. The role is written into the activity log so you can try the flows as each person.
        </p>
      </section>

      <Group header="Team (mock)">
        {MOCK_STAFF.map((p) => (
          <ListRow key={p.email} title={p.name} subtitle={p.email} trailing={<Badge tone={p.role === "host" ? "neutral" : "blue"}>{ROLE_LABEL[p.role]}</Badge>} />
        ))}
      </Group>

      <Group header="What each role can do">
        {ROLES.map((r) => (
          <ListRow key={r.value} title={r.label} subtitle={r.can} />
        ))}
      </Group>
    </SectionFrame>
  );
}
