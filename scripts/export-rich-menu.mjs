// Render the same six links used by the simulator. Only use a local preview.
import { chromium } from "playwright";
import { writeFile, stat } from "node:fs/promises";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
    deviceScaleFactor: 3,
  });
  await page.goto("http://127.0.0.1:3134/line", { waitUntil: "networkidle" });
  await page.addStyleTag({
    content:
      ".phone {width:600px!important;border:none!important;} .richgrid {position:fixed!important;top:0;left:0;z-index:9999;width:600px!important;height:400px!important}",
  });
  const grid = page.locator(".richgrid");
  const links = await grid
    .locator("a")
    .evaluateAll((nodes) =>
      nodes.map((a) => ({
        label: a.getAttribute("aria-label"),
        path: a.getAttribute("href"),
      })),
    );
  if (links.length !== 6) throw Error("Expected six actions");
  const file = "public/line/rich-menu.png";
  await grid.screenshot({ path: file });
  if ((await stat(file)).size > 1000000) throw Error("Rich menu PNG too large");
  const areas = links.map(({ label, path }, i) => ({
    bounds: {
      x: (i % 3) * 600,
      y: Math.floor(i / 3) * 600,
      width: 600,
      height: 600,
    },
    action: { type: "uri", label, uri: "https://example.invalid" + path },
  }));
  await writeFile(
    "public/line/rich-menu.demo.json",
    JSON.stringify(
      {
        size: { width: 1800, height: 1200 },
        selected: true,
        name: "好發達車業 模擬版",
        chatBarText: "車主服務",
        areas,
      },
      null,
      2,
    ) + "\n",
  );
} finally {
  await browser.close();
}
