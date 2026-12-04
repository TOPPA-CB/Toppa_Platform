import type { Metadata } from "next";
import type { ReactNode } from "react";
import { RootHtml } from "@toppa/ui";
import "@toppa/ui/tokens.css";

export const metadata: Metadata = {
  title: "Toppa Live",
  description: "Live streams and replays for parents, fans and the public.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <RootHtml>{children}</RootHtml>;
}
