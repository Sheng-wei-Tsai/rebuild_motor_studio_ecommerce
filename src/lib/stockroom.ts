/**
 * What stands on the drawn shelves of the stockroom.
 * Every part is a row of data/hfd-parts.csv that comes from the vehicle maker itself (tests/unit/stockroom.test.ts checks
 * each one). Parts from other brands' catalogues and from dealers stay out of this list.
 */
export type StockPart = {
  /** On the bin: five characters at most, the card is small on a phone. */
  label: string;
  name: string;
  partNo: string;
  /** Yamaha and KYMCO publish their own part numbers; SYM and Suzuki name the type to fit in the owner's manual. */
  numberIs: "原廠料號" | "手冊指定型號" | "手冊指定規格";
  model: string;
  url: string;
  picture: string;
};
export type StockShelf = { brand: "SYM" | "KYMCO" | "YAMAHA" | "SUZUKI"; zh: string; source: string; parts: StockPart[] };

const yamaha = (file: string, page: number) => `https://www.yamaha-motor.com.tw/OfficalPartsWeb/PDF/${file}.pdf#page=${page}`;
const suzuki = (file: string, page: number) => `https://www.suzukimotor.com.tw/images/download/manual/manual_${file}.pdf#page=${page}`;
const sym = (path: string, page: number) => `https://tw.sym-global.com/storage/system/product/${path}#page=${page}`;
const kymcoOil = "https://www.kymco.com.tw/public/accerssie/oil/";

export const stockShelves: StockShelf[] = [
  {
    brand: "YAMAHA", zh: "山葉", source: "台灣山葉零件手冊",
    parts: [
      { label: "火星塞", name: "火星塞", partNo: "94700-00879", numberIs: "原廠料號", model: "LSF125A BCC7", url: yamaha("BCC7", 6), picture: "plug" },
      { label: "滑動槽輪", name: "主滑動槽輪整體", partNo: "2TS-E7620-00", numberIs: "原廠料號", model: "LTS125CC BCV3", url: yamaha("BCV3", 17), picture: "sheave" },
      { label: "汽缸墊片", name: "汽缸蓋墊片", partNo: "5ML-E1181-00", numberIs: "原廠料號", model: "NXC125N 1MS1", url: yamaha("1MS1", 6), picture: "gasket" },
      { label: "剎車開關", name: "剎車燈開關總成", partNo: "1CJ-H3980-10", numberIs: "原廠料號", model: "NXC125N 1MS2", url: yamaha("1MS2", 49), picture: "switch" },
    ],
  },
  {
    brand: "KYMCO", zh: "光陽", source: "光陽官網油品頁",
    parts: [
      { label: "K5 機油", name: "K5複級機油 0.9 L SAE 15W/40", partNo: "08401-09-1", numberIs: "原廠料號", model: "KTR 150", url: kymcoOil, picture: "oil-dark" },
      { label: "專用機油", name: "MANY/VJR 專用油 0.8 L 5W/30", partNo: "08401-08-2", numberIs: "原廠料號", model: "Many110", url: kymcoOil, picture: "oil-green" },
      { label: "專用機油", name: "Racing King專用油 1 L SAE 10W/40", partNo: "08401-100", numberIs: "原廠料號", model: "RACING King 180", url: kymcoOil, picture: "oil-silver" },
      { label: "齒輪油", name: "特使齒輪油 90 cc SAE 80W/90", partNo: "08201-C90-A", numberIs: "原廠料號", model: "Easy 50", url: "https://www.kymco.com.tw/static/loveCar/oil/", picture: "gear-oil" },
    ],
  },
  {
    brand: "SYM", zh: "三陽", source: "三陽車主手冊",
    parts: [
      { label: "電瓶", name: "電瓶", partNo: "GTX7A-BS", numberIs: "手冊指定型號", model: "JET SL FKB12T2", url: sym("125cc-150cc/jetsl/2026Data/1150729-JET125-manual.pdf", 22), picture: "battery" },
      { label: "火星塞", name: "火星塞", partNo: "LR7D", numberIs: "手冊指定型號", model: "4MICA 150 AL15W4", url: sym("4mica/2026Data/ZRSG/1015-4mica150-manual.pdf", 36), picture: "plug" },
      { label: "火星塞", name: "火星塞", partNo: "DPR7EA-9", numberIs: "手冊指定型號", model: "野狼傳奇 PA12MA", url: sym("125cc-150cc/wolf/1131217-wolf-manual.pdf", 34), picture: "plug" },
      { label: "保險絲", name: "保險絲", partNo: "5A", numberIs: "手冊指定規格", model: "E-WOO ED5LU1", url: sym("e-scooter/e-woo/1140718-EWOO-manual.pdf", 31), picture: "fuse-tan" },
    ],
  },
  {
    brand: "SUZUKI", zh: "台鈴", source: "台鈴車主手冊",
    parts: [
      { label: "火星塞", name: "NGK 火星塞", partNo: "CPR7EA-9", numberIs: "手冊指定規格", model: "SALUTO", url: suzuki("saluto", 64), picture: "plug" },
      { label: "傳動鏈條", name: "DID 傳動鏈條 112 節", partNo: "DID520V0", numberIs: "手冊指定規格", model: "SV650", url: suzuki("sv650", 126), picture: "chain" },
      { label: "電瓶", name: "免保養電瓶", partNo: "YTX7A-BS", numberIs: "手冊指定規格", model: "New NEX125", url: suzuki("newnex125", 64), picture: "battery" },
      { label: "保險絲", name: "保險絲", partNo: "30A", numberIs: "手冊指定規格", model: "BURGMAN 400", url: suzuki("burgman400", 107), picture: "fuse-green" },
    ],
  },
];

/** The three brands the shop sells. "Kind" repeats what the maker or its Taiwan distributor calls the tyre, nothing more. */
export type Tyre = { id: string; brand: string; name: string; kind: string; url: string };
export const tyreBays: { id: "grooved" | "track"; title: string; tyres: Tyre[] }[] = [
  {
    id: "grooved", title: "半熱熔與街道性能胎",
    tyres: [
      { id: "m6237", brand: "MAXXIS 瑪吉斯", name: "M6237", kind: "半熱熔胎", url: "https://shop.gogoro.com/products/110-60-12-maxxis-m6237-%E5%8D%8A%E7%86%B1%E7%86%94%E8%83%8E-%E5%BE%8C" },
      { id: "sc2", brand: "Bridgestone 普利司通", name: "BATTLAX SCOOTER SC2", kind: "速克達性能胎", url: "https://www.kosan.com.tw/product_cg225451.html" },
      { id: "power-shift", brand: "Michelin 米其林", name: "Power Shift", kind: "街道運動胎", url: "https://www.michelin.co.uk/motorbike/tyres/michelin-power-shift" },
    ],
  },
  {
    id: "track", title: "全熱熔與賽道光頭胎",
    tyres: [
      { id: "ma-r1", brand: "MAXXIS 瑪吉斯", name: "MA-R1", kind: "全熱熔性能胎", url: "https://www.maxxis-moto.com.tw/product/detail/1785824/mar1" },
      { id: "v02", brand: "Bridgestone 普利司通", name: "RACING BATTLAX V02", kind: "賽道用光頭胎", url: "https://www.bridgestone.com/products/motorcycle_tires/products/detail/pr150" },
      { id: "power-slick-2", brand: "Michelin 米其林", name: "Power Slick 2", kind: "賽道用光頭胎", url: "https://www.michelin.co.uk/motorbike/tyres/michelin-power-slick-2" },
    ],
  },
];

const src = {
  masp: ["陸翔 MA-SP 產品頁", "https://www.maxxis-moto.com.tw/product/detail/1785869/MA-SP"],
  r11: ["高昇 R11 使用說明", "https://www.kosan.com.tw/product_cg224167.html"],
  grooves: ["陸翔 胎紋與排水", "https://www.maxxis-moto.com.tw/blog/11958"],
  v02: ["Bridgestone V02", "https://www.bridgestone.com/products/motorcycle_tires/products/detail/pr150"],
  shift: ["Michelin Power Shift 新聞稿", "https://news.michelin.co.uk/articles/motorcycle-feeling-on-your-maxi-scooter-the-new-michelin-power-shift"],
  choose: ["陸翔 選胎說明", "https://www.maxxis-moto.com.tw/blog/11956"],
} as const;

/** In plain words, each line backed by the maker or its distributor. */
export const tyreConditions = [
  { id: "cold", name: "剛出門，胎還冷", grooved: "半熱熔在市區冷胎時就穩，適合走走停停。", track: "還沒到工作溫度時抓地不夠，磨耗也變快，要先暖胎。", sources: [src.masp, src.r11] },
  { id: "warm", name: "跑熱之後", grooved: "跑上山路，很快就進到抓地好的溫度。", track: "溫度到了才發揮，為激烈操駕和賽道準備。", sources: [src.masp, src.r11] },
  { id: "wet", name: "下雨、路面濕", grooved: "溝紋負責排水。溝比較多的胎，通常排水比較好。", track: "光頭胎沒有溝，只能在乾地用。MA-R1 有溝，但溝比較少。", sources: [src.grooves, src.v02] },
  { id: "wear", name: "耐不耐磨", grooved: "例如 Power Shift，中間用較硬的膠顧里程，兩側較軟顧抓地。", track: "在意里程的通勤車，選一般運動胎比競技胎合適。", sources: [src.shift, src.choose] },
] as const;
