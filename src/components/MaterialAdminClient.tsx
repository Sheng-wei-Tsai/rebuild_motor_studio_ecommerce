"use client";

import { FormEvent, useMemo, useState } from "react";
import { filterMaterials } from "@/lib/materials";
import type { LowStockAlert, MaterialBrand, MaterialCategory, MaterialPart, WeeklyMaterialReport } from "@/types/materials";
import { MaterialImage } from "@/components/MaterialImage";

type Snapshot = {
  materials: MaterialPart[];
  lowStockAlerts: LowStockAlert[];
  weeklyReport: WeeklyMaterialReport;
};

const brands: Array<MaterialBrand | "ALL"> = ["ALL", "SYM", "KYMCO", "YAMAHA", "HONDA", "SUZUKI", "VESPA", "KOSO", "MICHELIN_BELT", "UNIVERSAL"];
const categories: Array<MaterialCategory | "ALL"> = [
  "ALL",
  "engine-oil",
  "engine",
  "filter",
  "spark-plug",
  "brake",
  "transmission",
  "battery",
  "tire",
  "electrical",
  "cable",
  "body",
  "fastener",
];

export function MaterialAdminClient({ initialSnapshot }: { initialSnapshot: Snapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [brand, setBrand] = useState<string>("ALL");
  const [category, setCategory] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const materials = useMemo(() => (
    filterMaterials(snapshot.materials, { brand, category, search })
  ), [snapshot.materials, brand, category, search]);

  async function refreshSnapshot() {
    const response = await fetch("/api/admin/materials");
    const nextSnapshot = await response.json() as Snapshot;
    setSnapshot(nextSnapshot);
  }

  async function handleSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");
    setError("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = {
      materialId: String(formData.get("materialId") ?? ""),
      quantity: Number(formData.get("quantity") ?? 0),
      serviceOrderId: String(formData.get("serviceOrderId") ?? ""),
      note: String(formData.get("note") ?? ""),
    };

    const response = await fetch("/api/admin/materials/sale", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json() as { ok: boolean; error?: string };

    if (!result.ok) {
      setError(result.error ?? "銷售登記失敗");
      return;
    }

    setStatus("銷售已登記，庫存與週報已更新。");
    form.reset();
    await refreshSnapshot();
  }

  return (
    <div className="grid" style={{ gap: "1.5rem" }}>
      <section className="grid grid-4">
        <div className="card" style={{ padding: "1rem" }}>
          <div className="eyebrow">材料 SKU</div>
          <strong style={{ fontSize: "2rem" }}>{snapshot.materials.length}</strong>
        </div>
        <div className="card" style={{ padding: "1rem" }}>
          <div className="eyebrow">低庫存</div>
          <strong style={{ color: "var(--red)", fontSize: "2rem" }}>{snapshot.lowStockAlerts.length}</strong>
        </div>
        <div className="card" style={{ padding: "1rem" }}>
          <div className="eyebrow">本週營收</div>
          <strong style={{ fontSize: "2rem" }}>NT$ {snapshot.weeklyReport.totalRevenueTwd.toLocaleString()}</strong>
        </div>
        <div className="card" style={{ padding: "1rem" }}>
          <div className="eyebrow">本週毛利</div>
          <strong style={{ fontSize: "2rem" }}>NT$ {snapshot.weeklyReport.totalGrossProfitTwd.toLocaleString()}</strong>
        </div>
      </section>

      <section className="card" style={{ padding: "1rem" }}>
        <div className="eyebrow">即時銷售扣庫存</div>
        <form className="grid grid-4" onSubmit={handleSale} style={{ alignItems: "end", marginTop: "0.75rem" }}>
          <div className="field">
            <label htmlFor="materialId">材料</label>
            <select id="materialId" name="materialId" defaultValue="universal-wurth-10w40">
              {snapshot.materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.sku} · {material.nameCn} · 庫存 {material.stockOnHand}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="quantity">數量</label>
            <input id="quantity" name="quantity" type="number" min="1" defaultValue="1" />
          </div>
          <div className="field">
            <label htmlFor="serviceOrderId">工單號</label>
            <input id="serviceOrderId" name="serviceOrderId" placeholder="SO-20260427-001" />
          </div>
          <button className="button button-red" type="submit">登記銷售</button>
        </form>
        {status && <div className="status" role="status" style={{ marginTop: "1rem" }}>{status}</div>}
        {error && <div className="error" style={{ marginTop: "1rem" }}>{error}</div>}
      </section>

      <section className="card" style={{ padding: "1rem" }}>
        <div style={{ alignItems: "end", display: "flex", flexWrap: "wrap", gap: "1rem", justifyContent: "space-between" }}>
          <div>
            <div className="eyebrow">低庫存提醒</div>
            <h2 style={{ fontFamily: "var(--f-serif)", margin: "0.25rem 0" }}>僅剩三個或低於安全庫存就提醒叫料</h2>
          </div>
        </div>
        <div className="grid grid-3" style={{ marginTop: "1rem" }}>
          {snapshot.lowStockAlerts.slice(0, 6).map((alert) => (
            <article className="card" key={alert.material.id} style={{ borderColor: "var(--red)", padding: "1rem" }}>
              <span className="chip" style={{ color: "var(--red)" }}>僅剩 {alert.material.stockOnHand}</span>
              <h3 style={{ marginBottom: "0.25rem" }}>{alert.material.nameCn}</h3>
              <p style={{ color: "var(--ink-soft)" }}>{alert.material.sku} · 安全庫存 {alert.material.reorderPoint}</p>
              <strong>建議叫貨 {alert.suggestedOrderQuantity} {alert.material.unit}</strong>
            </article>
          ))}
        </div>
      </section>

      <section className="card" style={{ padding: "1rem" }}>
        <div className="eyebrow">搜尋材料資料庫</div>
        <div className="grid grid-3" style={{ marginTop: "1rem" }}>
          <div className="field">
            <label htmlFor="brand-filter">廠牌</label>
            <select id="brand-filter" value={brand} onChange={(event) => setBrand(event.target.value)}>
              {brands.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="category-filter">類別</label>
            <select id="category-filter" value={category} onChange={(event) => setCategory(event.target.value)}>
              {categories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="material-search">搜尋</label>
            <input id="material-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="料號、SKU、車款、材料名稱" />
          </div>
        </div>
      </section>

      <section className="grid">
        {materials.map((material) => (
          <article className="card" key={material.id} style={{ display: "grid", gap: "1rem", gridTemplateColumns: "96px 1fr auto", padding: "1rem" }}>
            <MaterialImage material={material} />
            <div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.5rem" }}>
                <span className="chip">{material.brand}</span>
                <span className="chip">{material.sku}</span>
                <span className="chip" style={{ color: material.sourceStatus === "needs-verification" ? "var(--red)" : "var(--olive)" }}>{material.sourceStatus}</span>
                {material.imageUrl && <span className="chip">real image</span>}
              </div>
              <h3 style={{ fontFamily: "var(--f-serif)", fontSize: "1.35rem", margin: 0 }}>{material.nameCn}</h3>
              <p style={{ color: "var(--gray-oil)", fontFamily: "var(--f-condensed)", letterSpacing: "0.08em", marginTop: "0.25rem" }}>{material.nameEn}</p>
              <p><strong>原廠料號：</strong>{material.oemPartNumber}</p>
              <p><strong>適用車款：</strong>{material.fitments.map((fitment) => `${fitment.brand} ${fitment.model} ${fitment.yearRange}`).join(" / ")}</p>
              <p><strong>資料來源：</strong>{material.dataSourceName ?? "待補資料來源"} · 圖片狀態 {material.imageLicenseStatus ?? "尚未使用實圖"}</p>
              <a href={material.sourceUrl} target="_blank" rel="noreferrer">來源 catalog / 商品頁</a>
            </div>
            <div style={{ minWidth: 160, textAlign: "right" }}>
              <div className="price" style={{ color: material.stockOnHand <= material.reorderPoint ? "var(--red)" : "var(--ink)" }}>
                庫存 {material.stockOnHand}
              </div>
              <p style={{ color: "var(--gray-oil)" }}>安全 {material.reorderPoint} · 叫貨 {material.reorderQuantity}</p>
              <p>售價 NT$ {material.retailTwd.toLocaleString()}</p>
              <p>庫位 {material.location}</p>
            </div>
          </article>
        ))}
      </section>

      <section className="card" style={{ padding: "1rem" }}>
        <div className="eyebrow">每週銷售報表</div>
        <h2 style={{ fontFamily: "var(--f-serif)", marginTop: "0.25rem" }}>
          {snapshot.weeklyReport.from} - {snapshot.weeklyReport.to}
        </h2>
        <div style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", minWidth: 760, width: "100%" }}>
            <thead>
              <tr style={{ borderBottom: "1.5px solid var(--ink)", textAlign: "left" }}>
                <th style={{ padding: "0.75rem" }}>材料</th>
                <th style={{ padding: "0.75rem" }}>售出</th>
                <th style={{ padding: "0.75rem" }}>營收</th>
                <th style={{ padding: "0.75rem" }}>毛利</th>
                <th style={{ padding: "0.75rem" }}>期末庫存</th>
                <th style={{ padding: "0.75rem" }}>狀態</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.weeklyReport.rows.map((row) => (
                <tr key={row.material.id} style={{ borderBottom: "1px solid var(--gray-line)" }}>
                  <td style={{ padding: "0.75rem" }}>{row.material.nameCn}<br /><span className="eyebrow">{row.material.sku}</span></td>
                  <td style={{ padding: "0.75rem" }}>{row.soldQuantity}</td>
                  <td style={{ padding: "0.75rem" }}>NT$ {row.revenueTwd.toLocaleString()}</td>
                  <td style={{ padding: "0.75rem" }}>NT$ {row.grossProfitTwd.toLocaleString()}</td>
                  <td style={{ padding: "0.75rem" }}>{row.endingStock}</td>
                  <td style={{ padding: "0.75rem" }}>{row.needsReorder ? "需叫料" : "正常"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
