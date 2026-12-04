import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@toppa/ui/tokens.css";

export const metadata: Metadata = {
  title: "Toppa Analysis Hub",
  description: "Review, analysis and stats for coaches, analysts and leagues.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-AU">
      <body>{children}</body>
    </html>
  );
}
