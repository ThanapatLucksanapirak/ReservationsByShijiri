import type { Metadata } from "next";
import { StaffShell } from "@/components/shell";
import { WaitlistDevHarness } from "@/features/waitlist/DevHarness";

export const metadata: Metadata = { title: "Dev harness · Waitlist", robots: { index: false, follow: false } };

/** Dev harness for feat-waitlist components (testers use it too). A static segment wins over /w/[token]. */
export default function Page() {
  return (
    <StaffShell layout="bar">
      <WaitlistDevHarness />
    </StaffShell>
  );
}
