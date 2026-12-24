import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false, devIndicators: false, agentRules: false, experimental: { agentUpgrade: false },
  // Both are safe in the browser: this key only allows what the database grants to visitors.
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL ?? "",
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "",
  },
};
export default config;
