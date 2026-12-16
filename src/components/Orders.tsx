"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { bikes } from "@/lib/demo-line";
import {
  catalog,
  closed,
  money,
  photos,
  stages,
  total,
  type OrderCommand,
  type Item,
  type Order,
} from "@/lib/orders";
import { OrderPick } from "./OrderPick";
import type { MaterialPart } from "@/types/materials";
import { useDemoDesk } from "./useDemoDesk";

function Quote({
  initial = [],
  busy,
  save,
  cancel,
  extra,
}: {
  initial?: Item[];
  busy: boolean;
  save: (items: Item[]) => void;
  cancel: () => void;
  extra: boolean;
}) {
  const [counts, setCounts] = useState(
    catalog.map((_, i) => initial.find((line) => line.part === i)?.qty ?? 0),
  );
  const lines = counts
    .map((qty, part) => ({ qty, part }))
    .filter((line) => line.qty);
  return (
    <div className="quoteform">
      <h3>{extra ? "追加工項" : "選擇工項與數量"}</h3>
      {catalog.map((item, i) => (
        <label className="orderrow" key={item.name}>
          <b>{item.name}</b>
          <span>{money(item.price)}</span>
          <select
            aria-label={item.name + " 數量"}
            disabled={busy}
            value={counts[i]}
            onChange={(e) =>
              setCounts(
                counts.map((q, k) => (k === i ? Number(e.target.value) : q)),
              )
            }
          >
            {Array.from({ length: 11 }, (_, n) => (
              <option value={n} key={n}>
                {n ? "× " + n : "未選"}
              </option>
            ))}
          </select>
        </label>
      ))}
      <div className="hubbar">
        <h3>小計　{money(total(lines))}</h3>
        <div className="pills">
          <button disabled={busy} onClick={cancel}>
            取消
          </button>
          <button
            className="primary"
            disabled={!lines.length || busy}
            onClick={() => save(lines)}
          >
            {extra ? "送出追加報價" : "送出報價"}
          </button>
        </div>
      </div>
    </div>
  );
}
function Detail({
  order,
  materials,
  owner,
  busy,
  submit,
}: {
  order: Order;
  materials?: MaterialPart[];
  owner: boolean;
  busy: boolean;
  submit: (cmd: OrderCommand) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [consent, setConsent] = useState(false);
  const [cancel, setCancel] = useState(false);
  const stage = order.stage;
  const price = total(order.approved);
  const proposed = total(order.pending);
  const waiting = stage === "quote" || stage === "extra";
  const bike = bikes[order.bike];
  const send = (op: OrderCommand["op"], other: Partial<OrderCommand> = {}) =>
    submit({ op, id: order.id, version: order.log.length, ...other });
  const steps = ["報價", "已授權", "施工", "取車", "交車"];
  const active = ["quote", "approved", "working", "ready", "done"].indexOf(
    stage === "extra" ? "working" : stage === "revise" ? "quote" : stage,
  );
  return (
    <article className="panel worksheet">
      <div className="hubbar">
        <div>
          <small>
            {order.id}　/　進場 {order.km.toLocaleString("en-US")} km
          </small>
          <h2>{bike.name}</h2>
        </div>
        <Image src={bike.image} width={136} height={94} alt={bike.name} />
      </div>
      {active >= 0 && (
        <ol className="ordersteps">
          {steps.map((step, i) => (
            <li
              key={step}
              className={i <= active ? "reached" : ""}
              aria-current={i === active ? "step" : undefined}
            >
              {step}
            </li>
          ))}
        </ol>
      )}
      <div className="hubbar">
        <h3>{stages[stage]}</h3>
        <strong>
          {stage === "cancelled" || stage === "revise"
            ? ""
            : money(price + proposed)}
        </strong>
      </div>
      {!!order.approved.length && <b>已授權 · {money(price)}</b>}
      {[order.approved, order.pending].map(
        (lines, k) =>
          lines.length > 0 && (
            <div key={k}>
              {k === 1 && (
                <b className="warning">
                  {stage === "extra"
                    ? "追加項目"
                    : stage === "revise"
                      ? "退回的報價"
                      : "待授權項目"}{" "}
                  · {money(proposed)}
                </b>
              )}
              {lines.map(({ part, qty }, n) => (
                <div className="orderrow" key={n}>
                  <span>{catalog[part].name}</span>
                  <small>
                    {money(catalog[part].price)} × {qty}
                  </small>
                  <b>{money(catalog[part].price * qty)}</b>
                </div>
              ))}
            </div>
          ),
      )}
      {owner ? (
        <>
          {materials &&
            ["approved", "working", "extra", "ready", "done"].includes(
              stage,
            ) && (
              <OrderPick
                order={order}
                materials={materials}
                busy={busy}
                move={(op, code) => send(op, { code })}
              />
            )}
          {waiting && <p>等車主確認後再繼續。可切至車主視角試用。</p>}
          {(stage === "quote" || stage === "revise" || stage === "approved") &&
            !editing && (
              <div className="pills">
                {stage === "revise" && (
                  <button onClick={() => setEditing(true)}>修改報價</button>
                )}
                <button
                  disabled={busy}
                  onClick={() => (cancel ? send("cancel") : setCancel(true))}
                >
                  {cancel ? "確認取消並退料" : "取消工單"}
                </button>
                {cancel && (
                  <button onClick={() => setCancel(false)}>保留工單</button>
                )}
              </div>
            )}
          {stage === "approved" && (
            <button
              disabled={busy}
              className="primary"
              onClick={() => send("begin")}
            >
              開始施工
            </button>
          )}
          {stage === "working" && !editing && (
            <>
              <div className="pills">
                <button disabled={busy} onClick={() => setEditing(true)}>
                  追加工項
                </button>
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => send("finish")}
                >
                  完工待取車
                </button>
              </div>
              <details>
                <summary>附上施工照片（示意）</summary>
                <div className="pills">
                  {photos.map((p, i) => (
                    <button
                      key={p.src}
                      disabled={busy || order.pictures.includes(i)}
                      onClick={() => send("photo", { photo: i })}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </details>
            </>
          )}
          {editing && (
            <Quote
              extra={stage === "working"}
              initial={stage === "revise" ? order.pending : []}
              busy={busy}
              save={(items) =>
                send(stage === "working" ? "extra" : "quote", { items })
              }
              cancel={() => setEditing(false)}
            />
          )}
          {stage === "ready" && (
            <button
              disabled={busy}
              className="primary"
              onClick={() => send("deliver")}
            >
              確認交車
            </button>
          )}
        </>
      ) : waiting ? (
        <div className="approvebox">
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />{" "}
            我已確認{stage === "extra" ? "追加" : "本次"}項目與金額{" "}
            {money(proposed)}
          </label>
          <div className="pills">
            <button
              disabled={!consent || busy}
              className="primary"
              onClick={() => send("approve")}
            >
              {stage === "extra" ? "同意追加" : "同意報價"}
            </button>
            <button disabled={busy} onClick={() => send("reject")}>
              {stage === "extra" ? "拒絕追加" : "請店主重估"}
            </button>
          </div>
        </div>
      ) : (
        <p>
          {
            {
              revise: "已請店主重新報價。",
              approved: "已確認金額，等待開工。",
              working: "施工中，若有追加費用會先請您確認。",
              ready: "愛車已完工，可以取車了。",
              done: "已交車，紀錄已加入我的車庫。",
              cancelled: "工單已取消。",
            }[stage]
          }
        </p>
      )}
      {!!order.pictures.length && (
        <>
          <h3>施工照片 · 示意</h3>
          <div className="pills">
            {order.pictures.map((i) => (
              <a key={i} href={photos[i].src} target="_blank" rel="noreferrer">
                <Image
                  width={140}
                  height={100}
                  src={photos[i].src}
                  alt={photos[i].name}
                />
              </a>
            ))}
          </div>
        </>
      )}
      <h3>工單紀錄</h3>
      {order.log
        .slice()
        .reverse()
        .map((entry, i) => (
          <div key={i} className="orderlog">
            <small>
              {new Date(entry.at).toLocaleString("zh-TW", {
                timeZone: "Asia/Taipei",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              })}
            </small>
            {entry.note}
          </div>
        ))}
    </article>
  );
}
export function Orders({ owner }: { owner: boolean }) {
  const { data, busy, error, send } = useDemoDesk(owner);
  const [selected, setSelected] = useState(() =>
    typeof window === "undefined" ? "" : window.location.hash.slice(1),
  );
  const [creating, setCreating] = useState(false);
  const [bike, setBike] = useState(1);
  const orders = data?.book.orders ?? [];
  const openBike = (i: number) =>
    !orders.some((o) => o.bike === i && !closed(o));
  const order = orders.find((o) => o.id === selected) ?? orders[0];
  const available = bikes.findIndex((_, i) => openBike(i));
  return (
    <div className="hub container orderdesk">
      <div className="stamp">
        {owner ? "SERVICE DESK" : "MY SERVICE"}　/　模擬工單
      </div>
      <div className="hubbar">
        <h1>{owner ? "數位工單" : "我的工單"}</h1>
        <div className="pills">
          <Link
            href={
              (owner ? "/orders" : "/admin/orders") +
              (order ? "#" + order.id : "")
            }
          >
            {owner ? "切換車主視角" : "切換店主視角"} ↗
          </Link>
          {owner && <Link href="/workshop">3D 維修現場 ↗</Link>}
          <Link href="/line">LINE 圖文選單 ↗</Link>
        </div>
      </div>
      <p>
        同一瀏覽器可切換兩個示範角色。開工與核准追加時會扣模擬庫存，不會收款。
      </p>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      {!data ? (
        <section className="panel">
          <h2>試用數位工單</h2>
          <p>登入後會提供一張待確認的範例工單。登出或一小時後清除。</p>
          <button
            disabled={busy}
            className="primary"
            onClick={() => send({ action: "login" })}
          >
            使用模擬帳號登入
          </button>
        </section>
      ) : (
        <div className="ordergrid">
          <aside>
            {owner && (
              <button
                className="primary"
                disabled={available < 0 || busy}
                onClick={() => {
                  setCreating(true);
                  setBike(available);
                }}
              >
                {available < 0 ? "所有車輛皆有工單" : "＋ 新增工單"}
              </button>
            )}
            {orders.map((o) => (
              <button
                key={o.id}
                aria-pressed={!creating && o === order}
                onClick={() => {
                  setSelected(o.id);
                  setCreating(false);
                }}
              >
                <span>
                  {o.id}　·　{stages[o.stage]}
                </span>
                <b>{bikes[o.bike].name}</b>
              </button>
            ))}
            <Link href="/line">
              {data.book.orderAlerts
                ? "已開啟 LINE 工單提醒"
                : "設定 LINE 工單提醒"}{" "}
              →
            </Link>
          </aside>
          {creating && owner ? (
            <article className="panel">
              <h2>新增工單</h2>
              <label>
                車輛　
                <select
                  aria-label="車輛"
                  value={bike}
                  onChange={(e) => setBike(Number(e.target.value))}
                >
                  {bikes.map((b, i) => (
                    <option key={i} value={i} disabled={!openBike(i)}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <Quote
                busy={busy}
                extra={false}
                cancel={() => setCreating(false)}
                save={async (items) => {
                  if (
                    await send({
                      action: "order",
                      command: { op: "create", bike, items },
                    })
                  ) {
                    setSelected("");
                    setCreating(false);
                  }
                }}
              />
            </article>
          ) : (
            order && (
              <Detail
                key={data.demoId + order.id + ":" + order.log.length}
                owner={owner}
                order={order}
                materials={data.store?.materials}
                busy={busy}
                submit={(command) => send({ action: "order", command })}
              />
            )
          )}
        </div>
      )}
    </div>
  );
}
