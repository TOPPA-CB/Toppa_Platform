import type { Metadata } from "next";
import type { ReactNode } from "react";
import { RootHtml } from "@toppa/ui";
import "@toppa/ui/tokens.css";

export const metadata: Metadata = {
  title: "Toppa Analysis Hub",
  description: "Review, analysis and stats for coaches, analysts and leagues.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <RootHtml>{children}</RootHtml>;
}
