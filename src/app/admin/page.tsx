import Link from "next/link";
import { WorkshopBoard } from "@/components/WorkshopBoard";
export default function Owner() {
  return (
    <div className="hub container">
      <div className="stamp">SHOP DESK　/　店主模擬版</div>
      <div className="hubbar">
        <h1>店主工作台</h1>
        <Link href="/admin/materials" className="action">
          材料庫存 →
        </Link>
      </div>
      <p>工位由此伺服器的示範訪客共用，每 5 秒同步。請勿用於正式營運。</p>
      <WorkshopBoard owner />
    </div>
  );
}
