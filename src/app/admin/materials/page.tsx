import Link from "next/link";
import { MaterialAdminClient } from "@/components/MaterialAdminClient";

export default function MaterialAdminPage() {
  return (
    <div className="container hub stock">
      <div className="stamp">PARTS　/　店主模擬版</div>
      <div className="hubbar">
        <h1>材料庫存後台</h1>
        <Link href="/admin">回工位管理 ↗</Link>
      </div>
      <p>示範交易只保留在此分頁，請勿填寫真實資料。關閉分頁即結束體驗。</p>
      <MaterialAdminClient />
    </div>
  );
}
