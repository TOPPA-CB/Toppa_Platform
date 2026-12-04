import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@toppa/ui/tokens.css";

export const metadata: Metadata = {
  title: "Toppa Staff",
  description: "Ops, MCR and the video repository for Toppa staff and operators.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-AU">
      <body>{children}</body>
    </html>
  );
}
