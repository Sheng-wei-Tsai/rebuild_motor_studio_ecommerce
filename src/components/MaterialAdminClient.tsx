"use client";
import { useEffect, useState } from "react";
import { materialParts, materialMovements } from "@/lib/materials-data";
import {
  buildWeeklyMaterialReport,
  filterMaterials,
  getLowStockAlerts,
} from "@/lib/materials";
import { type Change, type Inventory } from "@/lib/demo-stock";
import { MaterialImage } from "./MaterialImage";

import { useDemoDesk } from "./useDemoDesk";
import { Camera, decode } from "./OrderPick";
import { labelCode } from "@/lib/picking";
import { PartLabel } from "./PartLabel";
import { Replenish } from "./Replenish";
import { RoleGate } from "./RoleGate";
import Link from "next/link";

const types = {
  sale: "銷售",
  purchase: "進貨",
  use: "領料",
  adjustment: "盤點",
};
const initial = { materials: materialParts, movements: materialMovements };
export function MaterialAdminClient() {
  const { data, error, busy, send, needRole } = useDemoDesk(true, false, "owner");
  const store: Inventory = data?.store ?? initial;
  const ready = !!data?.store && !busy;
  const [id, setId] = useState("universal-wurth-10w40");
  const [type, setType] = useState<Change>("sale");
  const [amount, setAmount] = useState("1");
  const [order, setOrder] = useState("");
  const [status, setStatus] = useState("");
  const [camera, setCamera] = useState(false);
  const [reading, setReading] = useState(false);
  function selectCode(code: string) {
    setCamera(false);
    const found = store.materials.find((m) => labelCode(m.sku) === code);
    if (!found) {
      setStatus("找不到相符的材料標籤，未扣庫。");
      return;
    }
    setId(found.id);
    setType("use");
    setAmount("1");
    setOrder("");
    setStatus("已辨識 " + found.nameCn + "，請確認數量再按登記領料。");
  }
  async function scanFile(file: File) {
    setReading(true);
    try {
      if (file.size > 10 * 1024 * 1024) throw Error();
      const image = await createImageBitmap(file);
      try {
        selectCode((await decode(image, image.width, image.height)) ?? "");
      } finally {
        image.close();
      }
    } catch {
      setStatus("圖片無法辨識，請選擇 10 MB 內的清晰標籤圖片。");
    } finally {
      setReading(false);
    }
  }
  const [query, setQuery] = useState("");
  const [low, setLow] = useState(false);
  const [clock, setClock] = useState("2026-04-27");
  useEffect(() => {
    const tick = () => setClock(new Date().toISOString());
    tick();
  }, [store]);
  const part = store.materials.find((m) => m.id === id) ?? store.materials[0];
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
  async function save() {
    if (!amount) return setStatus("請輸入數量");
    setStatus("");
    const qty = Number(amount);
    if (
      !(await send({
        action: "stock",
        stock: { id, type, qty, order, version: store.movements.length },
      }))
    )
      return;
    const balance =
      type === "adjustment"
        ? qty
        : part.stockOnHand + (type === "purchase" ? qty : -qty);
    setAmount("1");
    setOrder("");
    setStatus(types[type] + "已登記，" + part.nameCn + " 目前庫存 " + balance);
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
      {data ? (
        <Replenish data={data} busy={busy} send={send} />
      ) : (
        !busy && (
          <RoleGate
            role="owner"
            needRole={needRole}
            busy={busy}
            login={() => send({ action: "login" })}
            note="登入後可登記庫存、查看安全庫存與建立模擬採購單。未登入時只顯示公開型錄的參考庫存。"
          />
        )
      )}
      <div className="inventory">
        <section className="panel" id="register">
          <div className="hubbar">
            <h2>登記庫存</h2>
            <Link href="/admin/orders">工單領料 ↗</Link>
          </div>
          <div className="stockscan">
            {camera ? (
              <Camera close={() => setCamera(false)} accept={selectCode} />
            ) : (
              <div className="pills">
                <button
                  disabled={!ready || reading}
                  onClick={() => {
                    setCamera(true);
                    setStatus("");
                  }}
                >
                  掃碼領料
                </button>
                <label className="pickfile">
                  讀取 QR 圖片
                  <input
                    type="file"
                    disabled={!ready || reading}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void scanFile(file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            )}
            <small>
              一般領料請掃碼。已開工單請從「工單領料」操作，避免重複登記。
            </small>
          </div>
          {error && <p role="alert">{error}</p>}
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
          <details>
            <summary>查看與下載材料 QR 標籤</summary>
            <PartLabel key={part.id} part={part} />
          </details>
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
          <button
            className="primary"
            disabled={!ready || camera || reading}
            onClick={save}
          >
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
