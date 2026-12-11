import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/Toast";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Shijiri Reservations (Demo)",
    template: "%s · Shijiri Reservations (Demo)",
  },
  description:
    "Reservations, waitlist and host stand for the Shijiri restaurant group. Demo build with mock data: nothing is saved, no real bookings or payments.",
  robots: { index: false, follow: false },
};

// Pinch-zoom stays enabled (no maximum-scale / user-scalable=no).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0d" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
