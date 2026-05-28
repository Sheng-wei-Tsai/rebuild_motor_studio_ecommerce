import type { Metadata } from "next";
import { MaterialAdminClient } from "@/components/MaterialAdminClient";
import { getMaterialAdminSnapshot } from "@/lib/material-store";

export const metadata: Metadata = {
  title: "材料庫存後台",
  description: "好發達車業材料庫存、銷售統計、低庫存叫料提醒與週報。",
};

export default async function MaterialAdminPage() {
  const snapshot = await getMaterialAdminSnapshot();

  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">Owner Admin · Materials</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>材料庫存後台</h1>
          <p className="lead">
            管理機車材料、原廠料號狀態、適用車款、即時銷售扣庫存、低庫存叫料提醒與每週銷售報表。
          </p>
          <p className="card" style={{ padding: "1rem" }}>
            目前是 prototype admin，尚未加登入權限。正式上線前需要接資料庫與老闆帳號權限。
          </p>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <MaterialAdminClient initialSnapshot={snapshot} />
        </div>
      </section>
    </>
  );
}
