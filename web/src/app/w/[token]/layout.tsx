import type { ReactNode } from "react";
import { GuestShell } from "@/components/shell/GuestShell";

export default function Layout({ children }: { children: ReactNode }) {
  return <GuestShell>{children}</GuestShell>;
}
