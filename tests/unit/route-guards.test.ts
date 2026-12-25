// Every route file under src/app, and what stands in front of it. A new route, or a
// new method on an old one, fails here until somebody has written down its guard.
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetMemoryTables } from "@/lib/store/table";

type Guard =
  | "admin" // forAdmin or checkAdmin: a signed-in person's session
  | "phone" // a phone signed in to /post
  | "cron" // CRON_SECRET
  | "shortcut" // JOURNAL_SHORTCUT_TOKEN
  | "line" // LINE's signature
  | "development" // answers 404 in every production build
  | "shop computer" // only on the computer that holds the stock ledger
  | "nothing here" // refuses everybody
  | { open: string }; // for everyone, and why that is right

const GUARDS: Record<string, Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", Guard>>> = {
  "admin/launch": { GET: "admin" },
  "api/admin/access": { GET: "admin", POST: "admin" },
  "api/admin/bookings": { GET: "admin", POST: "admin" },
  "api/admin/bookings/correct": { POST: "admin" },
  "api/admin/bookings/erase": { POST: "admin" },
  "api/admin/bookings/export": { POST: "admin" },
  "api/admin/bookings/search": { POST: "admin" },
  "api/admin/devices": { GET: "admin", POST: "admin" },
  "api/admin/enrol": { POST: { open: "adding a phone needs a one-time code; tries are limited; it never signs in" } },
  "api/admin/journal": { GET: "admin", POST: "admin", PATCH: "admin" },
  "api/admin/launch": { GET: "admin" },
  "api/admin/manuals": { GET: "admin", POST: "admin" },
  "api/admin/marketing": { GET: "admin" },
  "api/admin/materials": { GET: "nothing here" },
  "api/admin/materials/sale": { POST: "nothing here" },
  "api/admin/quote": { GET: "admin" },
  "api/admin/review-reply": { POST: "admin" },
  "api/admin/session": { GET: { open: "says only whether this browser is signed in" }, POST: { open: "signing in needs a passkey; tries are limited" } },
  "api/admin/vehicles": { GET: "admin", POST: "admin", PATCH: "admin" },
  "api/booking": { POST: { open: "a rider's own request; closed until the shop turns it on" } },
  "api/booking/manage": { POST: { open: "needs the 256-bit key from the rider's own link" } },
  "api/care/calendar": { GET: { open: "a calendar file made from the address alone; nothing is read or kept" } },
  "api/check": { POST: { open: "the public symptom check; nothing is kept" } },
  "api/cron/manual-sources": { GET: "cron" },
  "api/cron/sync": { GET: "cron" },
  "api/demo/line": { POST: "development" },
  "api/demo/shop": { GET: "development", POST: "development" },
  "api/journal/photos/[id]": { GET: { open: "published photos; unpublished ones answer 404 without a session" } },
  "api/journal/shortcut-upload": { POST: "shortcut" },
  "api/line/webhook": { GET: { open: "always 405" }, POST: "line" },
  "api/local-stock": { POST: "shop computer" },
  "api/marketing/event": { POST: { open: "adds one to a daily total from a fixed list" } },
  "api/post": { GET: "phone", POST: "phone" },
  "api/post/login": { POST: { open: "needs a one-time posting code; wrong tries use the codes up" }, PUT: "phone", DELETE: "phone" },
  "api/post/photo": { POST: "phone" },
  "ig-photo/[file]": { GET: { open: "photos already published, for Instagram to fetch" } },
  "llms.txt": { GET: { open: "public text" } },
  "photo/[file]": { GET: { open: "a JPEG copy of a published photo; an unpublished one needs a signature only the server can make" } },
  "post/app.webmanifest": { GET: { open: "name and icon of the posting page" } },
};

const app = join(process.cwd(), "src/app");
const files = readdirSync(app, { recursive: true, encoding: "utf8" });
const routes = files.filter((f) => /(^|\/)route\.[cm]?[jt]sx?$/.test(f)).map((f) => f.replace(/\/route\.\w+$/, "")).sort();
const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];

const ORIGIN = "https://shop.test";
const reads: string[] = [];
beforeEach(() => {
  resetMemoryTables();
  reads.length = 0;
  // Everything is switched on, so a route that answers 401 does so because of its guard.
  const secret = () => randomBytes(24).toString("hex");
  const env = {
    NODE_ENV: "production", ADMIN_RP_ID: "shop.test", ADMIN_ORIGIN: ORIGIN, SUPABASE_URL: "http://database.test", SUPABASE_SERVICE_ROLE_KEY: secret(), CRON_SECRET: secret(),
    JOURNAL_SHORTCUT_TOKEN: secret(), LINE_CHANNEL_SECRET: secret(), LINE_CHANNEL_ACCESS_TOKEN: "", DEMO_PAGES_ENABLED: "true", HFD_STOCK_DB: "",
  };
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    reads.push(`${init?.method ?? "GET"} ${new URL(String(url)).pathname}`);
    return Response.json([]);
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Response | Promise<Response>;
const load = async (route: string) => (await import(join(app, route, "route.ts"))) as Record<string, Handler>;
const knock = async (route: string, method: string, headers: Record<string, string> = {}) =>
  (await load(route))[method](
    new Request(`${ORIGIN}/${route}`, { method, headers: { host: "shop.test", ...(method === "GET" ? {} : { origin: ORIGIN, "content-type": "application/json" }), ...headers }, body: method === "GET" ? undefined : "{}" }),
    { params: Promise.resolve({ id: "x", file: "x" }) },
  );

describe("every route has a guard", () => {
  it("and every route file and method is on the list", async () => {
    expect(routes).toEqual(Object.keys(GUARDS).sort());
    for (const route of routes) expect(Object.keys(await load(route)).filter((k) => METHODS.includes(k)).sort(), route).toEqual(Object.keys(GUARDS[route]).sort());
  }, 30_000);

  it("and no server action is a door of its own", () => {
    for (const file of files.filter((f) => /\.tsx?$/.test(f))) expect(readFileSync(join(app, file), "utf8"), file).not.toMatch(/^\s*["']use server["']/m);
  });

  for (const [route, methods] of Object.entries(GUARDS))
    for (const [method, guard] of Object.entries(methods)) {
      if (typeof guard === "object") continue;
      it(`${method} /${route}: ${guard}`, async () => {
        const refusal = { admin: 401, phone: 401, cron: 401, shortcut: 401, line: 401, development: 404, "shop computer": 403, "nothing here": 403 }[guard];
        const wrong = { authorization: `Bearer ${"a".repeat(48)}`, "x-line-signature": "AAAA", cookie: `__Host-hfd-admin=${"a".repeat(43)}; hfd-admin-demo=${"a".repeat(43)}; hfd-post=${"a".repeat(43)}` };
        for (const headers of [{}, wrong] as Record<string, string>[]) {
          const res = await knock(route, method, headers);
          expect(res.status).toBe(refusal);
          expect(res.headers.get("set-cookie") ?? "").not.toMatch(/=[A-Za-z0-9_-]{20}/);
        }
        // Looking up a session is all that happened.
        expect(reads.filter((r) => !/^GET \/rest\/v1\/(admin_sessions|admin_passkeys|admin_people|post_devices)$/.test(r))).toEqual([]);
        if (guard === "admin") expect((await knock(route, method, { ...wrong, host: "branch.vercel.app" })).status).toBe(503);
      });
    }
});
