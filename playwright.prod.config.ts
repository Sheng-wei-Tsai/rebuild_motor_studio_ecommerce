import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

// Pass the same ephemeral credential to next start and the Playwright workers.
const credential = process.env.PW_LAUNCH_ADMIN ??= randomBytes(32).toString("hex");
const base = Number(process.env.PW_PROD_PORT ?? 3117);
const servers = [base, base + 1].map((port, i) => ({
  command: `npm run start -- --hostname 127.0.0.1 --port ${port}`,
  url: `http://127.0.0.1:${port}/`,
  reuseExistingServer: false,
  env: {
    SUPABASE_URL: "http://127.0.0.1:31999",
    SUPABASE_SERVICE_ROLE_KEY: randomBytes(32).toString("hex"),
    JOURNAL_ADMIN_TOKEN: i ? "" : credential,
    LINE_CHANNEL_ACCESS_TOKEN: "",
    GOOGLE_PLACES_API_KEY: "",
    GOOGLE_PLACES_ID: "",
  },
}));

export default defineConfig({
  testDir: "./tests/prod",
  outputDir: "test-results/prod",
  timeout: 90000,
  webServer: servers,
  use: { baseURL: servers[0].url },
  projects: [1440, 390].map(width => ({
    name: String(width),
    use: { viewport: { width, height: width === 390 ? 844 : 960 } },
  })),
});
