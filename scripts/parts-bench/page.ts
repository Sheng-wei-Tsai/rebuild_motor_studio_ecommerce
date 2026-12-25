// Measures the parts pages in Chromium at 390 px with a CPU 4 times slower, against a running
// production server. After `npm run build`, start the desk of the production tests and measure it:
//   export PW_PROD_PORT=3243 PW_DESK_KEY=$(openssl rand -hex 32)
//   npx tsx scripts/parts-bench/serve.ts &
//   npm run bench:parts:page -- quote,bike,stock,cold,big
// A version from before the passkeys, for comparison: OLD_SITE=http://127.0.0.1:3245 JOURNAL_ADMIN_TOKEN=...
//
// "Ready" is from the browser's input event until the new results are in the page and laid out.
// "Painted" also waits for the screen's next frame, so it can never be much under 16 ms.

import { loadavg } from "node:os";
import { chromium, type CDPSession, type Page } from "@playwright/test";
import { readCatalog } from "../../src/lib/guides";
import { packRows } from "../../src/lib/parts-search/pack";
import { DESK, member } from "../../tests/prod/desk";
import { madeUpRows, quantile } from "./made-up";

const [which = "quote,bike,stock,cold,big"] = process.argv.slice(2);
const old = process.env.OLD_SITE, token = process.env.JOURNAL_ADMIN_TOKEN ?? "";
const base = old ?? DESK;
const SLOWER = 4, GAP_MS = 90, ROUNDS = 3;
const QUERIES = ["皮帶", "離合器牽轉具", "來令片", "4C6-E76", "7641", "勁戰 火星塞", "活力火星塞", "ZZ99排氣"];

declare global {
  interface Window { keyTimes: { ready: number; painted: number }[] }
}

const watch = () => {
  window.keyTimes = [];
  const later = (work: () => void) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = work;
    port2.postMessage(0);
  };
  window.addEventListener("input", (e) => later(() => {
    void document.body.offsetHeight; // lays the page out now
    const ready = performance.now() - e.timeStamp;
    requestAnimationFrame(() => later(() => window.keyTimes.push({ ready, painted: performance.now() - e.timeStamp })));
  }), true);
};

async function open(network = false): Promise<{ page: Page; cdp: CDPSession; close: () => Promise<void> }> {
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
  const context = old ? await browser.newContext(phone) : (await member(browser, phone)).page.context();
  await context.addInitScript("globalThis.__name = (f) => f"); // a helper tsx adds to functions
  await context.addInitScript(watch);
  if (old) {
    const signedIn = await context.request.post(`${base}/api/admin/journal`, { headers: { origin: base, "content-type": "application/json" }, data: { action: "login", token } });
    if (!signedIn.ok()) throw new Error(`sign-in: ${signedIn.status()}`);
  }
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOWER });
  if (network) {
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 });
  }
  return { page, cdp, close: () => context.close() };
}

const ms = (n: number) => `${n.toFixed(1)} ms`;
async function type(name: string, page: Page, field: string, queries = QUERIES) {
  await page.locator(field).focus();
  const rows: string[] = [];
  const all: { ready: number; painted: number }[] = [];
  for (const q of queries) {
    const own: typeof all = [];
    for (let i = 0; i < ROUNDS; i++) {
      await page.locator(field).fill("");
      await page.waitForTimeout(GAP_MS);
      await page.evaluate(() => { window.keyTimes = []; });
      for (const char of q) {
        await page.keyboard.insertText(char);
        await page.waitForTimeout(GAP_MS);
      }
      own.push(...await page.evaluate(() => window.keyTimes));
    }
    all.push(...own);
    rows.push(line(q, own));
  }
  console.log(`\n## ${name}\n\n| Query | Keys | Ready p50 | Ready p95 | Painted p95 |\n| --- | --: | --: | --: | --: |`);
  console.log([...rows, line("All", all)].join("\n"));
  console.log(`\nThe first key after opening the page: ready ${ms(all[0].ready)}. Keys over 16 ms: ${all.filter((x) => x.ready > 16).length} of ${all.length}`);
}
const line = (q: string, t: { ready: number; painted: number }[]) =>
  `| ${q} | ${t.length} | ${ms(quantile(t.map((x) => x.ready), 0.5))} | ${ms(quantile(t.map((x) => x.ready), 0.95))} | ${ms(quantile(t.map((x) => x.painted), 0.95))} |`;

async function memory(cdp: CDPSession) {
  await cdp.send("HeapProfiler.collectGarbage");
  const { usedSize } = await cdp.send("Runtime.getHeapUsage");
  return `${(usedSize / 1048576).toFixed(1)} MB`;
}

const FIELD = "#qx-q", IN_BIKE = "#qx-p", STOCK = 'input[aria-label="搜尋材料"], #desk-search';

async function run(kind: string) {
  const { page, cdp, close } = await open(kind === "cold");
  if (kind === "quote" || kind === "bike") {
    await page.goto(`${base}/admin/quote`);
    await page.locator(FIELD).waitFor();
    if (kind === "quote") await type("/admin/quote, first field", page, FIELD);
    else {
      await page.locator(FIELD).fill("1MS3");
      await page.locator(".qx-bike .qx-list button").first().click();
      await page.locator(IN_BIKE).waitFor();
      await type("/admin/quote, 700 parts of one bike", page, IN_BIKE);
    }
    console.log(`\nHeap ${await memory(cdp)}`);
  }
  if (kind === "stock") {
    await page.goto(`${base}/admin/stock`, { waitUntil: "networkidle" });
    await type("/admin/stock", page, STOCK);
    console.log(`\nHeap ${await memory(cdp)}`);
  }
  if (kind === "big") {
    const { parts } = await readCatalog();
    const rows = madeUpRows(parts, 50_000);
    const body = JSON.stringify({ ok: true, mode: "token", catalog: packRows(rows) });
    await page.route("**/api/admin/quote", (route) => route.fulfill({ body, contentType: "application/json", headers: { etag: '"made-up"' } }));
    const from = Date.now();
    await page.goto(`${base}/admin/quote`);
    await page.locator(FIELD).waitFor();
    console.log(`\n50,000 rows: field ready after ${Date.now() - from} ms`);
    await type("/admin/quote with 50,000 made-up rows", page, FIELD, ["皮帶", "離合器牽轉具", "來令片", rows[25_000].partNo.slice(0, 7), rows[9_000].partNo.slice(4, 8), "測試車 火星塞", "ZZ99排氣"]);
    console.log(`\nHeap ${await memory(cdp)}`);
  }
  if (kind === "cold") {
    console.log("\n## Cold start, 1.6 Mbit/s with 150 ms delay\n\n| Page | Visit | Field ready | First result after a key | Loaded |\n| --- | --- | --: | --: | --: |");
    for (const [path, field, result] of [["/admin/quote", FIELD, ".qx-bike .qx-list button"], ["/admin/stock", STOCK, "button.partLine"]]) for (const visit of ["first", "second"]) {
      if (visit === "first") await cdp.send("Network.clearBrowserCache"); // signing in has loaded shared files
      let bytes = 0;
      const count = (e: { encodedDataLength: number }) => { bytes += e.encodedDataLength; };
      cdp.on("Network.loadingFinished", count);
      await page.goto(`${base}${path}`, { waitUntil: "commit" });
      await page.locator(field).first().waitFor();
      const ready = await page.evaluate(() => performance.now());
      // Typed as soon as it is there: a field that is not listening yet loses the key, so it is typed again.
      let found = false;
      for (let i = 0; i < 200 && !found; i++) {
        await page.locator(field).first().fill("");
        await page.locator(field).first().fill("皮帶");
        found = await page.locator(result).first().filter({ hasText: "皮帶" }).isVisible();
        if (!found) await page.waitForTimeout(20);
      }
      const shown = await page.evaluate(() => performance.now());
      await page.waitForLoadState("networkidle");
      console.log(`| ${path} | ${visit} | ${ms(ready)} | ${found ? ms(shown) : "none"} | ${(bytes / 1024).toFixed(0)} KB |`);
      cdp.off("Network.loadingFinished", count);
    }
  }
  await close();
}

let browser: Awaited<ReturnType<typeof chromium.launch>>;
async function main() {
  browser = await chromium.launch();
  console.log(`${base}, CPU ${SLOWER} times slower, load average ${loadavg().map((n) => n.toFixed(0)).join(" ")}`);
  // One after another: two pages at once would slow each other down.
  for (const kind of which.split(",")) await run(kind);
  await browser.close();
}
void main();
