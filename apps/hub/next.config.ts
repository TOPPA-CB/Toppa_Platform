import type { NextConfig } from "next";
import { securityHeaders } from "@toppa/ui/security-headers";

const config: NextConfig = {
  transpilePackages: ["@toppa/ui", "@toppa/auth", "@toppa/db"],
  poweredByHeader: false,
  headers: async () => securityHeaders(),
};

export default config;
