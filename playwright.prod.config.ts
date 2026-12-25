import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

// Two production servers. The first cannot reach its database. The second has a
// throwaway one (tests/fixtures/desk-server.ts, on the port before) and is the desk
// people sign in to. "localhost", because passkeys do not work on an IP address.
const base = Number(process.env.PW_PROD_PORT ?? 3117);
const key = (process.env.PW_DESK_KEY ??= randomBytes(32).toString("hex"));
const databases = ["http://127.0.0.1:31999", `http://127.0.0.1:${base - 1}`];
const servers = databases.map((database, i) => ({
  command: `npm run start -- --hostname 127.0.0.1 --port ${base + i}`,
  url: `http://127.0.0.1:${base + i}/`,
  reuseExistingServer: false,
  env: {
    SUPABASE_URL: database,
    SUPABASE_SERVICE_ROLE_KEY: key,
    ADMIN_RP_ID: "localhost",
    ADMIN_ORIGIN: `http://localhost:${base + i}`,
    LINE_CHANNEL_ACCESS_TOKEN: "",
    GOOGLE_PLACES_API_KEY: "",
    GOOGLE_PLACES_ID: "",
  },
}));

export default defineConfig({
  testDir: "./tests/prod",
  outputDir: "test-results/prod",
  timeout: 90000,
  // Every read of the throwaway database starts a psql, which is slow on a busy computer.
  expect: { timeout: 15000 },
  webServer: [{ command: `npx tsx tests/fixtures/desk-server.ts ${base - 1}`, url: `http://127.0.0.1:${base - 1}/`, reuseExistingServer: false }, ...servers],
  use: { baseURL: `http://localhost:${base}` },
  projects: [1440, 390].map(width => ({
    name: String(width),
    use: { viewport: { width, height: width === 390 ? 844 : 960 } },
  })),
});
