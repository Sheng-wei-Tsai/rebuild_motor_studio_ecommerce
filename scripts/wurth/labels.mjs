// Draws the five can labels: node scripts/wurth/labels.mjs <out dir>
// The logo is Würth's own vector (public/wurth/logo.svg). Layout, colours and type follow the cans in the
// product photographs on wuerth-industrie.com. The use pictures are our own drawings, not Würth artwork.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const out = process.argv[2];
if (!out) throw new Error("usage: node scripts/wurth/labels.mjs <out dir>");
mkdirSync(out, { recursive: true });

const logo = readFileSync(new URL("../../public/wurth/logo.svg", import.meta.url), "utf8").replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, "");
const RED = "#e2101b", BLUE = "#2fa9dc", GREEN = "#0c8a43";

// Millimetres. The label goes once round a 65 mm can; its middle faces the front.
const W = 204.2, H = 190, MID = W / 2, FRONT = 72;

const arrow = (x, y, r) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0 0l7-5.4v3h9v4.8h-9v3z" fill="#e8402a" stroke="#7d1208" stroke-width=".5" stroke-linejoin="round"/>`;
const pictures = {
  // a scooter carburettor: slide housing, venturi, float bowl
  carburettor: `
    <g stroke="#23292e" stroke-width=".55" stroke-linejoin="round">
      <path d="M27 9h16l1.5 4v13h-19V13z" fill="url(#m)"/><path d="M24 7.5h22v4H24z" fill="url(#m)"/><path d="M33 1h4v6.5h-4z" fill="#30363b"/>
      <path d="M8 22h12l6-3h19l6 3h11v23H51l-6 3H26l-6-3H8z" fill="url(#m)"/>
      <path d="M5 20h5v27H5zM60 20h5v27h-5z" fill="url(#m2)"/>
      <circle cx="35.5" cy="33.5" r="11.5" fill="url(#m2)"/><circle cx="35.5" cy="33.5" r="8.6" fill="#171c20"/><path d="M33.6 25.5h3.8v13h-3.8z" fill="url(#m)"/>
      <path d="M17 49h37v3H17z" fill="url(#m2)"/><path d="M19 52h33l-2 12-5 4H26l-5-4z" fill="url(#m)"/><path d="M32 68h7v3h-7z" fill="#b98a35"/>
      <circle cx="21" cy="50.500" r="1.500" fill="#e9edf0"/><circle cx="50" cy="50.500" r="1.500" fill="#e9edf0"/>
    </g>${arrow(43, 31, -28)}${arrow(48, 60, 8)}`,
  // a brake disc and its caliper
  brake: `
    <g stroke="#23292e" stroke-width=".55" stroke-linejoin="round">
      <circle cx="30" cy="40" r="28" fill="url(#m)"/><circle cx="30" cy="40" r="18" fill="#8b959c"/><circle cx="30" cy="40" r="14" fill="url(#m2)"/><circle cx="30" cy="40" r="6" fill="#171c20"/>
      ${Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * 6.283, r = i % 2 ? 21.3 : 24.8; return `<circle cx="${(30 + Math.cos(a) * r).toFixed(2)}" cy="${(40 + Math.sin(a) * r).toFixed(2)}" r="1.150" fill="#171c20" stroke="none"/>`; }).join("")}
      <path d="M41 9c10 3 18 11 21 22l-14 6c-3-6-7-10-13-13z" fill="url(#m2)"/><path d="M46 14c6 3 10 7 12 13l-7 3c-2-4-5-7-9-9z" fill="#30363b"/>
    </g>${arrow(53, 12, -28)}`,
  // a lever joint and a hinge
  lever: `
    <g stroke="#23292e" stroke-width=".55" stroke-linejoin="round">
      <path d="M10 4h6v64h-6z" fill="url(#m)"/><path d="M13 26l46 11v6L13 34z" fill="url(#m2)"/><circle cx="13" cy="30" r="6.500" fill="url(#m)"/><circle cx="13" cy="30" r="2.300" fill="#171c20"/>
      <path d="M53 40l-16 26 5 3 17-26z" fill="url(#m)"/><circle cx="56" cy="40" r="5.400" fill="url(#m)"/><circle cx="56" cy="40" r="1.900" fill="#171c20"/>
      <path d="M33 5h12v16H33zM47 5h12v16H47z" fill="url(#m)"/><path d="M44.500 4h3v18h-3z" fill="url(#m2)"/>
    </g>${arrow(19, 24, -26)}${arrow(58, 34, -40)}`,
  // a seized bolt and nut
  bolt: `
    <g stroke="#23292e" stroke-width=".55" stroke-linejoin="round" transform="rotate(-24 35 36)">
      <path d="M27 15h16v52H27z" fill="url(#m)"/>${Array.from({ length: 13 }, (_, i) => `<path d="M27 ${20 + i * 3.6}l16 1.800" fill="none"/>`).join("")}
      <path d="M20 4h30v12H20z" fill="url(#m2)"/><path d="M28 4v12M42 4v12" fill="none"/>
      <path d="M17 36h36v14H17z" fill="url(#r)"/><path d="M27 36v14M43 36v14" fill="none"/>
    </g>${arrow(54, 34, -20)}`,
  // chain running over a sprocket
  chain: `
    <g stroke="#23292e" stroke-width=".55" stroke-linejoin="round">
      ${Array.from({ length: 16 }, (_, i) => `<path transform="rotate(${i * 22.5} 30 42)" d="M27.400 20l1.600-6h2l1.600 6z" fill="#8b959c"/>`).join("")}
      <circle cx="30" cy="42" r="22" fill="url(#m)"/><circle cx="30" cy="42" r="13" fill="url(#m2)"/><circle cx="30" cy="42" r="6" fill="#171c20"/>
      ${Array.from({ length: 9 }, (_, i) => { const a = -2.75 + i * 0.3927; return [30 + Math.cos(a) * 26.5, 42 + Math.sin(a) * 26.5]; }).concat([[58, 38], [60.500, 48], [63, 58]]).map(([x, y], i, all) => { const n = all[i + 1]; if (!n) return ""; const r = (Math.atan2(n[1] - y, n[0] - x) * 57.3).toFixed(1); const l = Math.hypot(n[0] - x, n[1] - y).toFixed(1); return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r})"><rect x="-3.200" y="-3.200" width="${+l + 6.4}" height="6.400" rx="3.200" fill="${i % 2 ? "url(#m2)" : "#59636a"}"/><circle r="1.500" fill="#e9edf0"/></g>`; }).join("")}
    </g>${arrow(50, 13, -30)}`,
};

// Names as Würth publishes them: the eShop in English, Würth Taiwan's catalogues in Chinese.
export const cans = [
  { id: "can-1", name: ["HHS 2000"], zh: "黏性潤滑劑", en: "Adhesive lubricant", ml: 500, foot: GREEN, picture: "lever" },
  { id: "can-2", name: ["BRAKE", "CLEANER"], zh: "煞車清潔劑", en: "", ml: 500, foot: BLUE, picture: "brake" },
  { id: "can-3", name: ["CARBURETTOR", "CLEANER"], zh: "化油器清潔劑", en: "", ml: 500, foot: BLUE, picture: "carburettor" },
  { id: "can-4", name: ["ROST OFF", "PLUS"], zh: "特級除鏽劑", en: "", ml: 400, foot: GREEN, picture: "bolt" },
  { id: "can-5", name: ["HHS LUBE"], zh: "黏性潤滑劑", en: "Adhesive lubricant", ml: 500, foot: GREEN, picture: "chain" },
];

const footText = { [BLUE]: "CLEANING · REINIGEN · NETTOYER · LIMPIAR · ", [GREEN]: "LUBRICATION · SCHMIEREN · LUBRIFIER · LUBRICAR · " };

function label(can) {
  const x0 = MID - FRONT / 2;
  const mark = (cx, w) => `<svg x="${cx - w / 2}" y="${20 - w * 0.107}" width="${w}" height="${w * 0.2143}" viewBox="0 0 170.080 36.450" preserveAspectRatio="xMidYMid meet">${logo}</svg>`;
  // the grey panels are out of sight; bars stand in for the small print rather than invented words
  const print = (x, w) => Array.from({ length: 62 }, (_, i) => `<rect x="${x}" y="${42 + i * 2.1 + (i > 26 ? 4 : 0)}" width="${(w * (0.62 + 0.38 * Math.abs(Math.sin(i * 2.3)))).toFixed(1)}" height=".700" fill="#4c5155" opacity=".55"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%">
    <defs>
      <linearGradient id="m" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#f2f5f7"/><stop offset=".45" stop-color="#a9b3ba"/><stop offset="1" stop-color="#5c676f"/></linearGradient>
      <linearGradient id="m2" x1="1" x2="0" y1="0" y2="1"><stop stop-color="#d7dde1"/><stop offset=".5" stop-color="#7f8a92"/><stop offset="1" stop-color="#454f56"/></linearGradient>
      <linearGradient id="r" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#c98a55"/><stop offset="1" stop-color="#6b3517"/></linearGradient>
      <linearGradient id="bg" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="${can.foot}"/></linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="#fbfbfa"/>
    <rect y="37" width="${W}" height="142" fill="#b9bcbd"/>
    ${print(6, 26)}${print(36, 26)}${print(142, 26)}${print(172, 26)}
    ${mark(MID, 52)}${mark(MID - 78, 40)}${mark(MID + 78, 40)}
    <rect x="${x0}" y="37" width="${FRONT}" height="58" fill="${RED}"/>
    <g font-family="Futura" font-weight="900" font-stretch="condensed" fill="#fff" font-size="13.200" style="font-family:'Futura Condensed ExtraBold','Futura-CondensedExtraBold'">
      ${can.name.map((t, i) => `<text x="${x0 + 7}" y="${51.5 + i * 13}"${t.length > 10 ? ' textLength="58" lengthAdjust="spacingAndGlyphs"' : ""}>${t}</text>`).join("")}</g>
    <g font-family="PingFang TC" font-weight="600" fill="#140304">
      <text x="${x0 + 7}" y="${can.name.length > 1 ? 80.500 : 69}" font-size="8.200">${can.zh}</text>
      ${can.en ? `<text x="${x0 + 7}" y="79" font-family="Helvetica Neue" font-size="5.800">${can.en}</text>` : ""}</g>
    <rect x="${x0}" y="95" width="${FRONT}" height="84" fill="url(#bg)"/>
    <g transform="translate(${MID - 35.5} 99)">${pictures[can.picture]}</g>
    <rect y="177.500" width="${W}" height="12.500" fill="${can.foot}"/>
    <text x="0" y="185.700" font-family="Helvetica Neue" font-weight="700" font-size="4.200" letter-spacing=".25" fill="#fff">${footText[can.foot].repeat(4)}</text>
    <text x="${x0 + FRONT - 4}" y="175" text-anchor="end" font-family="Helvetica Neue" font-weight="700" font-size="5.400" fill="#fff">${can.ml} ml</text>
  </svg>`;
}

const browser = await chromium.launch();
await Promise.all(cans.map(async (can) => {
  const page = await browser.newPage({ viewport: { width: 1021, height: 950 }, deviceScaleFactor: 4 });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${label(can)}`);
  await page.screenshot({ path: `${out}/${can.id}.png` });
}));
await browser.close();
