import type { Metadata } from "next";
import { shopInfo } from "@/lib/data";
import { siteUrl } from "@/lib/line/client";
import { AREAS_SERVED } from "@/lib/seo";
import { CheckClient } from "./CheckClient";
import "../journal/journal.css";
import "./check.css";

const title = "車款原廠規格與症狀快篩";
const description =
  "免登入，選車款、里程與症狀，查台灣原廠手冊的火星塞、電瓶等耗材規格，並看 3 個常見可能原因與檢查重點。天母好發達車業。";

export const metadata: Metadata = {
  title,
  description,
  keywords: ["機車症狀查詢", "機車火星塞規格", "起步抖動", "冷車難發", "天母機車行", "士林機車維修"],
  alternates: { canonical: "/check" },
  openGraph: {
    title: `${title}｜天母好發達車業`,
    description,
    url: "/check",
    type: "website",
    locale: "zh_TW",
    images: ["/assets/original-logo.png"],
  },
};

const STEPS = [
  ["選車款", "點選常見車款，或輸入車名與型式。不需要填車牌。"],
  ["填里程與症狀", "里程可以不填。症狀可以複選，也能補充一句說明。"],
  ["看結果並預約", "核對台灣原廠手冊規格與檢查重點，再把車款與症狀帶入預約頁。"],
];

function schemas(base: string) {
  const url = `${base}/check`;
  const provider = { "@type": "MotorcycleRepair", name: shopInfo.nameCn, url: base, telephone: shopInfo.phone, areaServed: AREAS_SERVED };
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: title,
      description,
      url,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      inLanguage: "zh-Hant-TW",
      provider,
    },
    {
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: "如何用車況快篩找出機車檢查方向",
      description,
      inLanguage: "zh-Hant-TW",
      step: STEPS.map(([name, text], i) => ({ "@type": "HowToStep", position: i + 1, name, text, url })),
    },
  ];
}

export default function CheckPage() {
  return (
    <>
      {schemas(siteUrl()).map((schema) => (
        <script
          key={schema["@type"]}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
        />
      ))}
      <section className="section journal-hero">
        <div className="container">
          <div className="eyebrow" style={{ color: "var(--brass)" }}>
            Quick Check · 車況快篩
          </div>
          <h1 className="display">車子怪怪的？先查這裡</h1>
          <p className="lead">選車款、里程與症狀，就能看到台灣原廠手冊的耗材規格，以及師傅會先檢查的地方。免登入。</p>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <noscript>
            <p>
              快篩需要開啟 JavaScript。也可以直接來電 <a href={shopInfo.telHref}>{shopInfo.phone}</a>。
            </p>
          </noscript>
          <CheckClient />
        </div>
      </section>
    </>
  );
}
