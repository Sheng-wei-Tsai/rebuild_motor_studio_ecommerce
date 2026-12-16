"use client";
import { useEffect, useState } from "react";
import { materialParts, materialMovements } from "@/lib/materials-data";
import {
  buildWeeklyMaterialReport,
  filterMaterials,
  getLowStockAlerts,
} from "@/lib/materials";
import { changeStock, type Change, type Inventory } from "@/lib/demo-stock";
import { MaterialImage } from "./MaterialImage";

const types = {
  sale: "銷售",
  purchase: "進貨",
  use: "領料",
  adjustment: "盤點",
};
const initial = { materials: materialParts, movements: materialMovements };
const key = "hfd-demo-stock-v1";
export function MaterialAdminClient() {
  const [store, setStore] = useState<Inventory>(initial);
  const [id, setId] = useState("universal-wurth-10w40");
  const [type, setType] = useState<Change>("sale");
  const [amount, setAmount] = useState("1");
  const [order, setOrder] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [low, setLow] = useState(false);
  const [ready, setReady] = useState(false);
  const [clock, setClock] = useState("2026-04-27");
  useEffect(() => {
    const restore = () => {
      try {
        const saved = sessionStorage.getItem(key);
        if (saved) setStore(JSON.parse(saved));
      } catch {
        setStatus("本機儲存無法使用");
      }
      setClock(new Date().toISOString());
      setReady(true);
    };
    restore();
  }, []);
  const part = store.materials.find((m) => m.id === id)!;
  const alerts = getLowStockAlerts(store.materials);
  const report = buildWeeklyMaterialReport(
    store.materials,
    store.movements,
    new Date(clock),
  );
  const list = filterMaterials(
    low ? alerts.map((a) => a.material) : store.materials,
    { search: query },
  );
  function save() {
    if (!amount) return setStatus("請輸入數量");
    const now = new Date();
    const result = changeStock(store, id, type, Number(amount), order, now);
    if (typeof result === "string") return setStatus(result);
    try {
      sessionStorage.setItem(key, JSON.stringify(result));
    } catch {
      return setStatus("無法儲存，未登記");
    }
    setStore(result);
    setClock(now.toISOString());
    setAmount("1");
    setOrder("");
    setStatus(
      types[type] +
        "已登記，" +
        part.nameCn +
        " 目前庫存 " +
        result.materials.find((m) => m.id === id)!.stockOnHand,
    );
  }
  return (
    <>
      <div className="pills">
        <button aria-pressed={!low} onClick={() => setLow(false)}>
          全部材料 {store.materials.length}
        </button>
        <button
          aria-pressed={low}
          onClick={() => {
            setLow(true);
            setQuery("");
          }}
        >
          需要叫貨 {alerts.length}
        </button>
        <button
          onClick={() => document.getElementById("report")?.scrollIntoView()}
        >
          每週銷售報表 ↓
        </button>
      </div>
      <div className="inventory">
        <section className="panel" id="register">
          <h2>登記庫存</h2>
          <div className="pills">
            {(Object.keys(types) as Change[]).map((t) => (
              <button
                key={t}
                aria-pressed={type === t}
                onClick={() => {
                  setType(t);
                  setAmount(t === "adjustment" ? "" : "1");
                  setStatus("");
                }}
              >
                {types[t]}
              </button>
            ))}
          </div>
          <label htmlFor="part-choice">材料</label>
          <select
            id="part-choice"
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setStatus("");
              setAmount(type === "adjustment" ? "" : "1");
            }}
          >
            {store.materials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nameCn}
              </option>
            ))}
          </select>
          <div className="hubbar">
            <b>現有 {part.stockOnHand}</b>
            <small>庫位 {part.location}</small>
          </div>
          <label>
            {type === "adjustment" ? "盤點後實際數量" : "數量"}
            <input
              type="number"
              min={type === "adjustment" ? 0 : 1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            工單號（選填）
            <input
              maxLength={30}
              autoComplete="off"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
            />
          </label>
          <button className="primary" disabled={!ready} onClick={save}>
            登記{types[type]}
          </button>
          {status && <p role="status">{status}</p>}
          <h3>最近異動</h3>
          {store.movements
            .slice(-3)
            .reverse()
            .map((m, i) => (
              <p key={i}>
                {store.materials.find((p) => p.id === m.materialId)?.nameCn} ·{" "}
                {m.note ||
                  {
                    sale: "銷售",
                    purchase: "進貨",
                    adjustment: "盤點",
                    reservation: "預留",
                  }[m.type]}{" "}
                {m.type === "sale" ? -m.quantity : m.quantity}{" "}
                {m.serviceOrderId}
              </p>
            ))}
        </section>
        <section>
          <input
            type="search"
            aria-label="搜尋材料"
            placeholder="搜尋材料、車型、原廠料號"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {low && (
            <details className="panel">
              <summary>LINE 叫料清單預覽（未傳送）</summary>
              {alerts.map((a) => (
                <p key={a.material.id}>
                  {a.material.supplierName} · {a.material.nameCn} ×{" "}
                  {a.suggestedOrderQuantity}
                </p>
              ))}
            </details>
          )}
          {!list.length && <p>沒有符合的材料</p>}
          {list.map((m) => (
            <article key={m.id} className="panel part">
              <MaterialImage material={{ ...m, imageUrl: undefined }} />
              <div>
                <small>
                  {m.sku}　·　{m.location}
                </small>
                <h3>{m.nameCn}</h3>
                <span
                  className={m.stockOnHand <= m.reorderPoint ? "warning" : ""}
                >
                  {m.stockOnHand <= m.reorderPoint ? "僅剩 " : "庫存 "}
                  {m.stockOnHand}　安全量 {m.reorderPoint}
                </span>
                <details>
                  <summary>規格與叫貨</summary>
                  {m.oemPartNumber} · 售價 NT$ {m.retailTwd}
                  <p>{m.fitments.map((f) => f.model).join(" / ")}</p>
                  {m.supplierName} · 建議進貨 {m.reorderQuantity}
                  {m.imageUrl && (
                    <a href={m.imageUrl} target="_blank" rel="noreferrer">
                      {" "}
                      查看實圖
                    </a>
                  )}
                </details>
              </div>
              <button
                onClick={() => {
                  setId(m.id);
                  setAmount("1");
                  setType(m.stockOnHand <= m.reorderPoint ? "purchase" : "use");
                  setStatus("");
                  document.getElementById("register")?.scrollIntoView();
                }}
              >
                選用
              </button>
            </article>
          ))}
        </section>
      </div>
      <section id="report" className="panel">
        <h2>每週銷售報表</h2>
        <p>
          {report.from} — {report.to}　營收 NT$ {report.totalRevenueTwd}　毛利
          NT$ {report.totalGrossProfitTwd}
        </p>
        {report.rows
          .filter((r) => r.soldQuantity)
          .map((r) => (
            <p key={r.material.id}>
              {r.material.nameCn} · 售出 {r.soldQuantity} · NT$ {r.revenueTwd}
            </p>
          ))}
      </section>
    </>
  );
}
