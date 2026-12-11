import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { LocationEditorFrame } from "@/features/admin";
import { getStore } from "@/lib/server";

// Reads the in-memory store per request (locations can be added or reset at runtime).
export const dynamic = "force-dynamic";

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locationId = decodeURIComponent(id);
  // Unknown location: a real 404 instead of a 200 "soft 404". (The client frame
  // still has an empty state for a location removed while the page is open.)
  if (!getStore().locations.some((l) => l.id === locationId)) notFound();
  return <LocationEditorFrame locationId={locationId}>{children}</LocationEditorFrame>;
}
