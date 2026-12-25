import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { WorkshopBoard } from "@/components/WorkshopBoard";
import { demoEnabled } from "@/lib/demo-gate";
import { DeskStatus } from "./DeskStatus";

export const metadata: Metadata = { title: "店主工作台", robots: { index: false } };

// Real tools. One sign-in opens all of them. Simulated tools are listed separately.
const tools = [
  ["/admin/launch", "上線體檢"],
  ["/admin/bookings", "預約與客戶"],
  ["/admin/journal", "維修日誌後台"],
  ["/admin/vehicles", "二手車、新車、手機登入"],
  ["/admin/manuals", "原廠手冊查詢"],
  ["/admin/marketing", "評論與免費流量"],
  ["/admin/stock", "料號與本機庫存"],
  ["/admin/quote", "現場估價"],
];
const simulated = [
  ["/admin/insights", "顧客行為分析"],
  ["/admin/orders", "數位工單"],
  ["/admin/materials", "材料庫存"],
];

export default async function Owner() {
  await connection();
  const demo = demoEnabled();
  return (
    <div className="hub container">
      <div className="stamp">SHOP DESK{demo && "　/　店主模擬版"}</div>
      <h1>店主工作台</h1>
      <DeskStatus />
      <div className="pills">
        {[...tools, ...(demo ? simulated : [])].map(([href, label]) => (
          <Link key={href} href={href} className="action">{label} →</Link>
        ))}
      </div>
      {demo ? (
        <>
          <p>工位由此伺服器的示範訪客共用，每 5 秒同步。請勿用於正式營運。</p>
          <WorkshopBoard owner />
        </>
      ) : null}
    </div>
  );
}
