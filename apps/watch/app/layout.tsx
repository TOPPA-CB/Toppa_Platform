import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@toppa/ui/tokens.css";

export const metadata: Metadata = {
  title: "Toppa Watch",
  description: "Live streams and replays for parents, fans and the public.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-AU">
      <body>{children}</body>
    </html>
  );
}
