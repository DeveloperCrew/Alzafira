import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "../styles/fonts.css";

export const metadata: Metadata = {
  title: "Billing & Payments · Al Zafira",
  description: "Restaurant management system demo for Al Zafira.",
  icons: { icon: "/assets/images/al-zafira-logo.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#2A1610",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
