import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@toppa/ui", "@toppa/auth", "@toppa/db"],
  poweredByHeader: false,
};

export default config;
