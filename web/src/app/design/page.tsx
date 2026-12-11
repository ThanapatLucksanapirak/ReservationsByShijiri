import type { Metadata } from "next";
import { Gallery } from "./Gallery";

export const metadata: Metadata = { title: "Design gallery" };

export default function DesignPage() {
  return <Gallery />;
}
