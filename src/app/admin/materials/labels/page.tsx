import Link from "next/link";
import { requireDemo } from "@/lib/demo-gate";
import { inventory } from "@/lib/demo-operations";
import { Labels } from "./Labels";
export default async function Page() {
  await requireDemo();
  const labels = inventory().materials.map(({ id, sku, nameCn, location }) => ({
    id,
    sku,
    nameCn,
    location,
  }));
  return (
    <div className="container hub labels">
      <div className="stamp">PART LABELS　/　模擬材料</div>
      <div className="hubbar">
        <h1>材料 QR 標籤</h1>
        <Link href="/admin/materials">回材料庫存 ↗</Link>
      </div>
      <p>
        選擇要列印的品項，也可下載單張 QR
        圖片。標籤只編入材料編號，不含車主與工單資料。
      </p>
      <Labels parts={labels} />
    </div>
  );
}
