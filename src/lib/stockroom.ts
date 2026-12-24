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

/** A tyre on the rack. "size" is what its drawn paper label says; every one of them is a size the maker publishes or prints. */
export type Tyre = {
  id: string;
  brand: string;
  name: string;
  /** What the maker, its distributor or the seller calls it, nothing more. */
  kind: string;
  size: string;
  /** The words on the label that are not in the size. */
  words: { mark: string; says: string }[];
  /** Said beside the tyre where the label could not be checked against a photograph of the same one. */
  drawnAfter?: string;
  sources: Source[];
};
export type Source = readonly [name: string, url: string];
export type TyreBay = { id: "street" | "track" | "factory"; title: string; tyres: Tyre[] };

const src = {
  m6237: ["正新官網 M6237", "https://www.cst.com.tw/products_detail.php?uID=7&cID=18&Key=208"],
  gogoro: ["Gogoro 商店", "https://shop.gogoro.com/products/110-60-12-maxxis-m6237-%E5%8D%8A%E7%86%B1%E7%86%94%E8%83%8E-%E5%BE%8C"],
  sc2: ["Bridgestone SC2", "https://www.bridgestone.com/products/motorcycle_tires/products/detail/pr143"],
  kosan: ["高昇 SC2", "https://www.kosan.com.tw/product_cg225451.html"],
  shift: ["Michelin Power Shift", "https://www.michelin.co.uk/motorbike/tyres/michelin-power-shift"],
  shiftNews: ["Michelin Power Shift 新聞稿", "https://news.michelin.co.uk/articles/motorcycle-feeling-on-your-maxi-scooter-the-new-michelin-power-shift"],
  v02: ["Bridgestone V02", "https://www.bridgestone.com/products/motorcycle_tires/products/detail/pr150"],
  slick: ["Michelin Power Slick 2", "https://www.michelin.co.uk/motorbike/tyres/michelin-power-slick-2"],
  r11: ["高昇 賽道胎說明", "https://www.kosan.com.tw/product_cg224167.html"],
  sizes: ["正新輪胎規格說明", "https://www.cst.com.tw/service_detail.php?Key=2"],
  speeds: ["正新速度代號表", "https://www.cst.com.tw/service_detail.php?Key=3"],
  loads: ["Michelin 荷重代號", "https://www.michelin.co.uk/auto/advice/tyre-basics/tyre-load-rating-speed-rating"],
  arrows: ["Continental 旋轉箭頭", "https://www.continental-tires.com/tire-knowledge/motorcycle-tires-faqs/"],
} satisfies Record<string, Source>;

export const tyreBays: TyreBay[] = [
  {
    id: "street", title: "半熱熔與街道性能胎",
    tyres: [
      {
        id: "m6237", brand: "MAXXIS 瑪吉斯", name: "M6237", kind: "半熱熔胎", size: "110/60-12 49L TL",
        words: [{ mark: "SPORT", says: "標籤上的產品類別。正新官網把它列在通勤胎，用雙膠料：直線顧耐磨，過彎顧抓地。" }],
        sources: [src.m6237, src.gogoro],
      },
      {
        id: "sc2", brand: "Bridgestone 普利司通", name: "BATTLAX SCOOTER SC2", kind: "速克達性能胎", size: "160/60R15M/C 67H",
        words: [{ mark: "REAR", says: "這條裝後輪。" }, { mark: "TUBELESS", says: "免用內胎。" }],
        sources: [src.sc2, src.kosan],
      },
      {
        id: "power-shift", brand: "Michelin 米其林", name: "Power Shift", kind: "街道運動胎", size: "160/60 R 15 M/C 67H TL",
        words: [{ mark: "≤210 km/h", says: "速度代號 H 的意思，標籤直接寫出來。" }],
        sources: [src.shiftNews, src.shift],
      },
    ],
  },
  {
    id: "track", title: "全熱熔與賽道光頭胎",
    tyres: [
      {
        id: "ma-r1", brand: "MAXXIS 瑪吉斯", name: "MA-R1", kind: "全熱熔胎", size: "140/70-13",
        words: [{ mark: "R1", says: "胎名 MA-R1。這張標籤的正面只有胎名和尺寸，荷重和速度代號要看胎側。" }],
        sources: [],
      },
      {
        id: "v02", brand: "Bridgestone 普利司通", name: "RACING BATTLAX V02", kind: "賽道用光頭胎", size: "200/655R17",
        words: [{ mark: "SOF", says: "軟質膠料。V02 還有別種軟硬，買的時候要看這一格。" }, { mark: "REAR", says: "這條裝後輪。" }],
        sources: [src.v02],
      },
      {
        id: "power-slick-2", brand: "Michelin 米其林", name: "Power Slick 2", kind: "賽道用光頭胎", size: "200/55 ZR 17",
        words: [{ mark: "NHS", says: "NOT FOR HIGHWAY SERVICE，不能騎上一般道路。" }],
        drawnAfter: "這款的標籤沒有找到實拍照片，照米其林另一款賽道光頭胎的標籤畫。",
        sources: [src.slick],
      },
    ],
  },
  {
    id: "factory", title: "原廠輪胎",
    tyres: [
      {
        id: "c922", brand: "CHENG SHIN 正新", name: "C922", kind: "山葉 JOG、Limi、RS NEO 手冊列的胎", size: "90/90-10 50J TL",
        words: [], sources: [["山葉 JOG 手冊", "https://www.yamaha-motor.com.tw/assets/images/motor/JOG-2026/BCB-F8199-T2.pdf#page=62"]],
      },
      {
        id: "k6010", brand: "KENDA 建大", name: "K6010B", kind: "山葉 Vinoora 手冊列的胎", size: "90/90-10 50J TL",
        words: [],
        drawnAfter: "K6010B 的標籤沒有找到實拍照片，照建大 K6010A 的標籤畫。",
        sources: [["山葉 Vinoora 手冊", "https://www.yamaha-motor.com.tw/assets/images/motor/Vinoora-2025/BCC-F8199-T7.pdf#page=64"]],
      },
      {
        id: "ma-r1n", brand: "MAXXIS 瑪吉斯", name: "MA-R1N", kind: "山葉 CYGNUS、FORCE、AUGUR 手冊列的胎", size: "110/70-12 47L TL",
        words: [], sources: [["山葉 CYGNUS XR 手冊", "https://www.yamaha-motor.com.tw/assets/images/motor/CYGNUS_XR/DR3-F8199-T0.pdf#page=75"]],
      },
    ],
  },
];
export const tyres = tyreBays.flatMap((b) => b.tyres);

/** Only the loads and speeds that a page listed in labelSources states. */
const loads: Record<string, number> = { 49: 185, 78: 425 };
const speeds: Record<string, number> = { J: 100, L: 120, H: 210 };

/** A label's size, taken apart in the order it is printed. */
export function readLabel({ size, words }: Tyre): { mark: string; says: string }[] {
  const m = /^(\d+)\/(\d+) ?(-|ZR|R) ?(\d+)(?: ?M\/C)?(?: (\d+)([A-Z]))?( TL)?$/.exec(size);
  if (!m) throw new Error(`not a tyre size: ${size}`);
  const [, width, ratio, build, rim, load, speed, tubeless] = m;
  const parts = [
    { mark: width, says: `胎寬 ${width} 公釐。` },
    Number(ratio) > 200
      ? { mark: `/${ratio}`, says: `輪胎外徑 ${ratio} 公釐。賽道胎這一格寫外徑，不寫高寬比。` }
      : { mark: `/${ratio}`, says: `胎的高度是寬度的 ${ratio}%。` },
    { mark: build, says: { "-": "斜交胎的寫法。輻射胎這裡會寫 R。", R: "輻射胎。", ZR: "輻射胎，速度等級在 240 km/h 以上。" }[build]! },
    { mark: rim, says: `裝 ${rim} 吋的輪框。` },
  ];
  if (load) parts.push({ mark: load, says: loads[load] ? `荷重代號，${load} 是 ${loads[load]} 公斤。` : "荷重代號，數字愈大，能載的重量愈重。" });
  if (speed) parts.push({ mark: speed, says: `速度代號，${speed} 是最高 ${speeds[speed]} km/h。` });
  if (tubeless) parts.push({ mark: "TL", says: "免用內胎。" });
  return [...parts, ...words];
}
export const labelSources: Source[] = [src.sizes, src.speeds, src.loads, src.arrows];

/** Every line rests on a page of the maker or its distributor that was read in full. */
export const tyreConditions: { id: string; name: string; street: string; track: string; sources: Source[] }[] = [
  {
    id: "use", name: "平常騎",
    street: "米其林替 Power Shift 寫的用途，是每天通勤，也包括出遊。",
    track: "V02 和 Power Slick 2 只能在賽道用。乾地賽車胎剛起步、還沒到適當溫度時，抓地不夠，磨得也快。",
    sources: [src.shiftNews, src.v02, src.slick, src.r11],
  },
  {
    id: "wet", name: "下雨、路面濕",
    street: "靠溝紋排水。Power Shift 的細溝會隨著磨耗變寬，讓水繼續排得掉。",
    track: "光頭胎沒有排水的溝。高昇標明 V02 是乾地用。",
    sources: [src.shift, src.r11],
  },
  {
    id: "wear", name: "耐不耐磨",
    street: "M6237 和 Power Shift 後胎都用兩種膠：直線時顧耐磨，過彎時顧抓地。",
    track: "V02 的軟質膠顧過彎抓地，另有一種搭配中等硬度的膠，比較耐磨。",
    sources: [src.m6237, src.shiftNews, src.v02],
  },
];

/** The tyres in the owner's manual. The maker is given only where the manual itself names one. */
export type Fitment = { model: string; code?: string; front: string; rear: string; tyre?: string; url: string };
/** The factory tyre on the rack, if the manual names one of the three. */
export const drawnFor = (bike: Fitment) => tyreBays[2].tyres.find((t) => bike.tyre && new RegExp(` ${t.name}Y?$`).test(bike.tyre));

export const fitments: { brand: StockShelf["brand"]; zh: string; bikes: Fitment[] }[] = [
  {
    brand: "SYM", zh: "三陽",
    bikes: [
      { model: "JET SL", code: "FK12WD", front: "110/70-12", rear: "120/70-12", url: "https://tw.sym-global.com/storage/system/product/125cc-150cc/jetsl/2025Data/1140701-JETSL-manual.pdf#page=22" },
      { model: "JET SL", code: "FKB12T2", front: "110/70-12", rear: "120/70-12", url: "https://tw.sym-global.com/storage/system/product/125cc-150cc/jetsl/2026Data/1150729-JET125-manual.pdf#page=22" },
      { model: "JET SL+", code: "FKB16T3、FKB16T4", front: "110/70-12", rear: "120/70-12", url: "https://tw.sym-global.com/storage/system/product/150cc-250cc/JET158/2026Data/1150910-JET158-manual.pdf#page=22" },
      { model: "JET SL+", code: "FK16WB", front: "110/70-12", rear: "120/70-12", url: "https://tw.sym-global.com/storage/system/product/150cc-250cc/JET158/2025Data/1140701-SL158-manual.pdf#page=22" },
      { model: "JET SR", code: "FK12W1、FK12W2", front: "110/70-12", rear: "120/70-12", url: "https://tw.sym-global.com/storage/system/product/125cc-150cc/jetsr/1140311-JERSR-manual.pdf#page=33" },
      { model: "KRNBT", code: "KR12W3", front: "110/70-12", rear: "120/70-12", url: "https://tw.sym-global.com/storage/system/product/125cc-150cc/KRN/2026Data/ZRSG/1151105-KRN-manual.pdf#page=35" },
      { model: "Fiddle DX", code: "FAE16T2", front: "110/70-12", rear: "120/70-12", url: "https://tw.sym-global.com/storage/system/product/150cc-250cc/fiddle-dx/2026Data/1150901-FDDX-manual.pdf#page=20" },
      { model: "Fiddle 125", code: "FAE12D2、FAE12B2", front: "110/70-12", rear: "120/70-12", url: "https://tw.sym-global.com/storage/system/product/125cc-150cc/Fiddle125/2026Data/1150819-FD125-manual.pdf#page=20" },
      { model: "MMBCU", code: "TDA16T6", front: "120/70-13", rear: "130/70-13", url: "https://tw.sym-global.com/storage/system/product/150cc-250cc/MMBCU/2026Data/1150309-MMB-manual.pdf#page=22" },
      { model: "新 DRG（DRGBT）", code: "TBB16T6、TBB16T7、TBB16T9", front: "120/70-13", rear: "130/70-13", url: "https://tw.sym-global.com/storage/system/product/150cc-250cc/DRG2/2026-Data/1150819-DRG-manualv1.pdf#page=23" },
      { model: "4MICA 125", code: "AL12W6、AL12W7", front: "100/90-10", rear: "100/90-10", url: "https://tw.sym-global.com/storage/system/product/4mica/2026Data/ZRSG/1015-4mica125ZRSG-manual.pdf#page=34" },
      { model: "4MICA 150", code: "AL15W4、AL15W8", front: "100/90-10", rear: "100/90-10", url: "https://tw.sym-global.com/storage/system/product/4mica/2026Data/ZRSG/1015-4mica150-manual.pdf#page=36" },
      { model: "Fiddle LT", code: "FM11W9、FM11WA", front: "90/90-10", rear: "90/90-10", url: "https://tw.sym-global.com/storage/system/product/100cc-125cc/fiddle-lt/2025Data/1140210-FDLT-manual.pdf#page=21" },
      { model: "Woo 115", code: "HJ11U3", front: "90/90-10", rear: "90/90-10", url: "https://tw.sym-global.com/storage/system/product/100cc-125cc/woo115/2024Data/1131219-woo-manual.pdf#page=32" },
      { model: "野狼", code: "PA12MB", front: "2.75-18", rear: "3.00-17", url: "https://tw.sym-global.com/storage/system/product/125cc-150cc/wolf/1131217-wolf-manual.pdf#page=34" },
      { model: "野狼傳奇", code: "PA12MA", front: "2.75-18", rear: "3.00-17", url: "https://tw.sym-global.com/storage/system/product/125cc-150cc/wolf/1131217-wolf-manual.pdf#page=34" },
      { model: "MAXSYM TL 508", code: "TL50W1", front: "120/70R15", rear: "160/60R15", url: "https://tw.sym-global.com/storage/system/product/over250/maxsymTL508/1131219-maxsymTL-manual.pdf#page=21" },
      { model: "TTLBT", code: "TTA50T1", front: "120/70R15", rear: "160/60R15", url: "https://tw.sym-global.com/storage/system/product/over250/TTLBT/1150715-TTL-manual.pdf#page=35" },
      { model: "MAXSYM GT", code: "LZ40W2", front: "120/70R15", rear: "160/60R14", url: "https://tw.sym-global.com/storage/system/product/over250/MaxsymGT/1131219-maxsymGT-manual.pdf#page=21" },
      { model: "CRUiSYM", code: "LV30W4", front: "120/70-14", rear: "140/60-13", url: "https://tw.sym-global.com/storage/system/product/over250/2026-cruisym/1141210-cruisym-manual.pdf#page=41" },
      { model: "ADXTG", code: "LUA40T1", front: "120/70-15", rear: "150/70-14", url: "https://tw.sym-global.com/storage/system/product/over250/ADXTG/1141009-ADX-manual.pdf#page=21" },
    ],
  },
  {
    brand: "KYMCO", zh: "光陽",
    bikes: [
      { model: "K1 125", code: "SZ25BA、SZ25BB、SZ25BC", front: "100/90-10", rear: "100/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a9/392/6895a9392d856186015854.pdf#page=53" },
      { model: "新K1 125 特仕版", front: "100/90-10", rear: "100/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/693/f67/7c6/693f677c615d8384895079.pdf#page=51" },
      { model: "新K1 150 特仕版", code: "SJ30LB", front: "100/90-10", rear: "100/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/693/f68/027/693f68027242c302023467.pdf#page=52" },
      { model: "K1E 125", code: "SZ25BE、SZ25BF", front: "100/90-10", rear: "100/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/6aa/0c9/396/6aa0c9396148c360295415.pdf#page=53" },
      { model: "新豪邁 特仕版", code: "SZ25AK、SZ25AL", front: "100/90-10", rear: "100/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a4/1c2/6895a41c2805a154987760.pdf#page=53" },
      { model: "Yogurt優格125", front: "100/90-10", rear: "100/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a8/e2d/6895a8e2dfc25460925240.pdf#page=57" },
      { model: "大地名流2.0", code: "SJ25TU、SJ25TV", front: "100/90-10", rear: "100/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a3/e0b/6895a3e0b2600037945336.pdf#page=53" },
      { model: "金牌 125", code: "SJ25C", front: "100/90-10", rear: "100/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/64f/694/f54/64f694f545a98071699939.pdf#page=67" },
      { model: "大樂125（2026）", front: "90/90-12", rear: "100/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/6a0/d1e/0c0/6a0d1e0c048cf086614882.pdf#page=57" },
      { model: "大樂150（2026）", front: "90/90-12", rear: "100/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/6a0/d1e/8b9/6a0d1e8b9b040086113455.pdf#page=58" },
      { model: "NICE LED 115", code: "SN23AC", front: "90/90-10", rear: "90/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a1/e4d/6895a1e4dccdf115310166.pdf#page=41" },
      { model: "MANY LED 125", code: "SE24A、SE24CH", front: "90/90-10", rear: "90/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a6/5f9/6895a65f993f6484937361.pdf#page=54" },
      { model: "MANY 125（七期）", code: "SE24CG、SE24CH", front: "90/90-10", rear: "90/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a7/b11/6895a7b1183cf081210910.pdf#page=47" },
      { model: "iMany", code: "SE22BT、SE22BU", front: "90/90-10", rear: "90/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a2/c5a/6895a2c5a0346986591424.pdf#page=51" },
      { model: "Genie", front: "90/90-10", rear: "90/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/68a/d2c/06e/68ad2c06e3bef092249924.pdf#page=49" },
      { model: "Laddi 115", code: "SA23BA", front: "90/90-10", rear: "90/90-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/6a1/d43/e82/6a1d43e826fcb364772123.pdf#page=44" },
      { model: "VJR 125 4V 系列（七期）", code: "SE24DC、SE24DD", front: "90/90-10", rear: "100/80-10", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5ab/918/6895ab918bae2889784378.pdf#page=50" },
      { model: "RTS 125", front: "110/70-12", rear: "120/70-12", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a8/77b/6895a877b8dcd377119107.pdf#page=65" },
      { model: "RTS R 125", front: "110/70-12", rear: "120/70-12", url: "https://www.kymco.com.tw/storage/app/uploads/public/6a3/c75/4bc/6a3c754bce5bd564591336.pdf#page=65" },
      { model: "RTS 135", code: "SU27AA、SU27AB", front: "110/70-12", rear: "120/70-12", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a5/153/6895a5153afbc065756732.pdf#page=76" },
      { model: "RTS R 135", front: "110/70-12", rear: "120/70-12", url: "https://www.kymco.com.tw/storage/app/uploads/public/6a3/c77/076/6a3c770768488738273956.pdf#page=70" },
      { model: "RTS R 165", front: "110/70-12", rear: "120/70-12", url: "https://www.kymco.com.tw/storage/app/uploads/public/689/5a5/6ea/6895a56eac20f163230609.pdf#page=74" },
      { model: "RTS R 165 2026", front: "110/70-12", rear: "120/70-12", url: "https://www.kymco.com.tw/storage/app/uploads/public/6a1/e7a/b1e/6a1e7ab1e0f5d298556497.pdf#page=74" },
      { model: "KRV MOTO 180", front: "110/70-13", rear: "130/70-13", url: "https://www.kymco.com.tw/storage/app/uploads/public/68a/66f/c10/68a66fc10bbf5769504709.pdf#page=63" },
      { model: "KRV NERO 180", front: "110/70-13", rear: "130/70-13", url: "https://www.kymco.com.tw/storage/app/uploads/public/68a/674/a89/68a674a895500258010278.pdf#page=63" },
      { model: "G7", front: "110/70-13", rear: "130/70-13", url: "https://www.kymco.com.tw/storage/app/uploads/public/6a0/d19/2e0/6a0d192e0624b150400917.pdf#page=61" },
      { model: "X TOWN ST", code: "SK50GB", front: "120/70-13", rear: "140/70-13", url: "https://www.kymco.com.tw/storage/app/uploads/public/6ae/d22/921/6aed229216b52741630727.pdf#page=74" },
    ],
  },
  {
    brand: "YAMAHA", zh: "山葉",
    bikes: [
      { model: "JOG", front: "90/90-10 50J", rear: "90/90-10 50J", tyre: "正新 CHENG SHIN C922Y", url: "https://www.yamaha-motor.com.tw/assets/images/motor/JOG-2026/BCB-F8199-T2.pdf#page=62" },
      { model: "Limi Standard", code: "LSC125M", front: "90/90-10 50J", rear: "90/90-10 50J", tyre: "正新 CHENG SHIN C922Y", url: "https://www.yamaha-motor.com.tw/assets/images/motor/Limi-2025/BKC-F8199-T5.pdf#page=64" },
      { model: "Limi DELUXE", code: "LSC125MA", front: "90/90-10 50J", rear: "90/90-10 50J", tyre: "正新 CHENG SHIN C922Y", url: "https://www.yamaha-motor.com.tw/assets/images/motor/Limi-2025/BKC-F8199-T4.pdf#page=72" },
      { model: "RS NEO", code: "LSR125MA", front: "90/90-10 50J", rear: "90/90-10 50J", tyre: "正新 CHENG SHIN C922Y", url: "https://www.yamaha-motor.com.tw/assets/images/motor/RSNeo-2026/BKB-F8199-T3.pdf#page=66" },
      { model: "Vinoora Standard", code: "LSF125C", front: "90/90-10 50J", rear: "90/90-10 50J", tyre: "建大 KENDA K6010B", url: "https://www.yamaha-motor.com.tw/assets/images/motor/Vinoora-2025/BCC-F8199-T7.pdf#page=64" },
      { model: "Vinoora Smart Key", code: "LSF125B、LSF125YB", front: "90/90-10 50J", rear: "90/90-10 50J", tyre: "建大 KENDA K6010B", url: "https://www.yamaha-motor.com.tw/assets/images/motor/Vinoora-2025/BCC-F8199-T6.pdf#page=75" },
      { model: "Vinoora M", code: "LSF125B、LSF125YB", front: "90/90-10 50J", rear: "90/90-10 50J", tyre: "建大 KENDA K6010B", url: "https://www.yamaha-motor.com.tw/assets/images/motor/Vinoora-2025/BCC-F8199-T8.pdf#page=75" },
      { model: "AXIS Z（碟煞）", code: "LTS125CE、LTS125CF", front: "100/90-10 56J", rear: "100/90-10 56J", tyre: "瑪吉斯 MAXXIS M6219T（前）、M6220Y（後）", url: "https://www.yamaha-motor.com.tw/assets/images/motor/axis-z-2025/BCV-F8199-T6.pdf#page=61" },
      { model: "AXIS Zii（鼓煞）", code: "LTS125CE、LTS125CF", front: "100/90-10 56J", rear: "100/90-10 56J", tyre: "瑪吉斯 MAXXIS M6219T（前）、M6220Y（後）", url: "https://www.yamaha-motor.com.tw/assets/images/motor/axis-z-2025/BCV-F8199-T7.pdf#page=61" },
      { model: "CYGNUS X UBS", code: "GQR125CB", front: "110/70-12 47L", rear: "130/70-12 56L", tyre: "瑪吉斯 MAXXIS MA-R1N", url: "https://www.yamaha-motor.com.tw/assets/images/motor/CYGNUS_X/DL8-F8199-T1.pdf#page=71" },
      { model: "CYGNUS X ABS", code: "GQR125AB", front: "110/70-12 47L", rear: "130/70-12 56L", tyre: "瑪吉斯 MAXXIS MA-R1N", url: "https://www.yamaha-motor.com.tw/assets/images/motor/CYGNUS_X/DL8-F8199-T0.pdf#page=78" },
      { model: "CYGNUS XR", code: "GQR155", front: "110/70-12 47L", rear: "130/70-12 56L", tyre: "瑪吉斯 MAXXIS MA-R1N", url: "https://www.yamaha-motor.com.tw/assets/images/motor/CYGNUS_XR/DR3-F8199-T0.pdf#page=75" },
      { model: "CYGNUS XR DX", code: "GQR155D", front: "110/70-12 47L", rear: "130/70-12 56L", tyre: "瑪吉斯 MAXXIS MA-R1N", url: "https://www.yamaha-motor.com.tw/assets/images/motor/CYGNUS_XR/DR3-F8199-T1.pdf#page=90" },
      { model: "FORCE 2.0", code: "GQZ155C", front: "120/70-13 53P", rear: "130/70-13 57P", tyre: "瑪吉斯 MAXXIS MA-R1N", url: "https://www.yamaha-motor.com.tw/assets/images/motor/force20/BFV-F8199-T1.pdf#page=68" },
      { model: "AUGUR", code: "GQV155", front: "120/70-13 53P", rear: "130/70-13 57P", tyre: "瑪吉斯 MAXXIS MA-R1N", url: "https://www.yamaha-motor.com.tw/assets/images/motor/AUGUR/BLC-F8199-T0.pdf#page=87" },
      { model: "BW'S", code: "GQX125B", front: "120/70-12 51L", rear: "130/70-12 56L", tyre: "DURO HF903", url: "https://www.yamaha-motor.com.tw/assets/images/motor/BWS-2026/BBJ-F8199-T4.pdf#page=70" },
      { model: "XMAX 2025", code: "CZD300DB", front: "120/70-15 56P", rear: "140/70-14 62P", tyre: "DUNLOP SCOOTSMART", url: "https://www.yamaha-motor.com.tw/assets/images/motor/xmax-2026/D84-F8199-T0.pdf#page=98" },
      { model: "NMAX", code: "GPD155DA", front: "110/70-13 48P", rear: "130/70-13 63P", tyre: "DUNLOP SCOOTSMART L", url: "https://www.yamaha-motor.com.tw/assets/images/motor/NMAX2025/BTC-F8199-T0.pdf#page=105" },
      { model: "TMAX 2026", code: "XP560、XP560D", front: "120/70R15 56H", rear: "160/60R15 67H", tyre: "普利司通 BRIDGESTONE BATTLAX", url: "https://www.yamaha-motor.com.tw/assets/images/motor/tmax-2026/BSV-28199-T0.pdf#page=117" },
      { model: "MT-03", code: "MTN320-A", front: "110/70R17 54H", rear: "140/70R17 66H", tyre: "DUNLOP GPR-300", url: "https://www.yamaha-motor.com.tw/assets/images/motor/mt03-2025/BRG-F8199-T0.pdf#page=87" },
      { model: "YZF-R3", code: "YZF320-A", front: "110/70R17 54H", rear: "140/70R17 66H", tyre: "DUNLOP GPR-300", url: "https://www.yamaha-motor.com.tw/assets/images/motor/YZF-R3-2026/BRA-F8199-T0.pdf#page=81" },
    ],
  },
  {
    brand: "SUZUKI", zh: "台鈴",
    bikes: [
      { model: "SUI 125", code: "UQ125", front: "100/90-10 56M", rear: "100/90-10 56M", url: "https://www.suzukimotor.com.tw/images/download/manual/manual_sui-125.pdf#page=57" },
      { model: "NEX 125", code: "UT125XZ", front: "100/90-10 56M", rear: "100/90-10 56M", url: "https://www.suzukimotor.com.tw/images/download/manual/manual_newnex125.pdf#page=57" },
      { model: "Saluto", code: "UC125", front: "100/90-10 56M", rear: "100/90-10 56M", url: "https://www.suzukimotor.com.tw/images/download/manual/manual_saluto.pdf#page=57" },
      { model: "Swish125", code: "UG125", front: "100/90-10 56M", rear: "100/90-10 56M", url: "https://www.suzukimotor.com.tw/images/download/manual/manual_swish125.pdf#page=63" },
      { model: "ADDRESS 110", front: "80/90-14 40P", rear: "90/90-14 46P", tyre: "IRC SS-530F（前）、SS-530R（後）", url: "https://www.suzukimotor.com.tw/images/download/manual/manual_address110.pdf#page=103" },
    ],
  },
];
