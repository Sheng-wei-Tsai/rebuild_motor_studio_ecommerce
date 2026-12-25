// The desk on a host of its own: which address answers what, and where links point.
import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextConfig } from "next";
// @ts-expect-error Next reads this file as plain JavaScript.
import config from "../../next.config.mjs";
import { POST as login } from "@/app/api/post/login/route";
import { GET as myPosts } from "@/app/api/post/route";
import { requestInstagram, runInstagram } from "@/lib/instagram/queue";
import { handleShortcutUpload } from "@/lib/journal/shortcut";
import { listDraftsForAdmin, resetMemoryJournalStore } from "@/lib/journal/store";
import { bookingActionReply, buildBookingNotice } from "@/lib/line/booking-messages";
import { handleLineWebhook } from "@/lib/line/webhook";
import { createLoginLink } from "@/lib/post/devices";
import { proxy } from "@/proxy";
import { jpegWithMetadata } from "../fixtures/images";

const nextConfig = config as NextConfig;
const SITE = "https://shop.test";
const DESK = "https://desk.test";
const OWNER = `U${"1".repeat(32)}`;
const KEY = "fixture-channel";

let said: string[] = [];
const transport = async (url: string, init?: RequestInit) => {
  if (url.endsWith("/content")) return new Response(new Uint8Array(jpegWithMetadata()), { headers: { "content-type": "image/jpeg" } });
  said.push(String(init?.body));
  return new Response("{}");
};
/** Every address on the shop's two hosts in some text. */
const addresses = (text: string) => [...text.matchAll(/https:\/\/(?:shop|desk)\.test[^\s"\\]*/g)].map((m) => new URL(m[0]));
function sorted(text: string) {
  const found = addresses(text);
  for (const { origin, pathname } of found) expect(origin, pathname).toBe(/^\/(admin|post)(\/|$)/.test(pathname) ? DESK : SITE);
  return found.map((u) => u.pathname);
}

beforeEach(() => {
  resetMemoryJournalStore();
  said = [];
  const env = {
    NEXT_PUBLIC_SITE_URL: SITE, ADMIN_ORIGIN: DESK, ADMIN_RP_ID: "desk.test", SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "", GEMINI_API_KEY: "",
    LINE_CHANNEL_SECRET: KEY, LINE_CHANNEL_ACCESS_TOKEN: "fixture", LINE_OWNER_USER_IDS: OWNER, JOURNAL_SHORTCUT_TOKEN: "fixture-shortcut",
  };
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the desk's pages on another host", () => {
  const visit = (host: string, path: string) => proxy(new NextRequest(`https://${host}${path}`, { headers: { host } }));

  it("move to the desk, and nowhere else, whatever the address says", () => {
    for (const host of ["shop.test", "branch.vercel.app"])
      for (const path of ["/admin", "/admin/bookings?id=1", "/post", "/admin//evil.test/x", "/admin/launch"]) {
        const res = visit(host, path);
        const to = new URL(res.headers.get("location")!);
        expect([res.status, to.origin, to.pathname + to.search], path).toEqual([307, DESK, path]);
      }
    expect(visit("desk.test", "/admin").headers.get("location")).toBeNull();
    for (const path of ["/admin", "/Admin/access", "/POST"]) expect(visit("desk.test", path).headers.get("content-security-policy"), path).toContain("'nonce-");
    expect(visit("desk.test", "/admin/launch").headers.get("content-security-policy")).toBeNull();
  });
});

describe("the headers of the desk's host", () => {
  const rules = async () => (await nextConfig.headers!()).filter((r) => r.has);
  it("allow no inline script beside the desk's pages, and leave those pages to src/proxy.ts", async () => {
    const [files, all, ...more] = await rules();
    expect(more).toEqual([]);
    for (const rule of [files, all]) expect(rule.has).toEqual([{ type: "host", value: "desk\\.test" }]);
    expect(files.headers).toEqual([{ key: "Content-Security-Policy", value: expect.stringContaining("script-src 'self' 'wasm-unsafe-eval'") }]);
    // Next lets a header from here win over the one a route sends, so these must not match.
    const fits = (path: string) => new RegExp(`^${files.source}$`, "i").test(path);
    expect(["/admin", "/admin/launch", "/post", "/Admin/access"].filter(fits)).toEqual([]);
    expect(["/", "/api/none", "/_next/none", "/cases/none", "/administrator"].filter((p) => !fits(p))).toEqual([]);
    expect([all.source, all.headers]).toEqual(["/:path*", [{ key: "Cross-Origin-Opener-Policy", value: "same-origin" }]]);
  });
  it("are not given to a site without a desk of its own", async () => {
    vi.stubEnv("ADMIN_ORIGIN", "");
    expect(await rules()).toEqual([]);
  });
});

describe("the public pages on the desk's host", () => {
  const redirects = () => nextConfig.redirects!();
  it("move to the public site, by a rule that is there only when the two hosts differ", async () => {
    for (const rule of await redirects()) expect(rule).toMatchObject({ has: [{ type: "host", value: "desk\\.test" }], destination: expect.stringMatching(/^https:\/\/shop\.test\//), permanent: false });
    expect(await redirects()).toHaveLength(2);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", DESK);
    expect(await redirects()).toEqual([]);
    vi.stubEnv("ADMIN_ORIGIN", "");
    expect(await redirects()).toEqual([]);
  });
});

describe("the posting page's API", () => {
  const send = (host: string, secret: string) =>
    login(new Request(`https://${host}/api/post/login`, { method: "POST", headers: { host, origin: `https://${host}`, "sec-fetch-site": "same-origin", "content-type": "application/json", "x-forwarded-for": "203.0.113.9" }, body: JSON.stringify({ secret }) }));

  it("signs a phone in on the desk's host only, with a cookie no other host gets", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SUPABASE_URL", "http://pg.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "local");
    vi.stubGlobal("fetch", vi.fn(async (url: unknown) => (String(url).includes("/rpc/") ? Response.json(true) : new Response("[]", { status: 201, headers: { "content-type": "application/json" } }))));
    const secret = "a".repeat(43);
    for (const host of ["shop.test", "branch.vercel.app"]) expect((await send(host, secret)).status, host).toBe(503);
    expect((await myPosts(new Request(`${SITE}/api/post`, { headers: { host: "shop.test" } }))).status).toBe(503);
    const res = await send("desk.test", secret);
    expect([res.status, res.headers.get("set-cookie")]).toEqual([200, expect.stringMatching(/^__Host-hfd-post=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/)]);
  });

  it("stops one address from guessing codes, or from spoiling them, and never stops a link", async () => {
    const { token, code } = await createLoginLink();
    const wrong = code === "00000000" ? "00000001" : "00000000";
    const answers = [];
    for (let i = 0; i < 12; i++) answers.push((await send("desk.test", wrong)).status);
    expect(answers).toEqual([...Array(8).fill(401), ...Array(4).fill(429)]);
    expect((await send("desk.test", token)).status).toBe(200);
  });
});

describe("links in messages", () => {
  const line = (...events: object[]) => {
    const body = JSON.stringify({ events: events.map((e, i) => ({ webhookEventId: `e${said.length}-${i}`, replyToken: "r", timestamp: Date.now() + i, source: { type: "user", userId: OWNER }, ...e })) });
    return handleLineWebhook(new Request(`${SITE}/api/line/webhook`, { method: "POST", headers: { "x-line-signature": createHmac("sha256", KEY).update(body).digest("base64") }, body }), { transport, pause: async () => {} });
  };
  const words = (text: string) => ({ type: "message", message: { id: "t", type: "text", text } });

  it("from LINE open the desk for the desk and the site for the site", async () => {
    await line({ type: "message", message: { id: "1", type: "image" } });
    await line(words("迪爵 換機油"));
    await line(words("二手車 勁戰 125 2019 23000公里 45000元"));
    await line(words("發文"));
    const paths = sorted(said.join("\n"));
    expect(paths).toEqual(expect.arrayContaining(["/admin/journal", "/admin/vehicles", "/post"]));
  });

  it("from the shortcut open the desk", async () => {
    for (const note of ["GP125 煞車來令片更換", "二手車 勁戰 125 2019 23000公里 45000元"]) {
      const res = await handleShortcutUpload(new Request(`${SITE}/api/journal/shortcut-upload`, { method: "POST", headers: { authorization: "Bearer fixture-shortcut", "content-type": "application/json" }, body: JSON.stringify({ note }) }), { transport });
      expect(new URL((await res.json()).previewUrl).origin).toBe(DESK);
    }
    sorted(said.join("\n"));
  });

  it("about bookings and failed Instagram posts open the desk", async () => {
    const booking = { id: "00000000-0000-4000-8000-000000000000", rev: 1, status: "pending", serviceId: "maintenance", brandId: "sym", date: "2026-12-29", time: "10:00" } as never;
    expect(sorted(JSON.stringify(buildBookingNotice(booking)))).toEqual(["/admin/bookings"]);
    expect(sorted(bookingActionReply({ result: "ok", booking } as never, "request_reschedule"))).toEqual(["/admin/bookings"]);
    vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", "true");
    vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", "fixture");
    await handleShortcutUpload(new Request(`${SITE}/api/journal/shortcut-upload`, { method: "POST", headers: { authorization: "Bearer fixture-shortcut", "content-type": "application/json" }, body: '{"note":"迪爵 換機油"}' }), { transport });
    await requestInstagram("journal", (await listDraftsForAdmin())[0].id);
    said = [];
    for (let i = 0; i < 8 && !said.length; i++) await runInstagram({ budgetMs: 5000, pause: async () => {}, transport, tell: true, fetchImpl: async () => Response.json({ error: { message: "no", code: 190 } }, { status: 400 }) } as never);
    expect(sorted(said.join("\n"))).toEqual(["/admin/journal"]);
  });
});
