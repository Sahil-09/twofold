import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  experimental: { agentUpgrade: "security" },
  serverExternalPackages: ["mongodb", "web-push", "playwright-core", "@sparticuz/chromium"],
  outputFileTracingIncludes: {
    "/": ["./node_modules/playwright-core/**/*", "./node_modules/@sparticuz/chromium/**/*"],
    "/api/cron/price": ["./node_modules/playwright-core/**/*", "./node_modules/@sparticuz/chromium/**/*"],
  },
};


export default withSentryConfig(nextConfig);
