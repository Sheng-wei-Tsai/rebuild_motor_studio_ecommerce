import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

// Two production servers. The first cannot reach its database. The second has a
// throwaway one (tests/fixtures/desk-server.ts, on the port before) and is the desk
// people sign in to. Each has two hosts, as the real site does: "localhost" is the public
// site and "desk.localhost" the desk. (Passkeys do not work on an IP address.)
const base = Number(process.env.PW_PROD_PORT ?? 3117);
const key = (process.env.PW_DESK_KEY ??= randomBytes(32).toString("hex"));
const databases = ["http://127.0.0.1:31999", `http://127.0.0.1:${base - 1}`];
const env = (i: number) => ({
  SUPABASE_URL: databases[i],
  SUPABASE_SERVICE_ROLE_KEY: key,
  NEXT_PUBLIC_SITE_URL: `http://localhost:${base + i}`,
  ADMIN_RP_ID: "desk.localhost",
  ADMIN_ORIGIN: `http://desk.localhost:${base + i}`,
  LINE_CHANNEL_ACCESS_TOKEN: "",
  GOOGLE_PLACES_API_KEY: "",
  GOOGLE_PLACES_ID: "",
});
const start = (i: number) => `npm run start -- --hostname 127.0.0.1 --port ${base + i}`;
const ready = (i: number) => `http://127.0.0.1:${base + i}/`;

export default defineConfig({
  testDir: "./tests/prod",
  outputDir: "test-results/prod",
  timeout: 90000,
  // Every read of the throwaway database starts a psql, which is slow on a busy computer.
  expect: { timeout: 15000 },
  // Started one after another. The hosts are written into the build (next.config.mjs), so the
  // second server builds first. PW_PROD_BUILT=1 skips that when nothing but tests has changed.
  webServer: [
    { command: `node --import tsx tests/fixtures/desk-server.ts ${base - 1}`, url: `http://127.0.0.1:${base - 1}/`, reuseExistingServer: false,
      // Asked to stop, it takes its Postgres along. Without this it is killed, and Postgres stays.
      // Not through npx: that kills it before the clean-up is done.
      gracefulShutdown: { signal: "SIGTERM", timeout: 30_000 } },
    { command: `${process.env.PW_PROD_BUILT ? "" : "npm run build && "}${start(1)}`, url: ready(1), env: env(1), reuseExistingServer: false, timeout: 600_000 },
    { command: start(0), url: ready(0), env: env(0), reuseExistingServer: false },
  ],
  use: { baseURL: `http://localhost:${base}` },
  projects: [1440, 390].map(width => ({
    name: String(width),
    use: { viewport: { width, height: width === 390 ? 844 : 960 } },
  })),
});
