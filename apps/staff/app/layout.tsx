import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@toppa/ui/tokens.css";

export const metadata: Metadata = {
  title: "Toppa Portal",
  description: "Ops, MCR and the video repository. Toppa staff only.",
  // Staff-only: keep it out of search engines. Sign-in and roles enforce access (Sprint 0).
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-AU">
      <body>{children}</body>
    </html>
  );
}
