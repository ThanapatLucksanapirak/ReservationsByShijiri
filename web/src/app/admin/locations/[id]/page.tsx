import type { Metadata } from "next";
import { DetailsSection } from "@/features/admin";

export const metadata: Metadata = { title: "Settings · Location" };

/** Narrow screens: the section list (rendered by the layout). Wide screens: Details next to it. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DetailsSection locationId={decodeURIComponent(id)} />;
}
