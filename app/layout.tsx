import type { Metadata, Viewport } from "next";
import "./globals.css";
import { APP_ENV, SITE_URL } from "@/lib/config";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Lendability: get lender-ready before you apply", template: "%s | Lendability" },
  description: "Lendability shows real estate investors what a lender will see, builds the loan package, finds lenders that fit, and tracks the file to closing. Fix-and-flip, ground-up and DSCR loans.",
  robots: APP_ENV === "production" ? undefined : { index: false, follow: false }
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0C241D" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Figtree:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
