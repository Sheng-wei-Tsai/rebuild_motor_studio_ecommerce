/**
 * Scrape official Taiwan brand sites for product images.
 * Outputs data/bike-images.json: { [bikeId]: imageUrl }
 *
 * Run: npm run scrape:images
 */

import { chromium, type Page } from "playwright";
import { writeFileSync, mkdirSync } from "fs";

const OUT_FILE = "data/bike-images.json";
const results: Record<string, string> = {};

async function firstSrc(page: Page, selectors: string[]): Promise<string | null> {
  for (const sel of selectors) {
    const loc = page.locator(sel).first();
    const count = await loc.count();
    if (count === 0) continue;
    const src = await loc.getAttribute("src");
    if (src && src.length > 10 && !src.includes("logo") && !src.includes("icon")) {
      return src.startsWith("http") ? src : new URL(src, page.url()).href;
    }
    const dataSrc = await loc.getAttribute("data-src");
    if (dataSrc && dataSrc.length > 10) {
      return dataSrc.startsWith("http") ? dataSrc : new URL(dataSrc, page.url()).href;
    }
  }
  return null;
}

// ─── SYM ──────────────────────────────────────────────────────────────────────

const SYM_BIKES = [
  { id: "sym-mmbcu-125",    slug: "MMBCU" },
  { id: "sym-drgbt-158",    slug: "DRGBT" },
  { id: "sym-jet-sl-158",   slug: "JETSL" },
  { id: "sym-4mica-150",    slug: "4MICA" },
  { id: "sym-fiddle-dx",    slug: "FiddleDX" },
  { id: "sym-jet14-125",    slug: "JET14" },
  { id: "sym-maxsym-tl-508",slug: "MAXSYMTL" },
];

async function scrapeSym(page: Page) {
  for (const bike of SYM_BIKES) {
    const url = `https://tw.sym-global.com/product/${bike.slug}`;
    console.log(`SYM → ${url}`);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(1500);
    const src = await firstSrc(page, [
      ".product-hero img",
      ".swiper-slide.swiper-slide-active img",
      ".swiper-slide img",
      ".product-main-image img",
      "section.model img",
      ".model-image img",
      "img[alt*='MMBCU'], img[alt*='DRGBT'], img[alt*='JET'], img[alt*='MICA'], img[alt*='Fiddle'], img[alt*='MAXSYM']",
      ".hero img",
      "main img",
    ]);
    if (src) {
      results[bike.id] = src;
      console.log(`  ✓ ${src}`);
    } else {
      console.log(`  ✗ no image found`);
    }
  }
}

// ─── KYMCO ────────────────────────────────────────────────────────────────────

const KYMCO_BIKES = [
  { id: "kymco-ak550-2024",    slug: "ak550",      keywords: ["AK", "AK550"] },
  { id: "kymco-dtx360",        slug: "dtx360",     keywords: ["DT", "DTX", "360"] },
  { id: "kymco-racing-s-150",  slug: "racings150", keywords: ["Racing", "Racing S"] },
  { id: "kymco-many-125",      slug: "many125",    keywords: ["MANY", "Many"] },
  { id: "kymco-like-125",      slug: "like125",    keywords: ["LIKE", "Like"] },
  { id: "kymco-xciting-s400",  slug: "xcitings400",keywords: ["Xciting", "XCITING"] },
];

async function scrapeKymco(page: Page) {
  // First try known product URL pattern
  for (const bike of KYMCO_BIKES) {
    const tryUrls = [
      `https://www.kymco.com.tw/products/${bike.slug}`,
      `https://www.kymco.com.tw/scooter/${bike.slug}`,
      `https://www.kymco.com.tw/motorcycle/${bike.slug}`,
      `https://www.kymco.com.tw/catalogue/${bike.slug}`,
    ];
    let found = false;
    for (const url of tryUrls) {
      console.log(`KYMCO → ${url}`);
      try {
        const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
        if (resp && resp.status() < 400) {
          await page.waitForTimeout(1500);
          const src = await firstSrc(page, [
            ".product-hero img",
            ".swiper-slide.swiper-slide-active img",
            ".swiper-slide img",
            ".model-img img",
            ".product-image img",
            "main img",
          ]);
          if (src) {
            results[bike.id] = src;
            console.log(`  ✓ ${src}`);
            found = true;
            break;
          }
        }
      } catch {
        // continue
      }
    }
    if (!found) {
      // Try catalogue page, look for model link
      try {
        await page.goto("https://www.kymco.com.tw/catalogue", { waitUntil: "domcontentloaded", timeout: 20000 });
        await page.waitForTimeout(1500);
        for (const kw of bike.keywords) {
          const link = page.locator(`a:has-text("${kw}")`).first();
          if (await link.count() > 0) {
            const href = await link.getAttribute("href");
            if (href) {
              const fullUrl = href.startsWith("http") ? href : `https://www.kymco.com.tw${href}`;
              await page.goto(fullUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
              await page.waitForTimeout(1500);
              const src = await firstSrc(page, [".swiper-slide img", ".product-image img", "main img"]);
              if (src) {
                results[bike.id] = src;
                console.log(`  ✓ via link: ${src}`);
                break;
              }
            }
          }
        }
      } catch {
        console.log(`  ✗ KYMCO ${bike.id} failed`);
      }
    }
  }
}

// ─── YAMAHA ───────────────────────────────────────────────────────────────────

const YAMAHA_BIKES = [
  { id: "yamaha-cygnus-x-125",   slugs: ["motor_CygnusX", "CygnusX", "cygnus-x", "CYGNUSX"] },
  { id: "yamaha-cygnus-xr-155",  slugs: ["motor_CygnusXR", "CygnusXR", "CYGNUSXR"] },
  { id: "yamaha-nmax-155",        slugs: ["motor_NMAX", "NMAX", "nmax"] },
  { id: "yamaha-force-20-155",    slugs: ["motor_FORCE2", "FORCE2", "FORCE20"] },
  { id: "yamaha-tmax-560",        slugs: ["motor_TMAX560", "TMAX560", "TMAX"] },
  { id: "yamaha-mt03",            slugs: ["motor_MT03", "MT03", "MT-03"] },
];

async function scrapeYamaha(page: Page) {
  for (const bike of YAMAHA_BIKES) {
    let found = false;
    for (const slug of bike.slugs) {
      const url = `https://www.yamaha-motor.com.tw/motor/${slug}`;
      console.log(`YAMAHA → ${url}`);
      try {
        const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
        if (resp && resp.status() < 400) {
          await page.waitForTimeout(1500);
          const src = await firstSrc(page, [
            ".product-hero img",
            ".motor-image img",
            ".swiper-slide.swiper-slide-active img",
            ".swiper-slide img",
            ".main-image img",
            "#product-main-img",
            "main img",
          ]);
          if (src) {
            results[bike.id] = src;
            console.log(`  ✓ ${src}`);
            found = true;
            break;
          }
        }
      } catch {
        // continue
      }
    }
    if (!found) {
      console.log(`  ✗ YAMAHA ${bike.id} not found`);
    }
  }
}

// ─── HONDA ────────────────────────────────────────────────────────────────────

const HONDA_BIKES = [
  { id: "honda-pcx-125",   keywords: ["PCX", "PCX125"] },
  { id: "honda-adv350",    keywords: ["ADV", "ADV350"] },
  { id: "honda-forza350",  keywords: ["FORZA", "Forza", "FORZA350"] },
  { id: "honda-cb300r",    keywords: ["CB300R", "CB300"] },
  { id: "honda-click125",  keywords: ["Click", "CLICK"] },
];

async function scrapeHonda(page: Page) {
  console.log("HONDA → listing page");
  try {
    await page.goto("https://moto.honda-taiwan.com.tw/motor", { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(2000);

    for (const bike of HONDA_BIKES) {
      let found = false;
      for (const kw of bike.keywords) {
        const link = page.locator(`a:has-text("${kw}")`).first();
        if (await link.count() > 0) {
          const href = await link.getAttribute("href");
          if (href) {
            const fullUrl = href.startsWith("http") ? href : `https://moto.honda-taiwan.com.tw${href}`;
            console.log(`HONDA ${kw} → ${fullUrl}`);
            await page.goto(fullUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
            await page.waitForTimeout(1500);
            const src = await firstSrc(page, [
              ".swiper-slide.swiper-slide-active img",
              ".swiper-slide img",
              ".product-image img",
              ".motor-image img",
              "main img",
            ]);
            if (src) {
              results[bike.id] = src;
              console.log(`  ✓ ${src}`);
              found = true;
              break;
            }
          }
        }
      }
      if (!found) {
        // Try direct URL guess
        for (const kw of bike.keywords) {
          const url = `https://moto.honda-taiwan.com.tw/motor/${kw.toLowerCase()}`;
          try {
            const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
            if (resp && resp.status() < 400) {
              await page.waitForTimeout(1500);
              const src = await firstSrc(page, [".swiper-slide img", "main img"]);
              if (src) {
                results[bike.id] = src;
                console.log(`  ✓ direct: ${src}`);
                found = true;
                break;
              }
            }
          } catch { /* */ }
        }
      }
      if (!found) console.log(`  ✗ HONDA ${bike.id} not found`);
    }
  } catch (e) {
    console.log(`  ✗ HONDA listing failed: ${e}`);
  }
}

// ─── SUZUKI ───────────────────────────────────────────────────────────────────

const SUZUKI_BIKES = [
  { id: "suzuki-swish-125",          keywords: ["Swish", "SWISH"] },
  { id: "suzuki-address110",         keywords: ["Address", "ADDRESS"] },
  { id: "suzuki-gsx-s150",           keywords: ["GSX-S150", "GSXS150", "GSX-S"] },
  { id: "suzuki-gsx-r150",           keywords: ["GSX-R150", "GSXR150", "GSX-R"] },
  { id: "suzuki-burgman-street-125", keywords: ["Burgman", "BURGMAN"] },
];

async function scrapeSuzuki(page: Page) {
  for (const bike of SUZUKI_BIKES) {
    let found = false;
    // Try product page directly
    for (const kw of bike.keywords) {
      const url = `https://www.suzukimotor.com.tw/products/${kw.toLowerCase().replace(/[^a-z0-9]/g, "-")}`;
      console.log(`SUZUKI → ${url}`);
      try {
        const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
        if (resp && resp.status() < 400) {
          await page.waitForTimeout(1500);
          const src = await firstSrc(page, [
            ".product-image img",
            ".swiper-slide img",
            ".model-photo img",
            "main img",
          ]);
          if (src) {
            results[bike.id] = src;
            console.log(`  ✓ ${src}`);
            found = true;
            break;
          }
        }
      } catch { /* */ }
    }
    if (!found) {
      // Try listing page
      try {
        await page.goto("https://www.suzukimotor.com.tw/products.html", { waitUntil: "domcontentloaded", timeout: 20000 });
        await page.waitForTimeout(1500);
        for (const kw of bike.keywords) {
          const link = page.locator(`a:has-text("${kw}")`).first();
          if (await link.count() > 0) {
            const href = await link.getAttribute("href");
            if (href) {
              const fullUrl = href.startsWith("http") ? href : `https://www.suzukimotor.com.tw${href}`;
              await page.goto(fullUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
              await page.waitForTimeout(1500);
              const src = await firstSrc(page, [".product-image img", ".swiper-slide img", "main img"]);
              if (src) {
                results[bike.id] = src;
                console.log(`  ✓ via link: ${src}`);
                found = true;
                break;
              }
            }
          }
        }
      } catch { /* */ }
    }
    if (!found) console.log(`  ✗ SUZUKI ${bike.id} not found`);
  }
}

// ─── VESPA ────────────────────────────────────────────────────────────────────

const VESPA_BIKES = [
  { id: "vespa-gts300-2025",       url: "https://www.vespa.com/tw_ZH/models/gts/gts-300-hpe/" },
  { id: "vespa-sprint-150",        url: "https://www.vespa.com/tw_ZH/models/sprint/sprint-150/" },
  { id: "vespa-primavera-150",     url: "https://www.vespa.com/tw_ZH/models/primavera/primavera-150/" },
  { id: "vespa-gts-supersport-300",url: "https://www.vespa.com/tw_ZH/models/gts/gts-supersport-300-hpe/" },
];

async function scrapeVespa(page: Page) {
  for (const bike of VESPA_BIKES) {
    console.log(`VESPA → ${bike.url}`);
    try {
      await page.goto(bike.url, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForTimeout(2000);
      const src = await firstSrc(page, [
        ".product-hero__image img",
        ".vehicle-card__image img",
        ".hero-model img",
        ".model-image img",
        "picture.product img",
        "main img",
      ]);
      if (src) {
        results[bike.id] = src;
        console.log(`  ✓ ${src}`);
      } else {
        console.log(`  ✗ no image found`);
      }
    } catch (e) {
      console.log(`  ✗ VESPA ${bike.id} failed: ${e}`);
    }
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  mkdirSync("data", { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setExtraHTTPHeaders({ "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8" });

  try {
    await scrapeSym(page);
    await scrapeKymco(page);
    await scrapeYamaha(page);
    await scrapeHonda(page);
    await scrapeSuzuki(page);
    await scrapeVespa(page);
  } finally {
    await browser.close();
  }

  writeFileSync(OUT_FILE, JSON.stringify(results, null, 2));
  console.log(`\nDone. ${Object.keys(results).length} images saved to ${OUT_FILE}`);
  console.log(JSON.stringify(results, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
