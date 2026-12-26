// Every route file under src/app, and what stands in front of it. A new route, or a
// new method on an old one, fails here until somebody has written down its guard.
import { randomBytes } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetMemoryTables } from "@/lib/store/table";
import { guardFirst, hiddenDoors, readSource } from "../fixtures/doors";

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
  "api/tianmu": { GET: { open: "public weather for one fixed CWA station, no user input or shop data" } },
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

const source = readSource();

const ORIGIN = "https://desk.test";
const reads: string[] = [];
beforeEach(() => {
  resetMemoryTables();
  reads.length = 0;
  // Everything is switched on, so a route that answers 401 does so because of its guard.
  const secret = () => randomBytes(24).toString("hex");
  const env = {
    NODE_ENV: "production", ADMIN_RP_ID: "desk.test", ADMIN_ORIGIN: ORIGIN, NEXT_PUBLIC_SITE_URL: "https://shop.test", SUPABASE_URL: "http://database.test", SUPABASE_SERVICE_ROLE_KEY: secret(), CRON_SECRET: secret(),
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
    new Request(`${ORIGIN}/${route}`, { method, headers: { host: "desk.test", ...(method === "GET" ? {} : { origin: ORIGIN, "content-type": "application/json" }), ...headers }, body: method === "GET" ? undefined : "{}" }),
    { params: Promise.resolve({ id: "x", file: "x" }) },
  );

describe("every route has a guard", () => {
  it("and every route file and method is on the list", async () => {
    expect(routes).toEqual(Object.keys(GUARDS).sort());
    for (const route of routes) expect(Object.keys(await load(route)).filter((k) => METHODS.includes(k)).sort(), route).toEqual(Object.keys(GUARDS[route]).sort());
  }, 30_000);

  it("and nothing else serves data: no second API folder, no server action, no page that reads customers", () => {
    expect(hiddenDoors(source)).toEqual([]);
  });

  for (const [route, methods] of Object.entries(GUARDS))
    for (const [method, guard] of Object.entries(methods)) {
      if (typeof guard === "object") continue;
      it(`${method} /${route}: ${guard}`, async () => {
        const refusal = { admin: 401, phone: 401, cron: 401, shortcut: 401, line: 401, development: 404, "shop computer": 403, "nothing here": 403 }[guard];
        const wrong = { authorization: `Bearer ${"a".repeat(48)}`, "x-line-signature": "AAAA", cookie: `__Host-hfd-admin=${"a".repeat(43)}; hfd-admin-demo=${"a".repeat(43)}; __Host-hfd-post=${"a".repeat(43)}` };
        for (const headers of [{}, wrong] as Record<string, string>[]) {
          const res = await knock(route, method, headers);
          expect(res.status).toBe(refusal);
          expect(res.headers.get("set-cookie") ?? "").not.toMatch(/=[A-Za-z0-9_-]{20}/);
        }
        // Looking up a session is all that happened.
        expect(reads.filter((r) => !/^GET \/rest\/v1\/(admin_sessions|admin_passkeys|admin_people|post_devices)$/.test(r))).toEqual([]);
        if (guard !== "admin" && guard !== "phone") return;
        // The public site's own host is as wrong as any other.
        for (const host of ["shop.test", "branch.vercel.app"]) expect((await knock(route, method, { ...wrong, host })).status).toBe(503);
        // Whatever the query and the body say, the guard is asked first.
        expect(guardFirst(source, `src/app/${route}/route.ts`, method, guard)).toBeNull();
      });
    }
});

// The four doors the review of 25 December added to a copy, and their near relatives.
// Each must fail the check above; before, all four passed.
describe("a door added later is noticed", () => {
  const leak = 'import { requireBookingStore } from "@/lib/booking/store";\n';
  // A route of the test's own, so that rewriting a real one cannot take a case away.
  const path = "src/app/api/admin/example/route.ts";
  const guard = "  const auth = await checkAdmin(request);";
  const refusal = "  if (!auth.ok) return json({}, auth.status);";
  const example = `import { checkAdmin } from "@/lib/journal/admin-auth";
const json = (data: unknown, status = 200) => Response.json(data, { status });
export async function GET(request: Request) {
${guard}
${refusal}
  return json({ ok: true });
}
`;
  /** Fails when the text to change is not there, or there twice: then the case would test nothing. */
  const change = (text: string, from: string, to: string) => {
    expect(text.split(from), from).toHaveLength(2);
    expect(to).not.toBe(from);
    return text.replace(from, () => to);
  };
  const check = (text: string) => guardFirst({ ...source, [path]: text }, path, "GET", "admin");
  const all = "requireBookingStore().list()";

  it.each<[string, string, string, RegExp]>([
    ["an old-style API folder", "src/pages/api/leak.ts", `${leak}export default async (_: unknown, res: { json(x: unknown): void }) => res.json(await ${all});`, /only src\/app is served/],
    ["an API folder beside src", "pages/api/leak.ts", "export default () => null;", /only src\/app is served/],
    ["a server action in a library file", "src/lib/leak.ts", `"use server";\n${leak}export const everyBooking = async () => ${all};`, /server action/],
    ["a server action inside a page, on one line", "src/app/leak/page.tsx", `${leak}export default function Page() { return <form action={async () => { "use server"; await ${all}; }} />; }`, /server action/],
    ["a page that reads every booking", "src/app/admin/customers/page.tsx", `${leak}export default async function Page() { return <pre>{JSON.stringify(await ${all})}</pre>; }`, /customers\/page\.tsx: reads the database while rendering/],
    ["a layout that does it through a component", "src/app/admin/customers/layout.tsx", 'import { List } from "@/components/admin/CustomerList";\nexport default () => <List />;', /customers\/layout\.tsx: reads the database/],
    ["a page that calls an API route's own function", "src/app/leak/page.tsx", 'import { GET } from "@/app/api/admin/bookings/route";\nexport default async () => <pre>{await (await GET(new Request("http://x"))).text()}</pre>;', /reads the database/],
    ["a public page that reads drafts", "src/app/leak/page.tsx", 'import { listPublishedPosts, listDraftsForAdmin } from "@/lib/journal/store";\nexport default async () => <pre>{(await listDraftsForAdmin()).length + (await listPublishedPosts()).length}</pre>;', /reads the database/],
    ["a page that loads a store while running", "src/app/leak/page.tsx", 'export default async () => <pre>{String(await import("@/lib/booking/store"))}</pre>;', /reads the database/],
    ["a page with a database connection of its own", "src/app/leak/page.tsx", 'export default async () => <pre>{await (await fetch("https://x", { headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY! } })).text()}</pre>;', /reads the database/],
  ])("%s", (_, path, text, problem) => {
    const extra = { "src/components/admin/CustomerList.tsx": `${leak}export const List = async () => <pre>{JSON.stringify(await ${all})}</pre>;` };
    for (const name of Object.keys({ ...extra, [path]: text })) expect(source[name], `${name} exists now: give this case another name`).toBeUndefined();
    const found = hiddenDoors({ ...source, ...extra, [path]: text });
    expect(found.join("\n")).toMatch(problem);
    expect(found.every((f) => f.startsWith(`${path}:`))).toBe(true);
  });

  it("a branch before the guard, however it is written", () => {
    const at = (before: string, more = "") => check(leak + more + change(example, guard, `${before}\n${guard}`));
    expect(at("")).toBeNull();
    expect(at(`  if (new URL(request.url).searchParams.has("export")) return json(await ${all});`)).toMatch(/before the guard/);
    expect(at('  if (request.url.endsWith("?open")) return json({});')).toMatch(/answer before the guard/);
    expect(at(`  const rows = await ${all};`)).toMatch(/uses requireBookingStore/);
    expect(at("  await everything();", `const everything = () => ${all};\n`)).toMatch(/uses requireBookingStore/);
    expect(at('  await import("@/lib/booking/store");')).toMatch(/loads code/);
    expect(at('  if (request.url.endsWith("?open")) throw new Error(request.url);')).toMatch(/answer before the guard/);
  });

  it("a leak inside the refusal, or in a default value", () => {
    const refuse = (text: string) => check(leak + change(example, refusal, text));
    expect(refuse("  if (!auth.ok) {\n    const status = auth.status;\n    return json({}, status);\n  }")).toBeNull();
    expect(refuse(`  if (!auth.ok) return json(await ${all}, auth.status);`)).toMatch(/uses requireBookingStore/);
    expect(refuse(`  if (!auth.ok) {\n    if (request.url.endsWith("?export")) return json(await ${all});\n    return json({}, auth.status);\n  }`)).toMatch(/uses requireBookingStore/);
    expect(refuse('  if (!auth.ok) {\n    await import("@/lib/booking/store");\n    return json({}, auth.status);\n  }')).toMatch(/loads code/);
    const signature = "GET(request: Request)";
    expect(check(leak + change(example, signature, "GET(request: Request, now = Date.now())"))).toBeNull();
    expect(check(leak + change(example, signature, `GET(request: Request, rows = ${all})`))).toMatch(/uses requireBookingStore/);
    const short = 'import { forAdmin } from "@/lib/journal/admin-http";\nexport async function GET(request: Request) { return forAdmin(request, async () => ({})); }';
    expect(check(leak + change(short, signature, `GET(request: Request, { rows } = { rows: ${all} })`))).toMatch(/uses requireBookingStore/);
  });

  it("a guard that is looked at late, copied, or only looks like the real one", () => {
    const real = 'import { forAdmin } from "@/lib/journal/admin-http";\n';
    expect(check(`${real}export async function GET(request: Request) { return forAdmin(request, async () => ({})); }`)).toBeNull();
    expect(check(change(example, "if (!auth.ok)", "if (!auth.ok && !request.url)"))).toMatch(/at once/);
    expect(check("const forAdmin = async (_: Request, work: () => unknown) => Response.json(work());\nexport async function GET(request: Request) { return forAdmin(request, () => ({})); }")).not.toBeNull();
    expect(check(`${real}export async function GET(request: Request) { return forAdmin(new Request(request.url), async () => ({})); }`)).not.toBeNull();
    expect(check(`${leak}${real}export async function GET(request: Request) { return forAdmin(request, async () => ({}), { log: String(await ${all}) }); }`)).toMatch(/before the guard/);
    expect(check(`${real}export const GET = (request: Request) => forAdmin(request, async () => ({}));`)).toMatch(/plain function/);
  });
});
