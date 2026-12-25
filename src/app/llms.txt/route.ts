import { services, shopInfo } from "@/lib/data";
import { GUIDES } from "@/lib/guides";
import { listPublishedPosts } from "@/lib/journal/store";
import { siteUrl } from "@/lib/site";
import { AREAS_SERVED } from "@/lib/seo";

// Rendered per request so newly published journal posts are listed at once.
export const dynamic = "force-dynamic";

const inline = (text: string) => text.replace(/\s+/g, " ").replace(/[[\]]/g, "").trim();

export async function GET() {
  const base = siteUrl();
  const posts = await listPublishedPosts().catch(() => []);
  const link = (label: string, path: string, note: string) => `- [${inline(label)}](${base}${path}): ${inline(note)}`;
  const lines = [
    `# ${shopInfo.nameCn}（${shopInfo.nameEn}）`,
    "",
    "> 台北市士林區天母的在地機車行，提供機車保養、維修、排氣定檢、道路救援與老偉士牌專修。",
    "",
    "## 門市資訊",
    "",
    `- 地址：${shopInfo.addressCn}（${shopInfo.addressEn}）`,
    `- 電話：${shopInfo.phone}`,
    `- 營業時間：週一至週五 ${shopInfo.hoursWeekday}；週六 ${shopInfo.hoursSaturday}；週日 ${shopInfo.hoursSunday}`,
    `- 服務區域：${AREAS_SERVED.join("、")}`,
    "- 報價：依現場車況說明，線上不提供保證價格",
    "",
    "## Visiting Haofada in Tianmu, Shilin, Taipei",
    "",
    `- One workshop at ${shopInfo.addressEn}. Phone ${shopInfo.telHref.slice(4)}.`,
    `- Taipei local time. Monday to Friday ${shopInfo.hoursWeekday}, Saturday ${shopInfo.hoursSaturday}, Sunday closed. Call before a Saturday visit.`,
    link("Scooter repair in Tianmu", "/en", "English web guide to maintenance, repairs and emissions tests."),
    link("Hours and directions", "/en/contact", "From Tianmu Circle, Zhishan and Yangmingshan. One shop on Tianmu East Road."),
    link("Explain a problem in English", "/en/check", "Prepare a Chinese note asking for a quote before work. Show it in person or copy it yourself."),
    link("Plan a shop visit", "/en/booking", "Call to confirm a time. Preparing a note does not book a visit."),
    link("Used scooters", "/en/used-bikes", "Check current listings and confirm availability with the shop."),
    link("New scooters", "/en/new", "Catalogue for reference. Confirm prices and stock before visiting."),
    link("Selling before leaving Taiwan", "/en/trade?intent=sell", "Transfer checklist and a Chinese message for the shop."),
    link("Workshop photos", "/en/cases", "Examples of completed repairs."),
    link("Rider guides", "/en/guide", "Maintenance and paperwork in English."),
    "",
    "## 專長",
    "",
    "- 老偉士牌（Vespa）專修：整車翻修、鈑金、烤漆與機械重整",
    "- 台灣四大廠（三陽 SYM、光陽 KYMCO、山葉 YAMAHA、台鈴 SUZUKI）原廠手冊耗材規格對照",
    "- 每日施工實拍維修日誌，公開前移除定位並確認未露出車牌與人臉",
    "",
    "## 服務項目",
    "",
    ...services.map((s) => `- ${s.nameCn}：${s.description}`),
    "",
    "## 主要頁面",
    "",
    link("到店路線", "/contact", "從天母、芝山與陽明山到店，附中英文維修溝通指引"),
    link("買賣機車", "/trade", "過戶清單與中英詢問小卡"),
    link("服務項目", "/services", "全部服務與預約入口"),
    link("保養指南", "/guide", "天母、士林在地保養與維修指南"),
    link("車款原廠規格與症狀快篩", "/check", "免登入，選車款、里程與症狀，查台灣原廠手冊耗材與檢查重點"),
    link("保養行事曆", "/care", "免登入，把下次保養與排氣定檢存進手機行事曆"),
    link("維修日誌", "/journal", "最新施工實拍紀錄"),
    link("服務案例", "/cases", "維修案例與工序照片"),
    link("預約進廠", "/booking", "整理需求後致電門市確認時間"),
    "",
    "## 保養指南",
    "",
    ...GUIDES.map((g) => link(g.title, `/guide/${g.slug}`, g.description)),
  ];
  if (posts.length) {
    lines.push("", "## 最新維修日誌", "");
    for (const p of posts.slice(0, 10)) lines.push(link(p.title, `/journal/${p.slug}`, p.summary));
  }
  return new Response(`${lines.join("\n")}\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
