import { chromium } from "playwright";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const PAGES = [
  { id: "kymco-ak550-2024", url: "https://www.kymco.com.tw/motor/ak-premium" },
  { id: "kymco-dtx360", url: "https://www.kymco.com.tw/motor/dtx360" },
  { id: "kymco-like-125", url: "https://www.kymco.com.tw/motor/like-125" },
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 },
    extraHTTPHeaders: { "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8" } });

  for (const { id, url } of PAGES) {
    console.log(`\n[${id}] ${url}`);
    const capturedUrls: string[] = [];
    const page = await ctx.newPage();
    page.on("response", async (res) => {
      const resUrl = res.url();
      if (res.request().resourceType() === "image") {
        const cl = parseInt(res.headers()["content-length"] ?? "0", 10);
        if (cl > 5000) capturedUrls.push(resUrl);
      }
    });
    page.on("request", (req) => {
      const reqUrl = req.url();
      if (reqUrl.includes("360") || reqUrl.includes("viewer")) {
        console.log(`  360-req: ${reqUrl.slice(0, 120)}`);
      }
    });
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 40000 });
      await sleep(3000);
      for (let y = 0; y <= 8000; y += 800) {
        await page.evaluate((sy: number) => window.scrollTo(0, sy), y);
        await sleep(400);
      }
      await sleep(1000);
    } catch (e) {
      console.log(`  err: ${e}`);
    }

    console.log(`  all images (${capturedUrls.length}):`);
    for (const u of capturedUrls) {
      console.log(`    ${u.slice(0, 120)}`);
    }
    await page.close();
  }

  await browser.close();
})();
