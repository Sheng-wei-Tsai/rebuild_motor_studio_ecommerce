import Link from "next/link";
import { directionsUrl } from "@/lib/hours";
import { shopInfo } from "@/lib/data";
import "./neighbourhood.css";

const questions = [
  {
    id: "english",
    en: [
      "Can I explain a scooter problem in English?",
      "At Haofada in Tianmu, choose a symptom in English and show the mechanic the Chinese note on your phone. It asks for a quote before work starts. You can also copy it into a private message. English phone support isn’t guaranteed.",
      "Make a Chinese repair note",
    ],
    zh: [
      "不會說中文，也能說明機車故障嗎？",
      "好發達提供英文選單。選擇車況後，手機就會顯示中文小卡，請師傅先報價再施工。可以到店出示或自行複製到私訊。電話不一定有英文接待，建議先備妥小卡。",
      "開啟英文報修小卡",
    ],
    href: "/en/check",
  },
  {
    id: "tianmu",
    en: [
      "How do I find the shop from Taipei American School?",
      "From the school or Tianmu Circle, navigate to Haofada Motor Studio at " +
        shopInfo.addressEn +
        ". Look for the red and white Haofada sign in Lane 8. Show the Chinese address on this page to a driver.",
      "Directions to the workshop",
    ],
    zh: [
      "從台北美國學校或天母圓環怎麼來？",
      "導航請輸入「好發達車業」和完整地址，在天母東路 8 巷內找紅白招牌。",
      "開啟門市導航",
    ],
    href: directionsUrl,
  },
  {
    id: "zhishan",
    en: [
      "Where can I get a scooter emissions test near Zhishan?",
      "Haofada offers scooter emissions testing in Tianmu. If you’re coming from Zhishan MRT or Taipei European School’s primary campus on Fuguo Road, call before the trip to check testing hours. Ask for an emissions test (驗排氣).",
      "Prepare an emissions test request",
    ],
    zh: [
      "從芝山一帶去哪裡驗機車排氣？",
      "好發達在天母提供機車排氣定檢。從芝山站或福國路的台北歐洲學校小學部出發前，請先來電確認當天可驗車的時段。",
      "準備驗排氣需求",
    ],
    href: "/booking?service=emission-test",
  },
  {
    id: "yangmingshan",
    en: [
      "Can I ask for a brake check in Tianmu?",
      "Yes. If you commute from Yangmingshan or the Taipei European School secondary campus on Jianye Road, tell us what changed and when you notice it. For example, mention if the lever feels different on descents.",
      "Describe a brake problem",
    ],
    zh: [
      "從陽明山通勤，可以來檢查煞車嗎？",
      "可以。從陽明山或建業路台北歐洲學校中學部一帶通勤，請告訴師傅何時開始出現變化，例如下坡時煞車拉桿手感和平時不同。",
      "說明煞車狀況",
    ],
    href: "/check",
    englishHref: "/en/check?concern=brakes",
  },
  {
    id: "moving",
    en: [
      "Leaving Taiwan and selling a scooter?",
      "Have the model, year and planned departure date ready. Ask about appraisal, consignment fees and transfer timing before handing over the keys. Check your residence document expiry date early.",
      "Get the selling checklist",
    ],
    zh: [
      "準備離台，想賣機車該先做什麼？",
      "先準備車型、年份和預計離台日期。交車前確認估價、寄售費用、過戶時程與居留證效期。",
      "查看賣車清單",
    ],
    href: "/trade?intent=sell",
  },
];

export function Neighbourhood({ en = false }: { en?: boolean }) {
  return (
    <section className="district" aria-labelledby="district-title">
      <div className="container">
        <header>
          <p>TIANMU　/　SHILIN</p>
          <h2 id="district-title">{en ? "Before you visit" : "來天母之前"}</h2>
          <address>
            <strong>{en ? "Haofada Motor Studio" : shopInfo.nameCn}</strong>
            <span lang="zh-Hant">{shopInfo.addressCn}</span>
            <a href={shopInfo.telHref}>{shopInfo.phone}</a>
          </address>
        </header>
        <div>
          {questions.map(({ id, href, englishHref, ...copy }, index) => {
            const [q, a, action] = en ? copy.en : copy.zh;
            const path = en && href.startsWith("/") && !href.startsWith("/en/") ? (englishHref ?? "/en" + href) : href;
            return (
              <section key={id} id={id} className="district-answer">
                <span aria-hidden="true">0{index + 1}</span>
                <div>
                  <h3>{q}</h3>
                  <p>{a}</p>
                  {href === directionsUrl ? (
                    <a href={directionsUrl} target="_blank" rel="noreferrer">
                      {action} ↗
                    </a>
                  ) : (
                    <Link href={path}>{action} →</Link>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </section>
  );
}
