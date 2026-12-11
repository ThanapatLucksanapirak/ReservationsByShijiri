import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { SectionRouter } from "@/features/admin";
import { SECTION_ALIASES, sectionInfo } from "@/features/admin/model";

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const { section } = await params;
  return { title: `Settings · ${sectionInfo(section)?.title ?? sectionInfo(SECTION_ALIASES[section] ?? "")?.title ?? "Location"}` };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id, section }, query] = await Promise.all([params, searchParams]);
  const info = sectionInfo(section);
  if (!info) {
    // Old / documented-elsewhere slugs for a real section (e.g. booking-rules -> booking).
    const alias = SECTION_ALIASES[section];
    if (alias) {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(query)) for (const one of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, one);
      permanentRedirect(`/admin/locations/${encodeURIComponent(decodeURIComponent(id))}/${alias}${qs.size ? `?${qs}` : ""}`);
    }
    notFound();
  }
  return <SectionRouter locationId={decodeURIComponent(id)} section={info.slug} welcome={query.welcome === "1"} />;
}
