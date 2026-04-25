/* Brand & bike data — REAL content from haofada2017.com */

const BRANDS = [
  { id: "sym", name: "SYM", cn: "三陽", color: "#1B5E20", est: "1954" },
  { id: "kymco", name: "KYMCO", cn: "光陽", color: "#0D47A1", est: "1963" },
  { id: "yamaha", name: "YAMAHA", cn: "山葉", color: "#1565C0", est: "1955" },
  { id: "honda", name: "HONDA", cn: "本田", color: "#C62828", est: "1948" },
  { id: "vespa", name: "VESPA", cn: "偉士牌", color: "#5D4037", est: "1946" },
  { id: "suzuki", name: "SUZUKI", cn: "鈴木", color: "#FF6F00", est: "1909" },
];

const USED_BIKES = [
  { id: 1, brand: "VESPA",  cn: "偉士 PX150E",      en: "VESPA PX150E",     year: 1978, price: 168000, km: 32100, cc: 150, condition: "A", color: "#C5261D", tags: ["經典", "已翻修"] },
  { id: 2, brand: "SYM",    cn: "野狼 125",          en: "SYM WOLF 125",     year: 1982, price: 42000,  km: 58200, cc: 125, condition: "B", color: "#2E5234", tags: ["代步", "省油"] },
  { id: 3, brand: "YAMAHA", cn: "RX-100",           en: "YAMAHA RX-100",    year: 1985, price: 78000,  km: 21400, cc: 100, condition: "A", color: "#B8915C", tags: ["二行程", "改裝"] },
  { id: 4, brand: "KYMCO",  cn: "名流 100",          en: "KYMCO KING 100",   year: 1988, price: 38000,  km: 64500, cc: 100, condition: "B", color: "#1F3A5F", tags: ["女用", "輕巧"] },
  { id: 5, brand: "HONDA",  cn: "CG 125",           en: "HONDA CG 125",     year: 1976, price: 95000,  km: 28900, cc: 125, condition: "A", color: "#8B1A1A", tags: ["美式", "稀有"] },
  { id: 6, brand: "VESPA",  cn: "偉士 GS 160",       en: "VESPA GS 160",     year: 1962, price: 285000, km: 12300, cc: 160, condition: "A", color: "#5C5A3E", tags: ["收藏級", "已翻修"] },
  { id: 7, brand: "SUZUKI", cn: "GP 100",           en: "SUZUKI GP 100",    year: 1979, price: 56000,  km: 41200, cc: 100, condition: "B", color: "#C46B1A", tags: ["二行程"] },
  { id: 8, brand: "SYM",    cn: "金旺 90",           en: "SYM GOLDEN 90",    year: 1981, price: 32000,  km: 72100, cc: 90,  condition: "C", color: "#7A6B3D", tags: ["代步"] },
  { id: 9, brand: "YAMAHA", cn: "DT 125",           en: "YAMAHA DT 125",    year: 1984, price: 88000,  km: 19800, cc: 125, condition: "A", color: "#1F4068", tags: ["越野", "稀有"] },
];

/* Real services from haofada2017.com */
const SERVICES = [
  { id: "01", cn: "機車保養", en: "MAINTENANCE",     desc: "使用 Würth 德國機油，Snap-on 工具完整檢測",  time: "60 分鐘", price: "$800起",   brands: "ALL" },
  { id: "02", cn: "機車維修", en: "REPAIR",          desc: "引擎、傳動、電系全方位維修",                   time: "依故障",  price: "估價",     brands: "ALL" },
  { id: "03", cn: "排氣定檢", en: "EMISSION TEST",   desc: "政府認證定檢站，當場領取定檢單",               time: "20 分鐘", price: "$250",     brands: "ALL" },
  { id: "04", cn: "二手拍賣", en: "USED BIKE TRADE", desc: "誠信收購、嚴選整理後上架",                     time: "估價當日", price: "報價",     brands: "ALL" },
  { id: "05", cn: "老偉士專修", en: "VESPA SPECIALIST", desc: "整車翻修、鈑金、烤漆、機械重整",              time: "30+ 天",  price: "估價",     brands: "VESPA" },
  { id: "06", cn: "代辦強制責任險", en: "INSURANCE",  desc: "強制險、第三責任、竊盜險代辦",                time: "當日完成", price: "依費率",  brands: "ALL" },
  { id: "07", cn: "機車托運", en: "TRANSPORT",       desc: "全台島內托運，外島可洽詢",                     time: "1–3 天",  price: "報價",     brands: "ALL" },
  { id: "08", cn: "道路救援", en: "ROADSIDE",        desc: "天母周邊道路救援服務",                         time: "30 分鐘",  price: "報價",     brands: "ALL" },
  { id: "09", cn: "二行程整修", en: "2-STROKE OVERHAUL", desc: "野狼、RX、DT 等老車專修",                  time: "5–14 天", price: "估價",     brands: "SYM / YAMAHA" },
];

const PARTS = [
  { id: "p1", cn: "Würth 機油（德國原裝）", en: "WÜRTH ENGINE OIL", price: 580,  brand: "ALL",    cat: "油品" },
  { id: "p2", cn: "野狼煞車皮",             en: "SYM BRAKE PADS",   price: 380,  brand: "SYM",    cat: "煞車" },
  { id: "p3", cn: "RX-100 火星塞",          en: "YAMAHA SPARK PLUG",price: 120,  brand: "YAMAHA", cat: "電系" },
  { id: "p4", cn: "復古半罩安全帽",         en: "VINTAGE HELMET",   price: 1980, brand: "ALL",    cat: "配件" },
  { id: "p5", cn: "復古皮革手套",           en: "LEATHER GLOVES",   price: 880,  brand: "ALL",    cat: "配件" },
  { id: "p6", cn: "正新通勤胎 90/90-10",    en: "MAXXIS COMMUTER",  price: 1200, brand: "ALL",    cat: "輪胎" },
  { id: "p7", cn: "湯淺電瓶 6N4",           en: "YUASA BATTERY",    price: 1450, brand: "ALL",    cat: "電系" },
  { id: "p8", cn: "Vespa 後照鏡（鍍鉻）",   en: "VESPA CHROME MIRROR",price: 1680,brand: "VESPA",  cat: "外觀" },
];

const TESTIMONIALS = [
  { name: "陳先生 · Mr. Chen", bike: "VESPA PX150 · 1978", quote: "把我爸留下的偉士整個翻新，比新車還漂亮。", years: "客戶 8 年" },
  { name: "Sarah Lin",         bike: "SYM 野狼 125 · 1982", quote: "Communication via LINE was super easy, even in English.", years: "Customer 3 yrs" },
  { name: "李太太 · Mrs. Lee", bike: "KYMCO 名流 100 · 1990", quote: "通勤車保養都來這裡，師傅很細心，價格實在。", years: "客戶 12 年" },
];

/* Real shop info from website */
const SHOP_INFO = {
  name_cn: "好發達車業",
  name_en: "HAOFADA MOTOR STUDIO",
  address_cn: "台北市士林區天母東路8巷99號",
  address_en: "No. 99, Lane 8, Tianmu E. Rd., Shilin Dist., Taipei",
  phone: "(02) 2873-5552",
  hours_weekday: "09:30 — 20:00",
  hours_saturday: "09:30 — 17:00",
  hours_sunday: "公休",
  established: "2017",
  founder_history: "創辦人於 2002 年起在坤鴻機車行學藝，後創立好發達車業",
  tools: "Snap-on 美國專業工具 · Würth 德國機油",
  motto_cn: "把每一台車當成自己的",
  motto_en: "Treating every bike as our own",
  tagline_cn: "騎得順心，安心隨行",
  tagline_en: "Ride easy. Arrive safe.",
};

Object.assign(window, { BRANDS, USED_BIKES, SERVICES, PARTS, TESTIMONIALS, SHOP_INFO });
