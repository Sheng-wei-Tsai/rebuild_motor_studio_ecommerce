export type CaseCategory =
  | "honda-ct125-brake"
  | "gsr-frame"
  | "vespa-gts300"
  | "carburetor"
  | "valve";

export type Case = {
  id: string;
  title: string;
  category: CaseCategory;
  date: string;
  excerpt: string;
  description: string;
  images: string[];
  /** One line per image, saying only what it shows. */
  steps?: string[];
  /** Shown large on /cases, in the order the job went. No readable plates. */
  featured: string[];
  relatedServiceId?: string;
};

export const cases: Case[] = [
  {
    id: "honda-ct125-brake-fluid",
    title: "Honda CT125 煞車油更換",
    category: "honda-ct125-brake",
    date: "2026-01-08",
    excerpt: "CT125 前後煞車系統煞車油全更換，確保制動效能穩定。",
    description:
      "Honda CT125 前後煞車油完整更換作業。煞車油屬於吸濕性液體，隨時間吸收空氣中水分後沸點降低，長期未換會在高溫時產生氣泡影響制動效能。建議每兩年或 2 萬公里更換，可維持煞車系統穩定性與安全性。",
    images: [
      "/cases/honda-ct125-brake-fluid/01.jpg",
      "/cases/honda-ct125-brake-fluid/02.jpg",
      "/cases/honda-ct125-brake-fluid/03.jpg",
      "/cases/honda-ct125-brake-fluid/04.jpg",
    ],
    featured: ["01", "02", "04"].map((n) => `/cases/honda-ct125-brake-fluid/${n}.jpg`),
    relatedServiceId: "repair",
  },
  {
    id: "gsr-frame-restoration",
    title: "GSR 車架修復",
    category: "gsr-frame",
    date: "2024-03-06",
    excerpt: "Würth 鏽轉化劑將鐵鏽轉化為磷酸鐵，阻斷腐蝕後塗布防鏽底漆。",
    description:
      "GSR 車架出現鐵鏽，使用 Würth 鏽轉化劑進行化學處理。活性鐵鏽（Fe₂O₃）轉化為穩定磷酸鐵，形成保護層阻止腐蝕繼續蔓延。處理完成後塗布防鏽底漆，確保結構完整性與外觀。",
    images: [
      "/cases/gsr-frame-restoration/01.jpg",
      "/cases/gsr-frame-restoration/02.jpg",
      "/cases/gsr-frame-restoration/03.jpg",
    ],
    featured: ["03", "01", "02"].map((n) => `/cases/gsr-frame-restoration/${n}.jpg`),
    relatedServiceId: "vespa-specialist",
  },
  {
    id: "vespa-gts300-major-service",
    title: "偉士牌 GTS300 大保養",
    category: "vespa-gts300",
    date: "2023-11-14",
    excerpt: "18 道工序完整大保養：冷卻液、機油濾芯、空濾、傳動、煞車油全換。",
    description:
      "Vespa GTS300 完整大保養作業，含：冷卻液排放補充、機油濾芯更換、空氣濾清器更換、傳動系統保養（普利珠、傳動皮帶、滾輪組檢查與更換）、前後煞車油更換。全程使用 Würth 認證耗材，作業後完整路試確認各系統正常運作。",
    images: [
      "/cases/vespa-gts300-major-service/01.jpg",
      "/cases/vespa-gts300-major-service/02.jpg",
      "/cases/vespa-gts300-major-service/03.jpg",
      "/cases/vespa-gts300-major-service/04.jpg",
      "/cases/vespa-gts300-major-service/05.jpg",
      "/cases/vespa-gts300-major-service/06.jpg",
      "/cases/vespa-gts300-major-service/07.jpg",
      "/cases/vespa-gts300-major-service/08.jpg",
      "/cases/vespa-gts300-major-service/09.jpg",
      "/cases/vespa-gts300-major-service/10.jpg",
      "/cases/vespa-gts300-major-service/11.jpg",
      "/cases/vespa-gts300-major-service/12.jpg",
      "/cases/vespa-gts300-major-service/13.jpg",
      "/cases/vespa-gts300-major-service/15.jpg",
      "/cases/vespa-gts300-major-service/16.jpg",
      "/cases/vespa-gts300-major-service/17.jpg",
      "/cases/vespa-gts300-major-service/18.jpg",
    ],
    steps: [
      "上升降台，先排出冷卻液",
      "舊的冷卻液流進接盤",
      "補充 Würth 冷卻液",
      "用 Snap-on 工具接上軟管抽取",
      "更換機油濾芯",
      "空氣濾清器：拆下的與要換上的",
      "準備換上的傳動皮帶與空氣濾清器",
      "普利盤與普利珠逐一檢查",
      "拆開傳動箱，露出前後軸",
      "傳動箱裡的惰輪",
      "傳動箱後段",
      "拆下的零件依序排在升降台上",
      "檢測煞車油，紅燈亮起",
      "再測一次，只亮綠燈",
      "另一個油壺也同樣檢測",
      "換上 Würth DOT 4 煞車油",
      "作業完成",
    ],
    featured: ["04", "08", "10"].map((n) => `/cases/vespa-gts300-major-service/${n}.jpg`),
    relatedServiceId: "vespa-specialist",
  },
  {
    id: "carburetor-maintenance",
    title: "化油器保養",
    category: "carburetor",
    date: "2023-11-14",
    excerpt: "閒置五年舊車化油器全拆清洗，更換油嘴與浮筒針，恢復正常怠速。",
    description:
      "車主閒置五年的機車送廠保養。長期停放導致化油器油道堵塞、浮筒室積碳、油針磨耗。完整拆解後超音波清洗，更換油嘴、浮筒針，重新調整混合比，恢復正常怠速與加速反應。",
    images: [
      "/cases/carburetor-maintenance/01.jpg",
      "/cases/carburetor-maintenance/02.jpg",
      "/cases/carburetor-maintenance/03.jpg",
      "/cases/carburetor-maintenance/04.jpg",
      "/cases/carburetor-maintenance/05.jpg",
      "/cases/carburetor-maintenance/06.jpg",
      "/cases/carburetor-maintenance/07.jpg",
      "/cases/carburetor-maintenance/09.jpg",
      "/cases/carburetor-maintenance/10.jpg",
    ],
    featured: ["02", "04", "10"].map((n) => `/cases/carburetor-maintenance/${n}.jpg`),
    relatedServiceId: "repair",
  },
  {
    id: "valve-replacement",
    title: "汽門更新紀錄",
    category: "valve",
    date: "2023-11-07",
    excerpt: "長期高速僅用礦物油導致汽門早期磨耗，更換汽門組並研磨座面。",
    description:
      "車主習慣長距離、高負載、高速騎乘，長期只更換便宜礦物油，導致汽門與座面早期磨耗。拆除缸頭，更換進排氣汽門組，研磨汽門座面確保氣密，更換汽門油封，重新組裝並調整汽門間隙至標準值，建議改用合成機油。",
    images: [
      // 01.jpg is left out: its mosaic does not hide the plate.
      "/cases/valve-replacement/02.jpg",
      "/cases/valve-replacement/03.jpg",
    ],
    featured: ["02", "03"].map((n) => `/cases/valve-replacement/${n}.jpg`),
    relatedServiceId: "repair",
  },
];
