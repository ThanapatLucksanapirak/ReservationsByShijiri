"use client";

import type { ID } from "@/lib/domain/types";
import type { SectionSlug } from "./model";
import { BookingRulesSection } from "./sections/BookingRulesSection";
import { DetailsSection } from "./sections/DetailsSection";
import { FloorSection } from "./sections/FloorSection";
import { HoursSection } from "./sections/HoursSection";
import { PaymentsSection } from "./sections/PaymentsSection";
import { StaffSection } from "./sections/StaffSection";
import { TurnTimesSection } from "./sections/TurnTimesSection";

/** One settings section of one location (deep-linkable: /admin/locations/[id]/[section]). */
export function SectionRouter({ locationId, section, welcome }: { locationId: ID; section: SectionSlug; welcome?: boolean }) {
  switch (section) {
    case "details":
      return <DetailsSection locationId={locationId} welcome={welcome} />;
    case "hours":
      return <HoursSection locationId={locationId} />;
    case "floor":
      return <FloorSection locationId={locationId} />;
    case "turn-times":
      return <TurnTimesSection locationId={locationId} />;
    case "booking":
      return <BookingRulesSection locationId={locationId} />;
    case "payments":
      return <PaymentsSection locationId={locationId} />;
    case "staff":
      return <StaffSection locationId={locationId} />;
  }
}
