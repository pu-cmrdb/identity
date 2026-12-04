import "./src/env";

import type { NextConfig } from "next";

const config: NextConfig = {
  experimental: {
    agentUpgrade: false,
  },
  agentRules: false,
  images: {
    unoptimized: true,
  },
  output: "standalone",
  typescript: {
    tsconfigPath: "./tsconfig.app.json",
  },
};

export default config;
