import type { Metadata } from "next";
import { LocationsList } from "@/features/admin";

export const metadata: Metadata = { title: "Settings · Locations" };

export default function Page() {
  return <LocationsList />;
}
