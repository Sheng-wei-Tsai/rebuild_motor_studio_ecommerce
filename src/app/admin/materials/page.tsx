import Link from "next/link";
import { MaterialAdminClient } from "@/components/MaterialAdminClient";
import { requireDemo } from "@/lib/demo-gate";

export default async function MaterialAdminPage() {
  await requireDemo();
  return (
    <div className="container hub stock">
      <div className="stamp">PARTS　/　店主模擬版</div>
      <div className="hubbar">
        <h1>材料庫存後台</h1>
        <div className="pills">
          <Link href="/admin/stock">查料號與本機庫存 ↗</Link>
          <Link href="/admin/materials/labels">列印材料 QR 標籤 ↗</Link>
          <Link href="/admin">回工位管理 ↗</Link>
        </div>
      </div>
      <p>
        與同一瀏覽器的模擬工單共用庫存。登出或一小時後清除，請勿填入真實資料。
      </p>
      <MaterialAdminClient />
    </div>
  );
}
