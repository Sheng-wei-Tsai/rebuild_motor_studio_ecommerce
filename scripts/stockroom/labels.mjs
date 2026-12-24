// The paper labels on the treads and the lettering on the side walls:  node scripts/stockroom/labels.mjs /tmp/stock
// Drawn by hand after photographs of the real labels (README.md lists them). The makers' wordmarks are in marks/.
// Bars stand in for the small print; bar codes, serial numbers, part codes, prices and other firms' marks are left out.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const out = process.argv[2];
const only = process.argv[3]?.split(",");
if (!out) throw new Error("usage: node scripts/stockroom/labels.mjs <out dir> [id,id]");
mkdirSync(out, { recursive: true });

const mark = (name, x, y, w, recolor) => {
  const raw = readFileSync(new URL(`marks/${name}.svg`, import.meta.url), "utf8");
  const [vx, vy, vw, vh] = raw.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  let body = raw.replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, "");
  if (recolor) body = body.replace(/fill="#[0-9a-fA-F]+"/g, `fill="${recolor}"`);
  return `<svg x="${x}" y="${y}" width="${w}" height="${(w * vh) / vw}" viewBox="${vx} ${vy} ${vw} ${vh}" fill="none">${body}</svg>`;
};
const text = (s, x, y, size, o = {}) => {
  const { f = "Helvetica Neue", w = 700, c = "#17181a", len, anchor = "start", skew = 0, stretch = "", space = 0 } = o;
  return `<text transform="translate(${x} ${y})${skew ? ` skewX(${-skew})` : ""}" font-size="${size}" fill="${c}" text-anchor="${anchor}"${len ? ` textLength="${len}" lengthAdjust="spacingAndGlyphs"` : ""} style="font-family:'${f}';font-weight:${w};${stretch ? `font-stretch:${stretch};` : ""}letter-spacing:${space}px">${s}</text>`;
};
/** Lines of small print as bars, broken where words would end. */
const print = (x, y, w, rows, c = "#55585c", h = 7, step = 20, o = .62) => Array.from({ length: rows }, (_, i) => {
  let at = 0, bars = "", k = 0;
  const end = w * (i % 5 === 4 ? .55 : .86 + .14 * Math.abs(Math.sin(i * 2.7)));
  while (at < end) {
    const l = Math.min(end - at, 24 + 58 * Math.abs(Math.sin(i * 3.1 + k++ * 1.9)));
    bars += `<rect x="${(x + at).toFixed(1)}" y="${y + i * step}" width="${l.toFixed(1)}" height="${h}" fill="${c}" opacity="${o}"/>`;
    at += l + 7;
  }
  return bars;
}).join("");
const paper = (w, h, r, fill, inner) => ({ w, h, svg: `<clipPath id="cut"><rect width="${w}" height="${h}" rx="${r}"/></clipPath><g clip-path="url(#cut)"><rect width="${w}" height="${h}" fill="${fill}"/>${inner}</g>` });
const COND = { f: "Helvetica Neue", stretch: "condensed", w: 700 };
const HEAVY = { f: "Avenir Next", w: 900 };

/** MAXXIS and 正新 come off the same press: brand on white, line name on a band, then the size. */
const chengShin = ({ brand, band, line, sport, size, load }) => paper(1000, 1800, 55, "#f4f4f1", `
  ${brand}
  <rect y="338" width="1000" height="${sport ? 380 : 330}" fill="${band}"/>
  ${sport ? text("SPORT", 500, 468, 104, { ...HEAVY, f: "Avenir Next Condensed", c: "#fff", anchor: "middle", space: 9 }) : ""}
  ${text(line, 500, sport ? 646 : 562, sport ? 178 : 172, { ...HEAVY, c: "#fff", anchor: "middle", skew: 13 })}
  <rect y="${sport ? 718 : 668}" width="1000" height="${sport ? 470 : 500}" fill="#e4e4e1"/>
  ${text(size, 45, sport ? 912 : 862, 206, { ...COND, len: 910 })}
  ${print(150, sport ? 935 : 885, 110, 1, "#33363a", 6)}${print(420, sport ? 935 : 885, 130, 2, "#33363a", 6, 14)}${print(660, sport ? 935 : 885, 150, 2, "#33363a", 6, 14)}
  ${text(load, 60, sport ? 1085 : 1035, 118, { ...COND, len: 350 })}
  ${print(50, 1290, 900, 11, "#55585c", 7, 21)}${print(50, 1545, 390, 9, "#55585c", 7, 21)}${print(520, 1545, 430, 9, "#55585c", 7, 21)}`);

/** Bridgestone's export label: black on white, two red warnings. */
const bridgestone = ({ line, size, load = "", note = "" }) => {
  const mono = { f: "Menlo", w: 700 };
  const warn = (y, title, first) => `<rect x="25" y="${y}" width="950" height="98" fill="#d2232a"/>
    <path d="M95 ${y + 86}l58-74 58 74z" fill="#fff"/><path d="M149 ${y + 38}h8l-2 26h-4zM149 ${y + 69}h8v8h-8z" fill="#d2232a"/>
    ${text(title, 560, y + 78, 82, { c: "#fff", anchor: "middle", w: 700, space: 2 })}
    ${first.map((l, i) => text(l, 40, y + 140 + i * 36, 31, { w: 700, c: "#2a2c2e", len: i === first.length - 1 ? undefined : 900 })).join("")}`;
  return paper(1000, 2860, 26, "#f3f3f0", `
  ${mark("bridgestone", 85, 62, 830)}
  <rect x="35" y="196" width="930" height="36" fill="#d2232a"/>
  ${text("BATTLAX", 40, 398, 166, { w: 500, len: 915 })}
  <rect x="35" y="428" width="930" height="8" fill="#17181a"/>
  ${text(line, 40, 602, 172, { w: 500, len: line.length > 4 ? 760 : 450 })}
  <rect x="35" y="640" width="400" height="8" fill="#17181a"/><rect x="560" y="640" width="405" height="8" fill="#17181a"/>
  <rect x="35" y="672" width="930" height="138" fill="#17181a"/>
  ${text(size, 52, 786, 128, { ...COND, c: "#fff", len: load ? 560 : 610 })}${load ? text(load, 730, 786, 128, { ...COND, c: "#fff", len: 165 }) : ""}
  ${["RADIAL", "TUBELESS", "TYPE SANS CHAMBRE"].map((l, i) => text(l, 45, 890 + i * 66, 60, { ...mono, len: l.length * 33 })).join("")}
  <rect x="730" y="846" width="170" height="84" fill="none" stroke="#17181a" stroke-width="9"/>${text("REAR", 815, 910, 62, { ...mono, anchor: "middle", len: 134 })}
  ${note ? text(note, 748, 1010, 58, { ...mono, len: 112 }) : ""}
  ${warn(1125, "WARNING", ["SERIOUS INJURY OR DEATH MAY RESULT FROM", "AN EXPLOSION OF THE TIRE/RIM ASSEMBLY DUE TO", "IMPROPER MOUNTING PROCEDURES."])}
  ${print(40, 1370, 900, 15, "#3c3f42", 9, 25)}
  ${warn(1790, "MISE EN GARDE", ["UN MONTAGE INAPPROPRIÉ PEUT CAUSER L'ÉCLATEMENT", "DE L'ENSEMBLE PNEU/ROUE ET ENTRAÎNER DES", "BLESSURES GRAVES VOIRE MORTELLES."])}
  ${print(40, 2035, 900, 20, "#3c3f42", 9, 25)}`);
};

/** The Michelin Man leaning on the band, our own drawing after the label. Box 1000 × 700. */
const bibendum = () => {
  const L = "#15171a";
  const b = (x, y, rx, ry, r = 0) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${r} ${x} ${y})" fill="#fff" stroke="${L}" stroke-width="11"/>`;
  return `<g stroke-linejoin="round" stroke-linecap="round">
    ${b(470, 262, 44, 78, 14)}${b(520, 258, 46, 88, 4)}${b(572, 282, 48, 90, -18)}${b(622, 330, 46, 84, -38)}${b(664, 388, 44, 74, -52)}${b(694, 446, 40, 58, -62)}
    <path d="M668 470c-6 44 0 96 24 140 14 20 66 14 80-10 4-26-2-60-16-84-10-26-18-44-26-60-18-12-50-8-62 14z" fill="#fff" stroke="${L}" stroke-width="11"/>
    <path d="M700 600c4-14 2-24-2-34M726 604c4-16 2-28-4-40M750 594c2-14 0-26-8-38" fill="none" stroke="${L}" stroke-width="8"/>
    ${b(330, 640, 210, 96)}${b(338, 560, 224, 108)}
    <path d="M150 360c30-58 110-80 190-78 104 2 176 54 184 136 6 74-40 142-190 148-136 4-210-60-206-128 2-32 8-56 22-78z" fill="#fff" stroke="${L}" stroke-width="11"/>
    ${b(92, 420, 92, 60, -16)}${b(66, 486, 88, 56, -4)}${b(56, 560, 84, 56, 8)}${b(74, 630, 84, 54, 14)}
    ${b(150, 640, 60, 62, 6)}${b(208, 628, 54, 60, 6)}${b(264, 612, 48, 56, 8)}
    <path d="M286 566c30-20 66-34 96-26 30-4 58 16 58 46 6 34-16 74-52 82-34 8-78 4-100-22-16-22-20-60-2-80z" fill="#fff" stroke="${L}" stroke-width="11"/>
    <path d="M330 588c26-12 56-14 78-8M342 616c24-10 50-10 74-4M350 644c20-8 42-8 60-4" fill="none" stroke="${L}" stroke-width="8"/>
    <path d="M190 160c10-46 46-74 88-74 48 0 82 30 88 78 26 16 38 48 34 80-8 54-62 80-122 80-66 0-120-30-124-84-2-34 12-66 36-80z" fill="#fff" stroke="${L}" stroke-width="11"/>
    <path d="M250 92c6-20 48-22 56 0" fill="#fff" stroke="${L}" stroke-width="11"/>
    <path d="M200 172c40-20 118-20 158-2" fill="none" stroke="${L}" stroke-width="0"/>
    <ellipse cx="252" cy="194" rx="16" ry="25" fill="${L}"/><ellipse cx="306" cy="194" rx="16" ry="25" fill="${L}"/><circle cx="257" cy="186" r="6" fill="#fff"/><circle cx="311" cy="186" r="6" fill="#fff"/>
    <path d="M222 160c8-12 24-16 36-10M296 150c14-6 30-2 38 10" fill="none" stroke="${L}" stroke-width="8"/>
    <path d="M222 250c34 28 82 28 116-2M214 244l14 12M330 242l16 8" fill="none" stroke="${L}" stroke-width="9"/>
  </g>`;
};
const YELLOW = "#fce500", BLUE = "#0a50b4", NAVY = "#12296f";
const bike = (x, y, s, scooter) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff">
  <circle cx="24" cy="70" r="20"/><circle cx="24" cy="70" r="9" fill="${BLUE}"/><circle cx="118" cy="70" r="24" fill="${YELLOW}"/><circle cx="118" cy="70" r="10" fill="${BLUE}"/>
  ${scooter ? '<path d="M22 66L38 10l-12-6 4-6 20 8-6 46 24 14h26c0-20 12-34 34-34l12-18-52 2-10 22-14 0-6-14z"/>' : '<path d="M22 66L40 26l-10-10 6-6 22 14 34-6 20 6 34-12-4 14-26 14 6 16-20 14-44 0-16-14-14 16z"/>'}</g>`;
const michelin = ({ h, line, size, chip, note, bands, scooter, race }) => {
  const [a, b, c, d] = bands; // foot of the yellow, top and foot of the white strip, foot of the chip
  return paper(1000, h, 48, race ? NAVY : BLUE, `
  <rect width="1000" height="${a}" fill="${YELLOW}"/><svg y="${a - 690}" width="1000" height="690" viewBox="0 0 1000 690">${bibendum()}</svg>
  ${text(size, 0, 0, 82, { ...HEAVY, c: BLUE }).replace("translate(0 0)", `translate(930 ${a - 90}) rotate(-90)`)}
  <rect y="${a}" width="1000" height="${b - a}" fill="${race ? "#101114" : BLUE}"/>
  <svg x="70" y="${a + 62}" width="590" height="96" viewBox="154 34 380 47" preserveAspectRatio="xMinYMid meet">${readFileSync(new URL("marks/michelin.svg", import.meta.url), "utf8").match(/<path d="M275[\s\S]*?\/>/)[0].replace(/fill="[^"]*"/, 'fill="#fff"')}</svg>
  ${text(line, 66, a + 318, 142, { ...HEAVY, c: YELLOW, len: 868 })}
  <rect y="${b}" width="${race ? 1000 : 780}" height="${c - b}" fill="#f1f1ee"/>
  ${text(size, 66, b + (c - b) * .74, 142, { ...HEAVY, c: BLUE, len: race ? 740 : 660 })}
  ${race ? "" : `<rect x="780" y="${b}" width="220" height="${c - b}" fill="${NAVY}"/>${text("M/C", 826, b + 78, 58, { ...HEAVY, c: "#fff", w: 700 })}${text("TL", 826, b + 142, 58, { ...HEAVY, c: "#fff", w: 700 })}`}
  <rect y="${c}" width="1000" height="${d - c}" fill="${NAVY}"/><rect y="${c}" width="212" height="${d - c}" fill="${YELLOW}"/>
  ${text(chip, 106, c + (d - c) * .72, 72, { ...HEAVY, c: "#101114", anchor: "middle" })}
  ${text(note, 244, c + (d - c) * .69, race ? 58 : 58, { ...HEAVY, w: 600, c: "#fff", len: race ? 700 : 590 })}
  ${race ? `<rect y="${d}" width="1000" height="${h - d}" fill="${NAVY}"/>` : ""}
  ${bike(720, d + 90, 1.35, scooter)}
  ${print(70, d + 330, 520, 5, "#fff", 9, 32, .5)}
  ${mark("michelin", 540, h - 190, 400).replace(/fill="#004F9F"/, 'fill="#fff"')}`);
};

const cst = () => { // the mark and 正新輪胎, redrawn after the label
  const c = "#0a63c2", o = { f: "PingFang TC", w: 600, c };
  const han = (s, x) => `<g stroke="${c}" stroke-width="7">${text(s, x, 236, 158, { ...o, len: 330, stretch: "" })}</g>`;
  return `${han("正新", 55)}${han("輪胎", 615)}<g transform="translate(500 176)" fill="none" stroke="${c}"><path d="M52-34A62 62 0 1 0 62 14" stroke-width="22"/><path d="M-24-14c16-18 40-22 62-20l62-26-30 44H26l-14 40" stroke-width="0" fill="${c}"/><path d="M-22 8c4 22 28 30 48 14" stroke-width="15"/></g>`;
};

const checks = (() => { // the reds of the R1 label
  let s = "", n = 7;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let x = 0; x < 1750; x += 74) for (let y = 0; y < 1000; y += 74) {
    const v = rnd();
    if (v > .52) s += `<rect x="${x + y * .12}" y="${y}" width="74" height="74" fill="${v > .78 ? "#f0373a" : "#b5141c"}" opacity="${(.25 + rnd() * .4).toFixed(2)}"/>`;
  }
  return s;
})();
const r1 = `<g transform="translate(205 205) skewX(-13) scale(1.12)"><g stroke-linejoin="miter">${["#17181a", "#f6f6f4"].map((c, i) => `<path transform="${i ? "" : "translate(9 11)"}" stroke="#17181a" stroke-width="${i ? 13 : 40}" fill="${c}" fill-rule="evenodd" paint-order="stroke" d="M0 0H300L352 44V150L310 196L352 236V318H424V150L388 168V88L486 0H560V400H474V420H262V256L236 226H112V400H0ZM112 82V148H224L244 132V98L224 82Z"/>`).join("")}</g></g>`;

const labels = {
  m6237: () => chengShin({ brand: mark("maxxis", 85, 92, 800) + text("®", 895, 130, 52, { c: "#e5432c" }), band: "#e5412b", sport: true, line: "M6237", size: "110/60-12", load: "49L TL" }),
  "ma-r1n": () => chengShin({ brand: mark("maxxis", 85, 92, 800) + text("®", 895, 130, 52, { c: "#e5432c" }), band: "#e5332f", line: "MA-R1N", size: "110/70-12", load: "47L TL" }),
  c922: () => chengShin({ brand: cst(), band: "#0a5fd0", line: "C922", size: "90/90-10", load: "50J TL" }),
  k6010: () => paper(1000, 1620, 48, "#f6f6f4", `
    ${mark("kenda", 95, 38, 830)}
    <rect y="226" width="1000" height="78" fill="#d5202a"/>
    ${text("90/90-10", 500, 610, 226, { f: "Verdana", w: 700, anchor: "middle", len: 840 })}
    ${text("50J T/L", 500, 798, 128, { f: "Verdana", w: 700, anchor: "middle", len: 520 })}
    ${text("K6010B", 500, 1000, 178, { f: "Verdana", w: 700, anchor: "middle", len: 670 })}
    <rect y="1070" width="1000" height="550" fill="#d5202a"/>
    ${print(70, 1112, 850, 9, "#f8a9a4", 13, 27, .75)}${print(70, 1370, 420, 7, "#f8a9a4", 13, 27, .75)}${print(560, 1370, 370, 5, "#f8a9a4", 13, 27, .75)}`),
  // reads along the tread
  "ma-r1": () => paper(2250, 1000, 90, "#e9e9e6", `
    <clipPath id="red"><path d="M0 0H575L1710 1000H0Z"/></clipPath>
    <g clip-path="url(#red)"><rect width="2250" height="1000" fill="#d8202a"/>${checks}</g>
    ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${905 + i * 27} ${265 - i * 4}l${330 - i * 14} ${291 - i * 12}" stroke="${i % 2 ? "#e9e9e6" : "#d8202a"}" stroke-width="${7 - i * .5}"/>`).join("")}
    ${r1}
    ${mark("maxxis", 1130, 92, 930)}${text("®", 2075, 130, 62, { c: "#f0532c" })}
    ${text("140/70-13", 1330, 542, 186, { f: "Helvetica Neue", w: 700, stretch: "condensed", skew: 12, len: 800, c: "#3a3c3f" })}
    ${print(1560, 590, 130, 1, "#55585c", 7)}${print(1760, 590, 150, 2, "#55585c", 7, 16)}
    ${print(110, 772, 860, 4, "#ffd9d5", 10, 22, .8)}${print(110, 876, 1160, 3, "#ffd9d5", 10, 22, .8)}`),
  sc2: () => bridgestone({ line: "SC2", size: "160/60R15M/C", load: "67H" }),
  v02: () => bridgestone({ line: "V02(SBK)", size: "200/655R17", note: "SOF" }),
  "power-shift": () => michelin({ h: 2350, line: "POWER SHIFT", size: "160/60 R 15", chip: "67H", note: "≤210 km/h | ≤130 mph", bands: [700, 1140, 1310, 1420], scooter: true }),
  "power-slick-2": () => michelin({ h: 2350, line: "POWER SLICK 2", size: "200/55 ZR 17", chip: "NHS", note: "NOT FOR HIGHWAY SERVICE", bands: [700, 1100, 1270, 1380], race: true }),
};

/** Side wall seen square on, 2048 across; 409.6 to a unit of build.py. Lighter than the ground is raised. */
const wall = (r, words) => `<rect width="2048" height="2048" fill="#2a2b2d"/>` + words.map(({ s, svg, w, at, size = 96, c = "#5c5e62", f = "Helvetica Neue", fw = 700, len, band }, i) => {
  const R = r * 409.6, a = (d) => [1024 + Math.sin((d * Math.PI) / 180) * R, 1024 - Math.cos((d * Math.PI) / 180) * R];
  const span = ((len / 2 + 30) / R) * (180 / Math.PI), [x0, y0] = a(at - span), [x1, y1] = a(at + span), m = size * .36;
  const arc = `M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}`;
  return `${band ? `<path d="${arc}" transform="translate(1024 1024) scale(${(R + m) / R}) translate(-1024 -1024)" fill="none" stroke="#0d0d0e" stroke-width="${size * 1.35}"/>` : ""}
    <path id="p${i}" d="${arc}" fill="none"/>${svg
    ? Array.from({ length: 1 }, () => `<g transform="rotate(${at} 1024 1024) translate(1024 ${1024 - R - m}) translate(${-w / 2} ${-size / 2})">${svg}</g>`).join("")
    : `<text style="font-family:'${f}';font-weight:${fw};font-size:${size}px;font-style:italic" fill="${c}" textLength="${len}" lengthAdjust="spacingAndGlyphs"><textPath href="#p${i}" startOffset="50%" text-anchor="middle">${s}</textPath></text>`}`;
}).join("");
const face = { f: "Avenir Next", fw: 900 };
export const walls = {
  m6237: (r) => wall(r, [{ s: "MAXXIS", at: -52, len: 430, size: 104, ...face }, { s: "M6237", at: 128, len: 330, size: 92, ...face }]),
  "ma-r1n": (r) => wall(r, [{ s: "MAXXIS", at: -52, len: 430, size: 104, c: "#b9babc", ...face }, { s: "MA-R1N", at: 128, len: 360, size: 92, ...face }]),
  c922: (r) => wall(r, [{ s: "CHENG SHIN TIRE", at: -52, len: 720, size: 84, ...face }, { s: "C-922", at: 128, len: 280, size: 84, ...face }]),
  k6010: (r) => wall(r, [{ s: "KENDA", at: -52, len: 390, size: 100, ...face }, { s: "K6010B", at: 128, len: 330, size: 84, ...face }]),
  "ma-r1": (r) => wall(r, [{ s: "MAXXIS", at: -52, len: 430, size: 104, c: "#e8c62b", ...face }, { s: "MA-R1", at: 128, len: 320, size: 92, ...face }]),
  sc2: (r) => wall(r, [{ s: "BRIDGESTONE", at: -52, len: 640, size: 92, ...face }, { s: "BATTLAX SC2", at: 128, len: 560, size: 88, ...face }]),
  v02: (r) => wall(r, [{ s: "BRIDGESTONE", at: -52, len: 640, size: 92, ...face }, { s: "RACING BATTLAX V02", at: 128, len: 860, size: 80, ...face }]),
  "power-shift": (r) => wall(r, [{ s: "MICHELIN | POWER SHIFT", at: -40, len: 1130, size: 100, band: true, c: "#a3a5a8", ...face }]),
  "power-slick-2": (r) => wall(r, [{ s: "MICHELIN | POWER SLICK 2", at: -40, len: 1200, size: 100, band: true, c: "#a3a5a8", ...face }]),
};
// radius of the lettering in units, from the sections in build.py
const tyres = JSON.parse(readFileSync(new URL("tyres.json", import.meta.url), "utf8"));
const radius = (id) => 2.5 - 2.5 * (tyres[id].width / tyres[id].height) * .62 - .43;

const browser = await chromium.launch();
const sizes = {};
const shoot = async (file, w, h, svg, scale, clear) => {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  await page.setContent(`<style>body{margin:0;background:none}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${svg}</svg>`);
  await page.screenshot({ path: `${out}/${file}.png`, omitBackground: clear });
  await page.close();
};
await Promise.all(Object.entries(labels).map(async ([id, make]) => {
  const l = make();
  sizes[id] = l.h / l.w;
  if (only && !only.includes(id)) return;
  await shoot(`label-${id}`, l.w, l.h, l.svg, 1.5, true);
  await shoot(`wall-${id}`, 2048, 2048, walls[id](radius(id)), 1.5, false);
}));
writeFileSync(`${out}/labels.json`, JSON.stringify(sizes));
await browser.close();
