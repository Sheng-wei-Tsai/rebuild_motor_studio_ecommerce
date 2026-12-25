// The desk on a host of its own, against the production build: who answers where, and
// what a script on a public page can still do (review of 25 December, M2).
import { expect, test } from "@playwright/test";
import { ask, DESK, member, SITE, sql } from "./desk";

test("each host answers for itself and sends the rest to the other", async ({ request }) => {
  const visit = async (url: string, headers = {}) => {
    const res = await request.get(url, { maxRedirects: 0, headers });
    return [res.status(), res.headers().location];
  };
  for (const path of ["/", "/about", "/booking?service=maintenance", "/used-bikes/u-0123456789", "/journal", "/cases", "/sitemap.xml", "/robots.txt", "/no-such-page"]) {
    expect(await visit(DESK + path), path).toEqual([307, SITE + path]);
    expect((await visit(SITE + path))[0], path).not.toBe(307);
  }
  expect(await visit(`${DESK}/about`, { rsc: "1" })).toEqual([307, expect.stringContaining(`${SITE}/about`)]);
  for (const path of ["/admin", "/admin/bookings?id=1", "/admin/launch", "/admin/join", "/post"]) {
    expect(await visit(SITE + path), path).toEqual([307, DESK + path]);
    expect((await visit(DESK + path))[0], path).not.toBe(307);
  }
  // Another name for the same server is not the desk either.
  expect(await visit(`${SITE.replace("localhost", "127.0.0.1")}/admin`)).toEqual([307, `${DESK}/admin`]);
  for (const path of ["/api/admin/access", "/api/admin/bookings", "/api/post"]) {
    const res = await request.get(SITE + path);
    expect([res.status(), (await res.json()).error], path).toEqual([503, "wrong_address"]);
    expect((await request.get(DESK + path)).status(), path).toBe(401);
  }
  // Vercel's schedule may call either host, and does not follow a redirect.
  for (const site of [DESK, SITE]) expect((await visit(`${site}/api/cron/sync`))[0]).toBeGreaterThanOrEqual(401);
  // Files stay where they are: the desk's pages use them.
  for (const path of ["/cases/valve-replacement/02.jpg", "/brand/snap-on.svg", "/post/apple-touch-icon.png", "/post/app.webmanifest"]) expect((await visit(DESK + path))[0], path).toBe(200);
});

test("a script on a public page cannot read the desk, open it, change it or publish", async ({ browser, viewport }) => {
  // Signed in seconds ago, on the desk and on the posting page: the best moment for a thief.
  const { page, name } = await member(browser, { viewport });
  const { data } = await ask(page, "/api/admin/devices", { action: "link" });
  expect(data.link).toMatch(new RegExp(`^${DESK}/post#login=`));
  await page.goto(data.link);
  await expect.poll(async () => (await ask(page, "/api/post")).status).toBe(200);
  const context = page.context();
  expect((await context.cookies(DESK)).map((c) => c.name).sort()).toEqual(["__Host-hfd-admin", "__Host-hfd-known", "__Host-hfd-post"]);
  expect(await context.cookies(SITE)).toEqual([]);
  const state = () => sql(`select (select count(*) from public.admin_codes c join public.admin_people p on p.id = c.person_id where p.name = '${name}'),
    (select count(*) from public.admin_audit a join public.admin_people p on p.id = a.person_id where p.name = '${name}'), (select count(*) from public.vehicles where name = 'MADE-UP')`);
  const before = await state();

  // Written into the page on its way out, as a hole in the site would do it. Public pages run inline scripts.
  await page.route(`${SITE}/about`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace("</body>", "<script>window.ran = true</script></body>") });
  });
  await page.goto(`${SITE}/about`);
  expect(await page.evaluate(() => window.ran)).toBe(true);
  const got = await page.evaluate(async (desk) => {
    const read = (url: string, init: RequestInit = {}) => fetch(url, { credentials: "include", ...init }).then(async (r) => (r.ok ? await r.text() : r.status), () => "blocked");
    const json = (method: string, body: object) => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const plain = (body: object) => ({ method: "POST", mode: "no-cors" as const, body: JSON.stringify(body) });
    const out: Record<string, unknown> = {};
    for (const path of ["/api/admin/access", "/api/admin/bookings", "/api/post"]) {
      out[`here ${path}`] = await read(path);
      out[`there ${path}`] = await read(desk + path);
    }
    out["invite here"] = await read("/api/admin/access", json("POST", { action: "invite", name: "MADE-UP" }));
    out["invite there"] = await read(`${desk}/api/admin/access`, json("POST", { action: "invite", name: "MADE-UP" }));
    out["publish here"] = await read("/api/post", json("POST", { action: "write", type: "used", batch: "made-up", form: { name: "MADE-UP" } }));
    out["publish there"] = await read(`${desk}/api/post`, plain({ action: "write", type: "used", batch: "made-up", form: { name: "MADE-UP" } }));
    out["posting code there"] = await read(`${desk}/api/post/login`, json("PUT", {}));
    out["beacon"] = navigator.sendBeacon(`${desk}/api/admin/access`, JSON.stringify({ action: "invite", name: "MADE-UP" })) && "sent, unread";
    const form = Object.assign(document.createElement("form"), { method: "post", action: `${desk}/api/admin/access`, target: "_blank" });
    document.body.append(form);
    form.submit();
    const frame = Object.assign(document.createElement("iframe"), { src: `${desk}/admin/access` });
    document.body.append(frame);
    const other = window.open(`${desk}/admin/access`);
    await new Promise((r) => setTimeout(r, 2500));
    const peek = (w: Window | null | undefined) => { try { return w?.document.body.innerText ?? "nothing"; } catch (error) { return (error as Error).name; } };
    out["window"] = peek(other);
    out["frame"] = peek(frame.contentWindow);
    return out;
  }, DESK);
  for (const [what, answer] of Object.entries(got)) {
    if (/\bhere\b/.test(what)) expect(answer, what).toBe(503);
    if (/\bthere\b/.test(what)) expect(answer, what).toBe("blocked");
  }
  expect(got.window).toBe("SecurityError");
  expect(got.frame).toBe("SecurityError");
  expect(JSON.stringify(got)).not.toContain(name);

  // The same without a browser's help: the server refuses what a page of another origin sends.
  for (const [path, method, body] of [["/api/admin/access", "POST", { action: "invite", name: "MADE-UP" }], ["/api/post", "POST", { action: "write", type: "used", batch: "made-up", form: { name: "MADE-UP" } }], ["/api/post/login", "PUT", {}]] as const)
    for (const headers of [{ origin: SITE, "sec-fetch-site": "same-site" }, { origin: SITE }] as Record<string, string>[])
      expect((await context.request.fetch(DESK + path, { method, headers, data: body })).status(), path).toBe(403);
  // Reading is refused by the browser, because no answer names another origin.
  for (const path of ["/api/admin/access", "/api/post"]) {
    const answer = await context.request.get(DESK + path, { headers: { origin: SITE } });
    expect(answer.status()).toBe(200);
    expect(answer.headers()["access-control-allow-origin"]).toBeUndefined();
  }
  expect(await state()).toBe(before);
});
