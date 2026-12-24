#!/usr/bin/env node
// Deploy the 6-slot rich menu (public/line/rich-menu.png) to the real LINE OA.
//
//   node scripts/deploy-line-rich-menu.mjs --dry-run   # validate + print JSON, no API calls
//   NEXT_PUBLIC_SITE_URL=https://your.domain LINE_CHANNEL_ACCESS_TOKEN=... \
//     node scripts/deploy-line-rich-menu.mjs           # create, upload image, set default
//
// The six areas mirror the labels drawn in rich-menu.png (see
// scripts/export-rich-menu.mjs). Every link must be a live page. Simulated
// pages (/orders, /garage, /workshop...) answer 404 in production.
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dryRun = process.argv.includes("--dry-run");
const IMAGE = path.join(root, "public/line/rich-menu.png");

const SLOTS = [
  { label: "預約進廠", path: "/booking" },
  { label: "車況快篩", path: "/check" },
  { label: "維修日誌", path: "/journal" },
  { label: "保養指南", path: "/guide" },
  { label: "服務項目", path: "/services" },
  { label: "聯絡門市", path: "/contact" },
];

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

function resolveSiteUrl() {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (!raw) {
    if (dryRun) {
      console.error("ℹ NEXT_PUBLIC_SITE_URL is unset; dry-run uses https://example.com as a placeholder.");
      return "https://example.com";
    }
    fail("NEXT_PUBLIC_SITE_URL is required (e.g. https://haofada.tw).");
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail(`NEXT_PUBLIC_SITE_URL is not a valid URL: ${raw}`);
  }
  if (url.protocol !== "https:") fail("NEXT_PUBLIC_SITE_URL must use https:// for LINE rich menu links.");
  if (!dryRun && /(^|\.)example\.(com|org|net|invalid)$|localhost|127\.0\.0\.1/.test(url.hostname))
    fail(`Refusing to deploy placeholder host ${url.hostname}.`);
  return url.origin;
}

export function buildRichMenu(base) {
  return {
    size: { width: 1800, height: 1200 },
    selected: true,
    name: "好發達車業 車主服務",
    chatBarText: "車主服務",
    areas: SLOTS.map((slot, i) => ({
      bounds: { x: (i % 3) * 600, y: Math.floor(i / 3) * 600, width: 600, height: 600 },
      action: { type: "uri", label: slot.label, uri: `${base}${slot.path}` },
    })),
  };
}

async function validate(menu) {
  if (menu.areas.length !== 6) fail("Rich menu must have exactly 6 areas.");
  if (menu.chatBarText.length > 14) fail("chatBarText must be ≤ 14 characters.");
  for (const [i, area] of menu.areas.entries()) {
    const { x, y, width, height } = area.bounds;
    if (x + width > menu.size.width || y + height > menu.size.height) fail(`Area ${area.action.label} is out of bounds.`);
    if (area.action.label.length > 20) fail(`Label too long: ${area.action.label}`);
    const u = new URL(area.action.uri);
    if (u.protocol !== "https:") fail(`Area ${area.action.label} must link to https.`);
    for (const { bounds: b, action } of menu.areas.slice(i + 1))
      if (x < b.x + b.width && b.x < x + width && y < b.y + b.height && b.y < y + height)
        fail(`Areas ${area.action.label} and ${action.label} overlap.`);
    const source = await readFile(path.join(root, "src/app", u.pathname, "page.tsx"), "utf8").catch(() => null);
    if (source === null) fail(`Area ${area.action.label} links to a missing page: ${u.pathname}`);
    if (source.includes("requireDemo")) fail(`Area ${area.action.label} links to a simulated page: ${u.pathname}`);
  }
}

async function call(url, init, token) {
  const res = await fetch(url, {
    ...init,
    headers: { authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) fail(`${init.method ?? "GET"} ${url} -> ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

async function main() {
  const base = resolveSiteUrl();
  const menu = buildRichMenu(base);
  await validate(menu);
  const image = await stat(IMAGE).catch(() => null);
  if (!image) fail("public/line/rich-menu.png is missing.");
  if (image.size > 1024 * 1024) fail("rich-menu.png must be ≤ 1 MB.");

  if (dryRun) {
    console.log(JSON.stringify(menu, null, 2));
    console.error(`✔ dry-run OK: 6 areas, image ${(image.size / 1024).toFixed(0)} KB. No LINE API calls made.`);
    return;
  }

  const token = (process.env.LINE_CHANNEL_ACCESS_TOKEN ?? "").trim();
  if (!token) fail("LINE_CHANNEL_ACCESS_TOKEN is required.");
  await call(
    "https://api.line.me/v2/bot/richmenu/validate",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(menu) },
    token,
  );
  const { richMenuId } = await call(
    "https://api.line.me/v2/bot/richmenu",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(menu) },
    token,
  );
  console.error(`✔ created rich menu ${richMenuId}`);
  await call(
    `https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`,
    { method: "POST", headers: { "content-type": "image/png" }, body: await readFile(IMAGE) },
    token,
  );
  console.error("✔ uploaded rich-menu.png");
  await call(`https://api.line.me/v2/bot/user/all/richmenu/${richMenuId}`, { method: "POST" }, token);
  console.error("✔ set as default rich menu");
  console.log(JSON.stringify({ richMenuId, ...menu }, null, 2));
}

await main();
