import type { ReactNode } from "react";
import { StaffShell } from "@/components/shell/StaffShell";

/** /host: top-bar shell (no sidebar) so the floor gets the full width. Dark by default (ThemeScope). */
export default function Layout({ children }: { children: ReactNode }) {
  return <StaffShell layout="bar">{children}</StaffShell>;
}
