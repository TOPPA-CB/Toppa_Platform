import type { NextConfig } from "next";
import { securityHeaders } from "@toppa/ui/security-headers";

// The public front door (toppa.com.au). Static pages and links only: no database,
// no sign-in, no payments (ADR 0004).
const config: NextConfig = {
  transpilePackages: ["@toppa/ui"],
  poweredByHeader: false,
  headers: async () => securityHeaders({ staticCsp: true }),
};

export default config;
