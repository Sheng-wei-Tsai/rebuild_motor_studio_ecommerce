import { paired } from "@/lib/languages";
import type { Metadata } from "next";
import { LetteredHeading } from "@/components/Lettering";
import { taipeiDay } from "@/lib/booking";
import { careItem } from "@/lib/care-calendar";
import { shopInfo } from "@/lib/data";
import { siteUrl } from "@/lib/site";
import { CareCalendar } from "./CareCalendar";
import "./care.css";

const title = "機車保養行事曆";
const description = "把下次保養、排氣定檢、雨季前和出門前的檢查存進自己的手機行事曆。免登入，不留資料。天母好發達車業。";

export const metadata: Metadata = {
  title,
  description,
  alternates: paired("/care"),
  openGraph: { title: `${title}｜天母好發達車業`, description, url: "/care", type: "website", locale: "zh_TW", images: ["/assets/original-logo.png"] },
};

export default async function CarePage({ searchParams }: { searchParams: Promise<{ item?: string | string[]; utm_source?: string | string[] }> }) {
  const { item, utm_source } = await searchParams;
  const chosen = careItem(item)?.id ?? "maintenance";
  return (
    <section className="wall lit care-page">
      <div className="container">
        <header className="care-head">
          <LetteredHeading id="care" text="保養行事曆" />
          <p>選要記得的事和日期，存進你自己的手機行事曆，時間到了由手機提醒你。免登入，里程和日期我們都不會留下。</p>
        </header>
        <noscript>
          <p>行事曆需要開啟 JavaScript。也可以直接來電 <a href={shopInfo.telHref}>{shopInfo.phone}</a>。</p>
        </noscript>
        <CareCalendar key={chosen} initial={chosen} today={taipeiDay(new Date())} base={siteUrl()} channel={utm_source === "line" ? "line" : "direct"} />
      </div>
    </section>
  );
}
