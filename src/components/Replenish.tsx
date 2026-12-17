"use client";
import { useState } from "react";
import { money } from "@/lib/orders";
import type { useDemoDesk } from "./useDemoDesk";

const label = {
  shortage: "缺貨風險",
  belowSafety: "低於安全庫存",
  reorder: "建議補貨",
  ok: "充足",
} as const;

// Simulated purchase orders only. No supplier is contacted.
export function Replenish({
  data,
  busy,
  send,
}: Pick<ReturnType<typeof useDemoDesk>, "data" | "busy" | "send">) {
  const [all, setAll] = useState(false);
  const [note, setNote] = useState("");
  const plan = data?.replenish;
  if (!data?.store || !plan) return null;
  const version = (data.purchases?.length ?? 0) + data.store.movements.length;
  const open = (data.purchases ?? []).filter((p) => p.status === "ordered");
  const rows = all ? plan.rows : plan.rows.filter((r) => r.status !== "ok");
  const name = (id: string) => plan.rows.find((r) => r.id === id)?.name ?? id;
  async function order(id: string, qty: number) {
    if (await send({ action: "purchase", purchase: { op: "order", id, qty, version } }))
      setNote("已建立模擬採購單：" + name(id) + " × " + qty + "（未傳送給供應商）");
  }
  async function receive(id: string, materialId: string) {
    if (await send({ action: "purchase", purchase: { op: "receive", id, version } }))
      setNote(id + " 已到貨入庫：" + name(materialId));
  }
  return (
    <section className="panel" id="replenish">
      <div className="hubbar">
        <h2>安全庫存與補貨建議</h2>
        <div className="pills">
          <button aria-pressed={!all} onClick={() => setAll(false)}>
            需處理 {plan.flagged}
          </button>
          <button aria-pressed={all} onClick={() => setAll(true)}>
            全部 {plan.rows.length}
          </button>
        </div>
      </div>
      <p>
        依近 28 天模擬帳本與工單領料計算日均用量，安全庫存 = 1.65 × 用量標準差 × √交期（約 95% 服務水準）。
        已預約、已核准未領與待確認報價會先保留。建議採購金額 {money(plan.budget)}。
      </p>
      {note && <p role="status">{note}</p>}
      {!!open.length && (
        <div className="pills">
          {open.map((p) => (
            <button key={p.id} disabled={busy} onClick={() => receive(p.id, p.materialId)}>
              {p.id} · {name(p.materialId)} × {p.qty} · 到貨入庫
            </button>
          ))}
        </div>
      )}
      <div className="replenish" role="table" aria-label="補貨建議">
        <div role="row">
          <span role="columnheader">材料</span>
          <span role="columnheader">現有</span>
          <span role="columnheader">保留</span>
          <span role="columnheader">日均</span>
          <span role="columnheader">安全 / 再訂購</span>
          <span role="columnheader">狀態</span>
          <span role="columnheader">建議</span>
        </div>
        {rows.slice(0, 40).map((r) => (
          <div role="row" key={r.id}>
            <span role="cell">
              <b>{r.name}</b>
              <br />
              <small>
                {r.supplier} · 交期 {r.lead} 天{r.daysLeft !== null ? ` · 約可用 ${r.daysLeft} 天` : ""}
              </small>
            </span>
            <span role="cell">{r.onHand}</span>
            <span role="cell">
              {r.reserved}
              {r.onOrder ? ` · 在途 ${r.onOrder}` : ""}
            </span>
            <span role="cell">{r.mean}</span>
            <span role="cell">
              {r.safety} / {r.rop}
            </span>
            <span role="cell">
              <span className="stockstate" data-s={r.status}>
                {label[r.status]}
              </span>
            </span>
            <span role="cell">
              {r.suggest > 0 && !r.onOrder ? (
                <button
                  disabled={busy}
                  aria-label={`建立採購單 ${r.name} ${r.suggest}`}
                  onClick={() => order(r.id, r.suggest)}
                >
                  採購 {r.suggest} · {money(r.cost)}
                </button>
              ) : r.onOrder ? (
                <small>已下單</small>
              ) : (
                <small>—</small>
              )}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
