import type { Metadata } from "next";
import { HostDashboard } from "@/features/host";

export const metadata: Metadata = { title: "Host" };

export default function Page() {
  return <HostDashboard />;
}
