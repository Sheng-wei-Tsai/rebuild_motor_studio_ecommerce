import Link from "next/link";
import { WorkshopBoard } from "@/components/WorkshopBoard";
export default function Owner() {
  return (
    <div className="hub container">
      <div className="stamp">SHOP DESK　/　店主模擬版</div>
      <div className="hubbar">
        <h1>店主工作台</h1>
        <div className="pills">
          <Link href="/admin/insights" className="action">
            顧客行為分析 →
          </Link>
          <Link href="/admin/orders" className="action">
            數位工單 →
          </Link>
          <Link href="/admin/journal" className="action">
            維修日誌後台 →
          </Link>
          <Link href="/admin/marketing" className="action">
            評論與免費流量 →
          </Link>
          <Link href="/admin/stock" className="action">料號與本機庫存 →</Link>
          <Link href="/admin/materials" className="action">
            材料庫存 →
          </Link>
        </div>
      </div>
      <p>工位由此伺服器的示範訪客共用，每 5 秒同步。請勿用於正式營運。</p>
      <WorkshopBoard owner />
    </div>
  );
}
