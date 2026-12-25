import Link from "next/link";
import { ShopPhoto } from "@/components/Photos";
import { shopPhotos } from "@/lib/photos";
import { shopInfo } from "@/lib/data";
import { RiderList, RiderNote } from "./RiderList";
import "./trade.css";

const paths = {
  buy: ["Buy used", "買二手車"],
  sell: ["Sell", "賣機車"],
  new: ["Buy new", "買新車"],
};
export type Intent = keyof typeof paths;
type Pair = [string, string];
const questions: Record<Intent, Pair[]> = {
  buy: [
    [
      "See the scooter cold. Ask for a cold start, service receipts and a written list of accident or flood repairs.",
      "看車時請車主冷車發動，出示保養單據，並寫下事故或泡水維修紀錄。",
    ],
    [
      "Ask a mechanic to check the tyres, brakes, leaks and drive belt. Price the work due now before agreeing to a total.",
      "請技師檢查輪胎、煞車、滲漏與傳動皮帶。把近期整備費用算進總價。",
    ],
    [
      "Match the seller and scooter to the registration. Agree in writing on the deposit, refund conditions and handover date.",
      "核對賣方、實車與行照。訂金、退款條件和交車日都要寫清楚。",
    ],
  ],
  sell: [
    [
      "Leaving Taiwan? Book time with the buyer before your flight and before your ARC expires. Ask the office early if either party cannot attend.",
      "準備離台？在離境和居留證到期前，先跟買家安排過戶。若有人無法到場，提早向監理所確認。",
    ],
    [
      "Gather the model year, mileage, spare keys and service history. Disclose known problems. Keep IDs and plates out of public photos.",
      "準備年份、里程、備用鑰匙和保養紀錄，說明已知車況。公開照片遮住證件和車牌。",
    ],
    [
      "Compare the net amount from a direct sale, trade-in or consignment. Ask who pays for repairs, storage and any commission.",
      "比較直接出售、換購與寄售的實拿金額。確認整備、保管與佣金由誰負擔。",
    ],
    [
      "Confirm payment and the completed transfer before releasing the keys. Keep a dated copy of the handover record.",
      "確認款項入帳、過戶完成再交鑰匙，留存註明日期的交車紀錄。",
    ],
  ],
  new: [
    [
      "Sit on the scooter and check parking width, helmet storage and passenger space. Ask whether your preferred colour is in stock.",
      "試坐並確認停車寬度、安全帽收納和雙載空間，詢問指定車色是否有現車。",
    ],
    [
      "Get a written price including registration, insurance, accessories and delivery. Ask which discounts depend on a trade-in.",
      "請門市列出含領牌、保險、配件和交車的書面總價，哪些折扣需要汰舊換新？",
    ],
    [
      "Confirm which original ID and registration documents the dealer needs, who files them, and when you can collect the scooter.",
      "確認領牌需帶哪些正本、由誰辦理，以及何時能交車。",
    ],
    [
      "Check the written warranty, first service and deposit refund terms before you sign.",
      "簽約前確認保固範圍、首次保養與訂金退還條件。",
    ],
  ],
};
const transfer: Pair[] = [
  [
    "Bring both parties’ original IDs (a valid ARC for foreign residents), the vehicle registration and the transfer form with both seals. Ask the office about signatures or a representative in advance.",
    "備妥雙方身分證明正本（外籍居民帶有效居留證）、行照與蓋妥雙方印章的過戶登記書。簽名替代或委託辦理請先確認。",
  ],
  [
    "Arrange compulsory insurance for the buyer or transfer the policy. Keep at least 30 days of cover remaining. If exactly 30 days remain, check first.",
    "先變更強制險為新車主或辦理權益移轉，效期須有 30 日以上。剛好 30 日請先確認。",
  ],
  [
    "Five years or more since manufacture? Arrange a transfer inspection at a motor vehicles office. A shop emissions test is a different check.",
    "出廠滿五年須到監理機關辦過戶臨時檢驗。門市排氣定檢是另一項檢查。",
  ],
  [
    "Clear outstanding fines, taxes and fees, and release any lien or transfer restriction. Bring receipts for payments in the last two months. The motorcycle transfer fee is 150 TWD, separate from insurance and shop charges.",
    "先清繳違規、欠稅費及塗銷動產設定或異動限制，近兩個月繳款請帶收據。機車過戶規費 150 元，保費與門市費用另計。",
  ],
];
export type Search = Promise<{ intent?: string }>;
export async function Trade({ en, searchParams }: { en: boolean; searchParams: Search }) {
  const { intent } = await searchParams;
  const mode = intent === "sell" || intent === "new" ? intent : "buy";
  const local = en ? "/en" : "";
  const t = (pair: Pair) => pair[en ? 0 : 1];
  const more: Pair[] = mode === "new" ? [] : transfer;
  return (
    <article className="rider" lang={en ? "en" : "zh-Hant"}>
      <header className="rider-hero">
        <div className="container">
          <div>
            <p className="rider-label">TIANMU　/　TAIPEI</p>
            <h1>{en ? "Buying or selling a scooter in Taiwan" : "在台灣買賣機車"}</h1>
            <p>
              {en
                ? "Choose your next step. Take a checklist to the shop and show the mechanic a message in Chinese."
                : "選擇買車或賣車，帶著清單和中英對照問句到店討論。"}
            </p>
            <nav aria-label={en ? "Choose your plan" : "選擇需求"}>
              {Object.entries(paths).map(([key, labels]) => (
                <Link
                  key={key}
                  href={local + "/trade?intent=" + key}
                  aria-current={mode === key ? "page" : undefined}
                  scroll={false}
                >
                  {labels[en ? 0 : 1]}
                </Link>
              ))}
            </nav>
            <a className="rider-jump" href="#shop-note">
              {en ? "Show a Chinese message ↓" : "出示中文問句 ↓"}
            </a>
          </div>
          <ShopPhoto
            photo={{ ...shopPhotos.door, alt: en ? "Inside our Tianmu scooter workshop" : shopPhotos.door.alt }}
            sizes="(max-width:750px) 100vw, 45vw"
            loading="eager"
          />
        </div>
      </header>
      <div className="container rider-layout">
        <div>
          <RiderList
            key={mode}
            mode={mode}
            en={en}
            steps={[...questions[mode], ...more].map(t)}
            split={questions[mode].length}
          />
          <section className="rider-faq">
            <h2>{en ? "Before you go" : "出發前常見問題"}</h2>
            {[
              [
                "Can I register without a valid ARC?",
                "沒有有效居留證怎麼辦？",
                "An ARC is an Alien Resident Certificate. Taipei’s office advises extending an expired ARC before changing registration. If you have no ARC, have already left Taiwan or need a representative, ask the office which documents it accepts before paying a deposit.",
                "臺北市區監理所提醒，居留證逾期應先辦延期。沒有居留證、已出境或需要委託時，請在付訂前先確認個案文件。",
              ],
              [
                "Can I ride it home?",
                "過戶就能騎回家嗎？",
                "Registration and riding permission are separate. Check that your licence covers this motorcycle. For an international permit, ask about reciprocity, vehicle class and length of stay before riding.",
                "車籍和駕駛資格分開。請確認駕照適用該車種。使用國際駕照時，先向監理所核對互惠、車種和停留期限。",
              ],
              [
                "How do I compare instalments?",
                "分期要怎麼比？",
                "Add the deposit, every instalment, any final payment and all fees. Compare that total with the cash price for the same package. Ask for written terms and an explanation in a language you understand.",
                "把頭款、每期款、尾款和所有手續費加起來，再與相同配備的現金價比較。確認看懂書面條款再簽。",
              ],
            ].map(([q, z, a, b]) => (
              <details key={q}>
                <summary>{en ? q : z}</summary>
                <p>{en ? a : b}</p>
              </details>
            ))}
            <h3>{en ? "Check with the authorities" : "監理機關資料"}</h3>
            <a href={en ? "https://www.thb.gov.tw/en/cp.aspx?Create=1&n=702" : "https://www.thb.gov.tw/cp.aspx?n=526"}>
              {en ? "Highway Bureau · Ownership transfer" : "公路局・機車過戶"} ↗
            </a>
            <a href="https://tpcmv.thb.gov.tw/en/cp.aspx?n=10245">
              {en ? "Taipei · Foreign resident registration" : "臺北市區監理所・外籍車主登記（英文）"} ↗
            </a>
            <a href="https://tpcmv.thb.gov.tw/en/cp.aspx?Create=1&n=10251">
              {en ? "Taipei · Driving permits" : "臺北市區監理所・駕照（英文）"} ↗
            </a>
          </section>
        </div>
        <aside>
          <RiderNote key={mode} mode={mode} en={en} />
          <Link href={local + (mode === "new" ? "/new" : "/used-bikes")}>
            {mode === "new"
              ? en
                ? "Browse new models"
                : "看新車型錄"
              : en
                ? "Used scooters & availability"
                : "看二手車與庫存"}{" "}
            →
          </Link>
          <a href={shopInfo.telHref}>
            {en ? "Call" : "致電門市"} {shopInfo.phone}
          </a>
          <Link href={local + "/contact"}>{en ? "Opening hours & directions" : "營業時間與交通"} →</Link>
        </aside>
      </div>
    </article>
  );
}
