import type { Metadata } from "next";
import { OpsPage } from "@/features/ops";

export const metadata: Metadata = { title: "Demo tools" };

export default function Page() {
  return <OpsPage />;
}
