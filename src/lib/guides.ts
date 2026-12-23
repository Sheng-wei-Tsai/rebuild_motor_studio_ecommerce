// Tianmu / Shilin local guides.
//
// Rules:
//  * Part numbers are never typed into this file. They are read from
//    data/hfd-parts.csv at request time, restricted to the manufacturers'
//    own Taiwan sites (dealer/Webike rows are for internal use only, see
//    docs/parts-database-plan.md).
//  * No prices, no invented intervals: the owner's manual always wins.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { services } from "@/lib/data";
import type { JournalDraft } from "@/lib/journal/types";
import { AREAS_SERVED, buildLocalBusinessSchema } from "@/lib/seo";

export const GUIDE_CATEGORIES = ["在地服務", "車款保養", "專修與大保養"] as const;
export type GuideCategory = (typeof GUIDE_CATEGORIES)[number];

export type Faq = { q: string; a: string };
export type GuideSection = { heading: string; body?: string; list?: string[] };

export type Guide = {
  slug: string;
  category: GuideCategory;
  /** Short word shown on the index card. */
  badge: string;
  title: string;
  description: string;
  keywords: string[];
  serviceId: string;
  sections: GuideSection[];
  checklist: { when: string; what: string }[];
  faqs: Faq[];
  /** Selects catalog rows: by hfd-series.csv series and/or model name. */
  parts?: { brand: string; series: string[]; model?: RegExp; note?: string };
  /** Which /journal posts belong here (labels from the copywriter). */
  journal: { models: string[]; tags: string[] };
  sources?: { label: string; url: string }[];
};

const MANUAL_FIRST = "實際更換里程以該車型車主手冊的定期保養表為準，師傅會再依車況調整。";

export const GUIDES: Guide[] = [
  {
    slug: "tianmu-exhaust-inspection",
    category: "在地服務",
    badge: "排氣定檢",
    title: "天母機車排氣定檢｜5 分鐘檢驗、補助與預約須知",
    description:
      "天母、士林騎士的機車排氣定檢須知：哪些車要驗、什麼時候驗、檢驗前先看什麼、沒過怎麼辦，以及汰舊補助到哪裡查。好發達車業，天母東路8巷99號。",
    keywords: ["天母機車定檢", "士林機車排氣檢驗", "台北機車驗排氣", "天母驗車"],
    serviceId: "emission-test",
    sections: [
      {
        heading: "哪些機車要驗、什麼時候驗",
        body: "出廠滿 5 年的燃油機車，每年要做一次排氣定期檢驗。檢驗期間是行照上「發照月份」的前後一個月內，例如發照月份是 3 月，就在 2 月到 4 月之間完成。沒收到通知也一樣要驗，請直接看行照上的月份。",
      },
      {
        heading: "檢驗當天的流程",
        list: [
          "帶行照，把車騎到店裡。引擎在正常工作溫度下，量測比較準。",
          "師傅先看排氣管有沒有破洞或漏氣，再接上儀器量測。",
          "量測本身約 5 分鐘。加上等候與登錄，建議預留 20 分鐘。",
          "完成後提供定檢紀錄。",
        ],
      },
      {
        heading: "沒過，通常先查這幾項",
        body: "排氣數值偏高代表燃燒或進氣有狀況，先找原因再換零件，不要一開始就整組更換。",
        list: ["空氣濾清器是否髒污堵塞", "火星塞狀況與點火是否正常", "化油器混合比，或噴射車的感知器與噴油狀況", "排氣管接口是否漏氣", "機油是否過舊或過量"],
      },
      {
        heading: "汰舊換新補助怎麼查",
        body: "老車汰舊與換購電動機車的補助，金額、名額與截止日每年公告都不同，請以臺北市政府環境保護局的公告為準。決定報廢前先確認申請期限，避免錯過。",
      },
    ],
    checklist: [
      { when: "定檢前一週", what: "看行照發照月份，確認還在前後一個月內。" },
      { when: "出發前", what: "確認機油量正常、沒有故障燈、排氣管沒有異常聲音。" },
      { when: "騎到店裡", what: "一路騎來讓引擎達到工作溫度，不要冷車直接量。" },
      { when: "未通過時", what: "請師傅說明數值與可能原因，修復後再複驗。" },
    ],
    faqs: [
      { q: "機車排氣定檢多久驗一次？", a: "出廠滿 5 年的燃油機車每年一次，在行照發照月份的前後一個月內完成。" },
      { q: "沒收到定檢通知，還需要驗嗎？", a: "需要。通知只是提醒，是否該驗以行照上的發照月份為準。" },
      { q: "在天母驗排氣要多久？", a: "儀器量測約 5 分鐘，加上等候與登錄建議預留 20 分鐘。先預約可以減少等候。" },
      { q: "排氣檢驗沒過怎麼辦？", a: "先請師傅檢查空氣濾清器、火星塞、供油與排氣管是否漏氣，找到原因修復後再複驗。維修項目會先說明再施工。" },
    ],
    journal: { models: [], tags: ["火星塞", "化油器"] },
    sources: [
      { label: "臺北市政府環境保護局（補助與定檢公告）", url: "https://www.dep.gov.taipei/" },
    ],
  },
  {
    slug: "cygnus-maintenance-tianmu",
    category: "車款保養",
    badge: "勁戰",
    title: "天母／士林 勁戰（1–7 代）保養週期與台灣原廠手冊料號對照",
    description:
      "天母、士林勁戰車主的保養整理：機油、傳動、火星塞、電瓶各在什麼時候檢查，並附台灣山葉官方零件手冊的火星塞、皮帶、電瓶、空濾料號對照。",
    keywords: ["天母勁戰保養", "士林勁戰維修", "勁戰火星塞料號", "勁戰皮帶料號", "CYGNUS 保養"],
    serviceId: "maintenance",
    sections: [
      {
        heading: "先看型式代碼，再談料號",
        body: "同樣叫勁戰，不同年式的火星塞、皮帶與空濾並不通用。訂料前請先看行照或車身上的型式，再對照下方的手冊代碼。只報「第幾代」容易訂錯。",
      },
      {
        heading: "天母騎乘的重點",
        body: "天母往陽明山方向坡多，市區又停停走走，傳動系統與煞車的負擔比平路通勤大。起步抖動、爬坡無力或皮帶異音，都值得先開傳動蓋檢查。",
        list: ["傳動：皮帶裂痕與寬度、普利珠偏磨、離合器粉塵", "煞車：來令片厚度、碟盤溝痕、煞車油狀況", "進氣：空氣濾清器髒污程度"],
      },
    ],
    checklist: [
      { when: "每次換機油", what: "看機油量與顏色、胎壓胎紋、煞車來令片厚度。" },
      { when: "傳動保養時", what: "清潔傳動蓋內粉塵，檢查皮帶、普利珠與離合器。" },
      { when: "冷車難發時", what: "先測電瓶電壓與充電，再看火星塞狀況。" },
      { when: "約 10,000 公里", what: "安排一次完整大保養檢查。" + MANUAL_FIRST },
    ],
    faqs: [
      { q: "勁戰各代的皮帶可以互換嗎？", a: "不能直接當作通用。官方零件手冊依型式列出不同料號，請以型式代碼核對後再訂料。" },
      { q: "勁戰多久要保養一次？", a: "機油依使用頻率定期更換，傳動、煞車與空濾一併檢查。" + MANUAL_FIRST },
      { q: "起步抖動一定要換離合器嗎？", a: "不一定。常見原因包含離合器粉塵、皮帶磨耗或普利珠偏磨，先開蓋清潔檢查，再決定要不要更換。" },
    ],
    parts: {
      brand: "YAMAHA",
      series: ["勁戰"],
      note: "表格依台灣山葉零件手冊的型式代碼排列，不以代數推定。五期等部分年式的官方手冊未公開，因此沒有列出，請到店依車身型式核對。",
    },
    journal: { models: ["勁戰", "六代勁戰"], tags: [] },
  },
  {
    slug: "duke-jetsl-commuter-care",
    category: "車款保養",
    badge: "迪爵・JET SL",
    title: "天母／士林 迪爵・全新迪爵・JET SL 通勤保養與耗材規格",
    description:
      "每天騎迪爵、全新迪爵或 JET SL 通勤的天母、士林車主，該定期看哪些地方？附三陽台灣官方車主手冊的火星塞與電瓶型號對照。",
    keywords: ["天母迪爵保養", "士林 SYM 維修", "JET SL 保養", "全新迪爵 火星塞", "迪爵 電瓶"],
    serviceId: "maintenance",
    sections: [
      {
        heading: "通勤車最怕的是短程",
        body: "每天只騎幾公里、走走停停的車，里程數看起來不高，機油與電瓶的負擔卻不小。引擎常常還沒熱就熄火，電瓶也來不及充飽，所以不要只看里程，時間到了也要檢查。",
      },
      {
        heading: "三款車各看什麼",
        list: [
          "迪爵：代步里程通常較高，傳動皮帶、普利珠與後輪煞車要定期看。",
          "全新迪爵：火星塞數量與迪爵不同，更換前請對照下方手冊規格。",
          "JET SL：騎乘節奏較快，煞車來令片、輪胎與傳動要更常檢查。",
        ],
      },
    ],
    checklist: [
      { when: "每次換機油", what: "看煞車來令片、胎壓胎紋、燈光與喇叭。" },
      { when: "換季或久停後", what: "測電瓶電壓與充電，尤其是短程通勤車。" },
      { when: "起步抖動或異音", what: "開傳動蓋清潔並檢查皮帶、普利珠與離合器。" },
      { when: "約 10,000 公里", what: "做一次完整檢查。" + MANUAL_FIRST },
    ],
    faqs: [
      { q: "迪爵和全新迪爵的火星塞一樣嗎？", a: "型號與每車使用數量要依手冊核對，下方表格直接列出三陽官方車主手冊的規格與出處。" },
      { q: "每天只騎短程，還需要照時間保養嗎？", a: "需要。短程走走停停對機油和電瓶都比較吃力，里程沒到也建議定期檢查。" + MANUAL_FIRST },
      { q: "JET SL 可以在天母保養嗎？", a: "可以。好發達車業全品牌均可服務，請先預約並告知車身型式，方便先核對耗材。" },
    ],
    parts: { brand: "SYM", series: ["迪爵"], model: /^JET SL/ },
    journal: { models: ["迪爵", "全新迪爵", "JET SL"], tags: [] },
  },
  {
    slug: "kymco-gp-many-care",
    category: "車款保養",
    badge: "GP・Many",
    title: "天母／士林 光陽 GP125・Many 保養與原廠油品耗材對照",
    description:
      "光陽 GP125 與 Many 系列車主的保養整理，附光陽台灣官方手冊與油品頁的火星塞、電瓶、機油與齒輪油對照。天母東路好發達車業。",
    keywords: ["天母 KYMCO 維修", "GP125 保養", "Many 保養", "士林光陽機車保養"],
    serviceId: "maintenance",
    sections: [
      {
        heading: "機油和齒輪油是兩件事",
        body: "機油保護引擎，齒輪油保護後輪的最終傳動，兩者的規格與更換時機不同。只換機油、忘了齒輪油，是速克達很常見的漏項。",
      },
      {
        heading: "同名車也有不同型式",
        body: "Many 有 50、100、110、125 等排氣量與多個期別，火星塞與電瓶規格會不同。請先核對車身型式，再看下方對照表。",
      },
    ],
    checklist: [
      { when: "每次換機油", what: "看油量與滲漏，順便問師傅齒輪油上次什麼時候換。" },
      { when: "傳動保養時", what: "檢查皮帶、普利珠與離合器，並確認齒輪油狀況。" },
      { when: "久停後", what: "測電瓶與充電，檢查胎壓與煞車作動。" },
      { when: "約 10,000 公里", what: "做一次完整檢查。" + MANUAL_FIRST },
    ],
    faqs: [
      { q: "GP125 和 Many 可以用同一種機油嗎？", a: "光陽官方油品頁會列出各油品適用車型，下方表格依官方資料整理，實際選用以車主手冊為準。" },
      { q: "齒輪油需要換嗎？", a: "需要。齒輪油負責最終傳動的潤滑，請依車主手冊的週期更換，保養時可請師傅一併確認。" },
      { q: "Many 的電瓶型號怎麼確認？", a: "依車身型式對照官方手冊，並以車上現有電瓶的尺寸與端子方向再次核對。" },
    ],
    parts: { brand: "KYMCO", series: ["GP", "Many"] },
    journal: { models: ["GP125", "Many"], tags: [] },
  },
  {
    slug: "suzuki-sui-saluto-care",
    category: "車款保養",
    badge: "SUI・Saluto",
    title: "天母／士林 台鈴 SUI・Saluto 保養與手冊耗材規格",
    description:
      "台鈴 SUI 與 Saluto 車主的日常保養重點，附台鈴官方車主手冊的火星塞與電瓶規格。天母、士林在地機車行好發達車業。",
    keywords: ["天母 SUZUKI 維修", "SUI 保養", "Saluto 保養", "士林台鈴機車"],
    serviceId: "maintenance",
    sections: [
      {
        heading: "小車也要看煞車和胎紋",
        body: "輕巧的通勤車常被當成「加油就能騎」。實際上煞車、輪胎與電瓶的老化跟車子大小無關，天母坡道多，煞車更要定期檢查。",
      },
      {
        heading: "鑰匙感應不良時",
        body: "使用感應鑰匙的車型，偶爾發不動其實是遙控器電池沒電。先依手冊的備用方式解鎖，再檢查遙控器電池與車上電瓶。",
      },
    ],
    checklist: [
      { when: "每次換機油", what: "看煞車來令片、胎壓胎紋與燈光。" },
      { when: "換季或久停後", what: "測電瓶電壓與充電。" },
      { when: "起步不順時", what: "檢查火星塞、進氣與傳動。" },
      { when: "約 10,000 公里", what: "做一次完整檢查。" + MANUAL_FIRST },
    ],
    faqs: [
      { q: "SUI 和 Saluto 的火星塞、電瓶規格去哪裡查？", a: "台鈴官方車主手冊有列，下方表格附上手冊連結可直接核對。" },
      { q: "台鈴的車可以在好發達保養嗎？", a: "可以，好發達車業全品牌均可服務。特定料件可能需要備料，建議先預約。" },
      { q: "車子不常騎，需要保養嗎？", a: "需要。久停會讓電瓶虧電、胎壓下降，機油也會老化，重新上路前建議先檢查。" },
    ],
    parts: { brand: "SUZUKI", series: [], model: /^(SUI|SALUTO)$/ },
    journal: { models: ["SUI", "Saluto"], tags: [] },
  },
  {
    slug: "vespa-classic-repair-taipei",
    category: "專修與大保養",
    badge: "老偉士牌",
    title: "台北／天母 老偉士牌（Vespa）專修、化油器與翻新實錄",
    description:
      "台北天母的老偉士牌專修：化油器清洗調整、電系與煞車檢修、鈑金烤漆到整車翻新。說明評估順序、常見問題與施工實拍。",
    keywords: ["台北偉士牌維修", "天母 Vespa 專修", "老偉士翻新", "偉士牌化油器"],
    serviceId: "vespa-specialist",
    sections: [
      {
        heading: "先確認能安全騎，再談漂亮",
        body: "老偉士的整理順序很重要。先處理煞車、輪胎、油路與電系，確定車能安全發動和停下來，再決定要不要做鈑金烤漆。這樣預算不會先花在外觀上。",
      },
      {
        heading: "化油器久停的典型狀況",
        body: "放了幾年沒騎的車，汽油揮發後會在油道和浮筒室留下沉積物，造成難發、怠速不穩或加速頓挫。處理方式是完整拆解清洗、檢查油針與浮筒針，再重新調整混合比。",
      },
      {
        heading: "整車翻新會經過哪些步驟",
        list: ["到店看車，確認車況、車籍與想保留的原味", "拆解檢查，列出必修與可選項目", "引擎、化油器、電系與煞車重整", "鈑金與烤漆", "組裝、調校與路試，全程拍照留存"],
      },
    ],
    checklist: [
      { when: "買老車之前", what: "先核對車籍與車身號碼，再看鏽蝕與引擎狀況。" },
      { when: "久停要復活", what: "先清油箱、油路與化油器，不要一直踩發。" },
      { when: "每次騎乘前", what: "看煞車作動、胎壓、燈光，並聞有沒有漏油味。" },
      { when: "翻新估價時", what: "把必修與外觀分開列，確認後再施工。" },
    ],
    faqs: [
      { q: "老偉士牌翻新要多久？", a: "整車翻修 30 天起，實際時間依車況、鈑金範圍與零件取得而定。" },
      { q: "老偉士放很久發不動，還有救嗎？", a: "多半要先從油路、化油器和點火系統查起。拆檢後才能判斷引擎本體狀況，師傅會先說明再施工。" },
      { q: "為什麼這頁沒有列偉士牌料號？", a: "我們的公開對照表只放已核對的台灣官方資料，目前沒有偉士牌的部分，所以不列。請到店依車身號碼核對。" },
    ],
    journal: { models: ["偉士牌"], tags: ["化油器"] },
  },
  {
    slug: "tianmu-scooter-wont-start",
    category: "在地服務",
    badge: "發不動",
    title: "天母機車發不動、沒電、爆胎怎麼辦？道路救援與現場檢查清單",
    description:
      "機車在天母、石牌、芝山一帶發不動、沒電或爆胎？先移到安全位置，照這份現場檢查清單排除簡單狀況，再聯絡好發達車業道路救援。",
    keywords: ["天母機車道路救援", "士林機車發不動", "天母機車爆胎", "石牌機車沒電", "機車拖吊 天母"],
    serviceId: "roadside",
    sections: [
      {
        heading: "先顧人，再顧車",
        body: "把車移到路邊安全的位置，人不要站在車道上。聞到明顯汽油味、看到冒煙或漏油時，不要再嘗試發動。",
      },
      {
        heading: "按下啟動鈕，先聽聲音",
        list: [
          "完全沒聲音、儀表也不亮：多半是電瓶沒電、接頭鬆脫或保險絲燒斷。",
          "有「喀喀」聲但轉不動：常見是電瓶電力不足。",
          "馬達有轉但發不起來：檢查油量，再考慮火星塞或供油問題。",
          "儀表正常卻沒反應：確認側柱已收起、煞車有按到底，熄火開關在 ON。",
        ],
      },
      {
        heading: "爆胎或胎壓不足",
        body: "不要硬騎，低胎壓行駛會傷到輪框和胎壁。先看胎面有沒有釘子，不要自行拔出，直接聯絡救援或就近處理。",
      },
      {
        heading: "打電話時先準備這些",
        list: ["目前位置，附近路口或地標", "車款與狀況，例如沒聲音、有聲音發不動、爆胎", "車子能不能推動"],
      },
    ],
    checklist: [
      { when: "一", what: "移到安全位置，確認沒有漏油與冒煙。" },
      { when: "二", what: "確認油量、側柱、熄火開關與煞車按壓。" },
      { when: "三", what: "看儀表與大燈亮度，判斷是不是電瓶沒電。" },
      { when: "四", what: "試兩三次仍發不動就停手，避免電瓶耗盡，直接來電。" },
    ],
    faqs: [
      { q: "天母機車發不動可以叫道路救援嗎？", a: "可以。好發達車業提供天母周邊道路救援與拖吊協助，請在營業時間來電說明位置與狀況，由門市確認能否前往與費用。" },
      { q: "機車電瓶沒電，換新的就好嗎？", a: "不一定。要同時檢查充電系統，否則新電瓶可能很快又沒電。" },
      { q: "非營業時間拋錨怎麼辦？", a: "先把車停到合法安全的位置並上鎖，也可以查看自己的機車保險是否附道路救援。營業時間再與我們聯絡安排。" },
    ],
    journal: { models: [], tags: ["電瓶", "輪胎", "火星塞"] },
  },
  {
    slug: "10000km-major-service-guide",
    category: "專修與大保養",
    badge: "10,000 km",
    title: "台北機車 10,000 公里大保養做什麼？拆解項目與檢查週期",
    description:
      "機車騎到一萬公里，大保養到底在做什麼？從機油、傳動、煞車、進氣到電系，逐項說明拆解檢查內容與該不該換的判斷方式。",
    keywords: ["台北機車大保養", "機車一萬公里保養", "天母機車保養", "士林機車大保養", "傳動清潔"],
    serviceId: "maintenance",
    sections: [
      {
        heading: "大保養是檢查，不是全部換新",
        body: "一萬公里是適合完整檢查的時間點。重點是拆開看、量過再決定，還能用的零件就留著。" + MANUAL_FIRST,
      },
      {
        heading: "通常會拆解檢查的項目",
        list: [
          "引擎：機油與機油濾芯，有無滲漏",
          "傳動：皮帶、普利珠、滑件、離合器與粉塵清潔",
          "進氣與點火：空氣濾清器、火星塞",
          "煞車：來令片厚度、碟盤、煞車油",
          "電系：電瓶電壓、充電與燈光",
          "底盤：輪胎、避震、龍頭與輪軸承",
          "水冷車：冷卻液與管路",
        ],
      },
      {
        heading: "怎麼判斷該不該換",
        body: "請師傅把舊件拿給你看。皮帶看裂痕與寬度，普利珠看偏磨，來令片看剩餘厚度。先說明、同意後再施工，換下的零件也可以要求保留。",
      },
    ],
    checklist: [
      { when: "每次換機油", what: "油量、滲漏、胎壓胎紋、來令片厚度。" },
      { when: "傳動保養時", what: "傳動清潔檢查，看皮帶與普利珠磨耗。" },
      { when: "約 10,000 公里", what: "完整大保養檢查，含進氣、點火、煞車、電系與底盤。" },
      { when: "滿一年但里程不多", what: "機油、煞車油、電瓶與輪胎一樣會老化，仍建議檢查。" },
    ],
    faqs: [
      { q: "一萬公里大保養一定要換皮帶嗎？", a: "不一定。要看裂痕、寬度與騎乘狀況，並對照車主手冊的更換里程。還能用就先不換。" },
      { q: "大保養需要多久？", a: "依車款與檢查後的項目而定。建議先預約，進廠檢查後門市會說明預計取車時間。" },
      { q: "里程還沒到，但已經騎一年，需要保養嗎？", a: "建議檢查。機油、煞車油、電瓶與輪胎都會隨時間老化，不只看里程。" },
    ],
    journal: {
      models: [],
      tags: ["大保養", "換機油", "傳動清潔", "皮帶", "火星塞", "煞車", "來令片", "汽門"],
    },
  },
];

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

// ---------------------------------------------------------------------------
// Taiwan manufacturer part data
// ---------------------------------------------------------------------------

export const OFFICIAL_PART_HOSTS = [
  "www.yamaha-motor.com.tw",
  "www.kymco.com.tw",
  "tw.sym-global.com",
  "www.suzukimotor.com.tw",
];

/** `source` labels the catalog uses for those manufacturer sites. */
export const OFFICIAL_SOURCES = ["台灣山葉", "三陽原廠", "光陽原廠", "光陽手冊", "台鈴原廠"];

export type PartCategory = { name: string; pattern: RegExp };

const PART_CATEGORIES: PartCategory[] = [
  { name: "火星塞", pattern: /火星塞(?!蓋)/ },
  { name: "電瓶", pattern: /電瓶|^蓄電池總成$/ },
  { name: "傳動皮帶", pattern: /皮帶/ },
  // The element only; housings (總成／箱) are not consumables.
  { name: "空氣濾清器", pattern: /^空氣濾清(網|器單元)$/ },
  { name: "機油／齒輪油", pattern: /機油|齒輪油|專用油|MOTOR (ENGINE )?OIL/ },
];

export type PartRow = {
  category: string;
  item: string;
  partNo: string;
  brand: string;
  source: string;
  models: { model: string; url: string }[];
};

export type CsvPart = { brand: string; partNo: string; item: string; model: string; source: string; url: string };

// The catalog verifier (scripts/hfd-catalog.py) enforces plain fields with no
// embedded commas, so a split is a complete parser here.
const csvLines = (text: string) => text.trim().split(/\r?\n/).slice(1).map((line) => line.split(","));

/** Taiwan manufacturer rows only; dealer and overseas rows never leave this function. */
export async function readCatalog() {
  const [parts, series] = await Promise.all([
    readFile(path.join(process.cwd(), "data", "hfd-parts.csv"), "utf8"),
    readFile(path.join(process.cwd(), "data", "hfd-series.csv"), "utf8"),
  ]);
  return {
    parts: csvLines(parts)
      .map(([brand, partNo, item, model, source, url]): CsvPart => ({ brand, partNo, item, model, source, url }))
      .filter((p) => OFFICIAL_SOURCES.includes(p.source) && URL.canParse(p.url) && OFFICIAL_PART_HOSTS.includes(new URL(p.url).hostname)),
    seriesOf: new Map(csvLines(series).map(([name, brand, model]) => [`${brand}:${model}`, name])),
  };
}

/** Official Taiwan consumable specs for a guide, one row per part number. */
export async function loadGuideParts(guide: Guide): Promise<PartRow[]> {
  const select = guide.parts;
  if (!select) return [];
  const { parts, seriesOf } = await readCatalog();
  return groupParts(
    parts.filter((p) => {
      if (p.brand !== select.brand) return false;
      const series = seriesOf.get(`${p.brand}:${p.model}`);
      return Boolean((series && select.series.includes(series)) || select.model?.test(p.model));
    }),
    PART_CATEGORIES,
  );
}

/** One row per part number, ordered by category; items outside the categories are dropped. */
export function groupParts(parts: CsvPart[], categories: PartCategory[]): PartRow[] {
  const rows = new Map<string, PartRow>();
  for (const p of parts) {
    const category = categories.find((c) => c.pattern.test(p.item))?.name;
    if (!category) continue;
    const item = p.item.replace(/(\dV) (?=\d)/, "$1");
    const key = `${category}|${item}|${p.partNo}`;
    const row = rows.get(key) ?? { category, item, partNo: p.partNo, brand: p.brand, source: p.source, models: [] };
    if (!row.models.some((m) => m.model === p.model)) row.models.push({ model: p.model, url: p.url });
    rows.set(key, row);
  }
  const order = categories.map((c) => c.name);
  return [...rows.values()].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
}

export function missingPartCategories(rows: PartRow[]): string[] {
  return PART_CATEGORIES.map((c) => c.name).filter((name) => !rows.some((r) => r.category === name));
}

export const PARTS_DISCLAIMER = "規格以台灣官方手冊為準，實際料號與報價依現場車身型式核對。";

/** One FAQ whose answer is assembled from the catalog rows on the page. */
export function partsFaq(guide: Guide, rows: PartRow[]): Faq[] {
  if (!rows.length) return [];
  const lines = [...new Set(rows.map((r) => r.category))].map((category) => {
    const numbers = [...new Set(rows.filter((r) => r.category === category).map((r) => r.partNo))];
    return `${category}：${numbers.join("、")}`;
  });
  return [
    {
      q: `${guide.badge.replace("・", "、")}的台灣官方耗材料號有哪些？`,
      a: `依台灣官方資料，${lines.join("；")}。不同型式適用不同料號，請對照頁面表格。${PARTS_DISCLAIMER}`,
    },
  ];
}

// ---------------------------------------------------------------------------
// Guide <-> journal links
// ---------------------------------------------------------------------------

type Topic = Pick<JournalDraft, "bikeModel" | "serviceTags">;

function relevance(guide: Guide, topic: Topic): number {
  const model = guide.journal.models.includes(topic.bikeModel) ? 100 : 0;
  return model + topic.serviceTags.filter((t) => guide.journal.tags.includes(t)).length;
}

function byRelevance<T>(items: T[], score: (item: T) => number, limit: number): T[] {
  return items
    .map((item) => ({ item, score: score(item) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.item);
}

/** Guides relevant to a journal post; a bike-model match always ranks first. */
export function relatedGuides(topic: Topic, limit = 3): Guide[] {
  return byRelevance(GUIDES, (g) => relevance(g, topic), limit);
}

/** Published posts relevant to a guide; ties keep the newest-first order. */
export function postsForGuide(guide: Guide, posts: JournalDraft[], limit = 3): JournalDraft[] {
  return byRelevance(posts, (p) => relevance(guide, p), limit);
}

// ---------------------------------------------------------------------------
// Structured data
// ---------------------------------------------------------------------------

export function buildGuideSchemas(guide: Guide, faqs: Faq[], base: string) {
  const url = `${base}/guide/${guide.slug}`;
  const shop = buildLocalBusinessSchema();
  return [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      inLanguage: "zh-Hant-TW",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: guide.title,
      description: guide.description,
      serviceType: services.find((s) => s.id === guide.serviceId)?.nameCn,
      url,
      areaServed: AREAS_SERVED,
      provider: {
        "@type": shop["@type"],
        name: shop.name,
        url: base,
        image: `${base}${shop.image}`,
        telephone: shop.telephone,
        address: shop.address,
        geo: shop.geo,
        openingHoursSpecification: shop.openingHoursSpecification,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "首頁", item: base },
        { "@type": "ListItem", position: 2, name: "保養指南", item: `${base}/guide` },
        { "@type": "ListItem", position: 3, name: guide.title, item: url },
      ],
    },
  ];
}
