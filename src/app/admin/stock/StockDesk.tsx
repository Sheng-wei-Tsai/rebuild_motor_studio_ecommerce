"use client";

import Link from "next/link";
import { useMemo, useState, useRef, useEffect, type FormEvent } from "react";
import "./stock.css";

type Part = {
  brand: string;
  no: string;
  item: string;
  model: string;
  source: string;
  url: string;
  series: string;
  /** In the shop's old ledger, but not in the manufacturer catalog. */
  retired?: boolean;
};
type Balance = {
  ref: string;
  item: string;
  retired: boolean;
  on_hand: number;
  value: string;
  avg_cost: string | null;
};
type Order = { wo: string; brand: string; model: string; status: string };
type Entry = {
  id: number;
  at: string;
  kind: string;
  part_no: string;
  brand: string;
  qty: number;
  cost_cents: number;
  doc_no: string;
  supplier: string;
  wo: string;
  user: string;
  note: string;
};
type Price = {
  supplier: string;
  paid?: number;
  purchased?: string;
  quote?: number;
  quoted?: string;
  price: number;
};
type Rule = { minimum: number; target: number };
type Book = {
  rules: Record<string, Rule>;
  prices: Record<string, Price[]>;
  low: (Rule & { ref: string; item: string; have: number; need: number })[];
  stock: Balance[];
  orders: Order[];
  ledger: Entry[];
  user: string;
};
const brands: Record<string, string> = {
  SYM: "三陽",
  KYMCO: "光陽",
  SUZUKI: "台鈴",
  YAMAHA: "山葉",
};
const actions: Record<string, string> = {
  receive: "進貨",
  quote: "登錄報價",
  rule: "補貨設定",
  count: "盤點",
  open_wo: "開工單",
  issue: "領料",
  sell_off: "出清",
  return_part: "退料",
  close_wo: "結案",
};
// An old part number is only counted and sold off. The ledger refuses the rest as well.
const oldActions = ["count", "sell_off", "return_part", "close_wo"];
const offered = (p: Part) =>
  Object.entries(actions).filter(([k]) =>
    p.retired ? oldActions.includes(k) : k !== "sell_off",
  );
const oldNote = "舊料號，不在台灣原廠目錄。只能盤點與出清，不能進貨。";
const kinds = {
  ...actions,
  wo_open: "開工單",
  wo_close: "結案",
  return: "退料",
};
const norm = (s: string) =>
  s.normalize("NFKC").toUpperCase().replace(/[\s-]/g, "");
const cash = (n: number | string) =>
  "$" + Number(n).toLocaleString("zh-TW", { maximumFractionDigits: 2 });
const refOf = (p: Part) => p.brand + ":" + p.no.toUpperCase();

export default function StockDesk({ rows }: { rows: Part[] }) {
  const [work, setWork] = useState("");
  const [brand, setBrand] = useState(""),
    [text, setText] = useState(""),
    [filter, setFilter] = useState("");
  const [book, setBook] = useState<Book | null>(null),
    [limit, setLimit] = useState(24);
  const [selection, select] = useState<Part[]>([]),
    [index, setIndex] = useState(0);
  const [action, setAction] = useState("receive"),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const [busy, setBusy] = useState(false),
    [history, setHistory] = useState(false);
  const [opened, setOpened] = useState(false);
  const modal = useRef<HTMLDialogElement>(null),
    token = useRef(""),
    requestId = useRef("");
  const [restock, setRestock] = useState(false);
  const item = selection[index];
  const rule = item && book?.rules[refOf(item)];
  const offers = item && book?.prices[refOf(item)];
  const pending = item && book?.low.find((r) => r.ref === refOf(item));
  const balances = useMemo(
    () => new Map(book?.stock.map((b) => [b.ref, b])),
    [book],
  );
  const activeOrder = book?.orders.find(
    (o) => o.wo === work && o.status === "open",
  );
  const parts = useMemo(
    () => [
      ...rows,
      ...(book?.stock ?? [])
        .filter((b) => b.retired)
        .map((b): Part => {
          const cut = b.ref.indexOf(":");
          return {
            brand: b.ref.slice(0, cut),
            no: b.ref.slice(cut + 1),
            item: b.item,
            model: "",
            source: "舊料號",
            url: "",
            series: "",
            retired: true,
          };
        }),
    ],
    [rows, book],
  );
  // A work order opened for a model that left the catalog can still be finished.
  const oldOrder =
    !!activeOrder &&
    !rows.some(
      (p) => p.brand === activeOrder.brand && p.model === activeOrder.model,
    );
  const results = useMemo(() => {
    const terms = text.trim().split(/\s+/).map(norm);
    const found = new Map<string, Part[]>();
    for (const p of parts) {
      const ref = refOf(p),
        b = balances.get(ref);
      if (
        activeOrder &&
        (p.retired
          ? !oldOrder
          : p.brand !== activeOrder.brand || p.model !== activeOrder.model)
      )
        continue;
      if (brand && brand !== p.brand) continue;
      if (
        (filter === "on" && !b?.on_hand) ||
        (filter === "zero" && b?.on_hand !== 0) ||
        (filter === "none" && b)
      )
        continue;
      const str = norm(
        [
          p.brand,
          brands[p.brand],
          p.no,
          p.item,
          p.series,
          p.model,
          p.source,
        ].join("|"),
      );
      if (!terms.every((t) => str.includes(t))) continue;
      if (!found.has(ref)) found.set(ref, []);
      found.get(ref)!.push(p);
    }
    return [...found.values()].sort(
      (a, b) =>
        Number(balances.has(refOf(b[0]))) - Number(balances.has(refOf(a[0]))),
    );
  }, [parts, text, brand, filter, balances, activeOrder, oldOrder]);
  const openOrders =
    book?.orders.filter(
      (o) =>
        o.status === "open" &&
        (item?.retired || (o.brand === item?.brand && o.model === item?.model)),
    ) ?? [];
  function clear() {
    token.current = "";
    setBook(null);
    setRestock(false);
    setText("");
    setWork("");
    select([]);
    setHistory(false);
    setFilter("");
    modal.current?.close();
  }
  useEffect(() => {
    if (!book) return;
    const timeout = setTimeout(() => {
      clear();
      setNotice("帳本已自動上鎖，請重新登入。");
    }, 15 * 60000);
    return () => clearTimeout(timeout);
  }, [!!book]); // eslint-disable-line react-hooks/exhaustive-deps
  function show(parts: Part[]) {
    select(parts);
    setIndex(0);
    setAction(
      !parts.length
        ? "login"
        : parts[0].retired
          ? "count"
          : activeOrder
            ? "issue"
            : "receive",
    );
    setError("");
    setNotice("");
    requestId.current = crypto.randomUUID();
    setOpened(true);
    modal.current?.showModal();
  }
  async function send(op: string, fields: Record<string, unknown> = {}) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    const payload =
      op === "login"
        ? { action: op, ...fields }
        : { action: op, token: token.current, fields };
    if (op === "logout") clear();
    try {
      const res = await fetch("/api/local-stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (op === "logout") return;
      if (!res.ok) {
        if (res.status === 401 && op !== "login") clear();
        throw new Error(data.error);
      }
      if (data.token) token.current = data.token;
      if (!data.token && !token.current) return;
      if (op === "close_wo") setWork("");
      setBook(data);
      modal.current?.close();
      setNotice(
        data.duplicate
          ? "這筆異動已入帳，未重複處理。"
          : op === "login"
            ? "已登入店主帳本"
            : op === "read"
              ? "已更新帳本"
              : actions[op] + "完成",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "無法連線，請重試。");
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields: Record<string, unknown> = Object.fromEntries(
      new FormData(e.currentTarget),
    );
    if (action !== "login") {
      Object.assign(fields, {
        ref: refOf(item),
        model: item.model,
        brand: item.brand,
        request_id: requestId.current,
      });
      for (const name of ["qty", "counted", "minimum", "target"])
        if (name in fields) fields[name] = Number(fields[name]);
    }
    if (action === "login") e.currentTarget.reset();
    void send(action, fields);
  }
  const amount =
    book?.stock.reduce(
      (sum, b) => sum + Math.round(Number(b.value) * 100),
      0,
    ) ?? 0;
  const label = book ? "帳面數量" : "適用車型";
  const visibleError = error && <p role="alert">{error}</p>;
  const loggedIn = !!book;
  return (
    <div className="container desk">
      <div className="deskTop">
        <div>
          <Link href="/admin">← 店主工作台</Link>
          <h1>材料查詢與庫存</h1>
        </div>
        {book ? (
          <div>
            <button onClick={() => send("read")} disabled={busy}>
              更新
            </button>{" "}
            <button disabled={busy} onClick={() => send("logout")}>
              登出 {book.user}
            </button>
          </div>
        ) : (
          <button className="primary" onClick={() => show([])}>
            店主登入
          </button>
        )}
      </div>
      <section className="metrics">
        <div>
          <span>本地目錄料號</span>
          <strong>{new Set(rows.map(refOf)).size.toLocaleString()}</strong>
        </div>
        <div>
          <span>有庫存品項</span>
          <strong>
            {book ? book.stock.filter((b) => b.on_hand > 0).length : "—"}
          </strong>
        </div>
        <div>
          <span>庫存成本</span>
          <strong>{book ? cash(amount / 100) : "—"}</strong>
        </div>
        <div>
          <span>未結工單</span>
          <strong>
            {book ? book.orders.filter((o) => o.status === "open").length : "—"}
          </strong>
        </div>
      </section>
      <div className="deskTop">
        <p>
          {book
            ? "本機帳本 · 選取料號即可進貨、盤點或開工單"
            : "公開目錄 · 登入本機帳本後可查看成本與管理庫存"}
        </p>
        {book && (
          <button
            onClick={() => {
              setHistory(!history);
              setText("");
              setLimit(24);
            }}
          >
            {history ? "返回材料" : "異動紀錄"}
          </button>
        )}
      </div>
      {book && !history && (
        <div className="purchase">
          <button aria-expanded={restock} onClick={() => setRestock(!restock)}>
            低庫存補貨 · {book.low.length} 項 {restock ? "↑" : "↓"}
          </button>
          {restock && (
            <>
              <p>
                達安全量時補至目標量。金額按各家最近登錄的單價估算，請先確認庫存和運費。
              </p>
              {!book.low.length && (
                <p>目前無待補品項。點選材料後可設定安全量。</p>
              )}
              {book.low.map((r) => {
                const best = book.prices[r.ref]?.[0];
                return (
                  <div className="buyRow" key={r.ref}>
                    <div>
                      <b>{r.ref}</b> {r.item}
                      <small>
                        現有 {r.have} · 安全量 {r.minimum} · 目標 {r.target}
                      </small>
                    </div>
                    <div>
                      <b>補 {r.need} 件</b>
                      <small>
                        {best
                          ? best.supplier +
                            " · 估計 " +
                            cash((best.price * r.need) / 100)
                          : "待詢價"}
                      </small>
                    </div>
                    <button
                      onClick={() => {
                        setWork("");
                        show(rows.filter((p) => refOf(p) === r.ref));
                        setAction("receive");
                      }}
                    >
                      比價與進貨
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
      <div role="status">{notice}</div>
      {!opened && visibleError}
      {book && !history && (
        <label className="workFilter">
          未結工單
          <select
            aria-label="未結工單"
            value={activeOrder?.wo ?? ""}
            onChange={(e) => {
              setWork(e.target.value);
              setText("");
              setBrand("");
              setFilter("");
              setLimit(24);
            }}
          >
            <option value="">全部材料</option>
            {book.orders
              .filter((o) => o.status === "open")
              .map((o) => (
                <option key={o.wo} value={o.wo}>
                  {o.wo} · {brands[o.brand]} {o.model}
                </option>
              ))}
          </select>
        </label>
      )}
      {book && !history && oldOrder && (
        <p>
          這張工單的車型已不在目錄。舊料號仍可退料，處理完請結案。{" "}
          <button
            disabled={busy}
            onClick={() =>
              send("close_wo", {
                wo: activeOrder.wo,
                request_id: crypto.randomUUID(),
              })
            }
          >
            結案 {activeOrder.wo}
          </button>
        </p>
      )}
      <div className="searchRow">
        <input
          type="search"
          aria-label="搜尋材料"
          placeholder={
            history
              ? "搜尋料號、供應商、單號、工單"
              : "搜尋料號、車型、品名，例如 迪爵 火星塞"
          }
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setLimit(24);
          }}
        />
        {!history && book && (
          <select
            aria-label="庫存篩選"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setLimit(24);
            }}
          >
            <option value="">全部庫存狀態</option>
            <option value="on">有庫存</option>
            <option value="zero">已用完</option>
            <option value="none">未入帳</option>
          </select>
        )}
      </div>
      {history && book ? (
        <>
          <p>最近 200 筆 · 金額為庫存成本增減</p>
          {book.ledger
            .filter((l) =>
              norm(Object.values(l).join(" ")).includes(norm(text)),
            )
            .map((l) => (
              <div className="movement" key={l.id}>
                <strong>
                  {kinds[l.kind as keyof typeof kinds]}　{l.part_no || l.wo}
                </strong>
                <span>
                  {[l.supplier, l.doc_no, l.part_no && l.wo, l.note]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span>
                  {l.qty > 0 ? "+" : ""}
                  {l.qty} 件　{cash(l.cost_cents / 100)}
                </span>
                <small>
                  {new Date(l.at).toLocaleString("zh-TW")} · {l.user}
                </small>
              </div>
            ))}
          {!book.ledger.length && <p>尚無異動紀錄</p>}
        </>
      ) : (
        <>
          <div className="deskBrands">
            {["", ...Object.keys(brands)].map((b) => (
              <button
                key={b}
                aria-pressed={brand === b}
                disabled={!!activeOrder && !!b && b !== activeOrder.brand}
                onClick={() => {
                  setBrand(b);
                  setLimit(24);
                }}
              >
                {brands[b] || "全部"}
              </button>
            ))}
            <span>{results.length} 筆料號</span>
          </div>
          <div className="partLine titles">
            <span>品牌與料號</span>
            <span>品名</span>
            <span>{label}</span>
            <span>{book ? "平均成本" : "資料來源"}</span>
          </div>
          {results.slice(0, limit).map((list) => {
            const p = list[0],
              ref = refOf(p),
              b = balances.get(ref);
            return (
              <button className="partLine" key={ref} onClick={() => show(list)}>
                <span>
                  <small>
                    {brands[p.brand]} · {p.brand}
                  </small>
                  <b>{p.no}</b>
                </span>
                <span>
                  {p.item}
                  {book && (
                    <small>
                      {p.retired ? "舊料號，只盤點與出清" : p.model}
                      {list.length > 1 ? " 等" : ""}
                    </small>
                  )}
                </span>
                <span>
                  {book
                    ? b
                      ? b.on_hand + " 件"
                      : "未入帳"
                    : p.model +
                      (list.length > 1 ? " 等 " + list.length + " 筆" : "")}
                </span>
                <span>
                  {book ? (b?.avg_cost ? cash(b.avg_cost) : "—") : p.source}
                  　↗
                </span>
              </button>
            );
          })}
          {!results.length && <p>查無材料，請調整關鍵字或篩選條件。</p>}
          {results.length > limit && (
            <button className="more" onClick={() => setLimit(limit + 24)}>
              顯示更多 ↓
            </button>
          )}
        </>
      )}
      <dialog
        ref={modal}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          setOpened(false);
          select([]);
        }}
      >
        <div className="deskTop">
          <h2>{item ? item.no : "店主登入"}</h2>
          <button
            aria-label="關閉"
            disabled={busy}
            onClick={() => {
              setError("");
              modal.current?.close();
            }}
          >
            ✕
          </button>
        </div>
        <form onSubmit={submit} key={item ? refOf(item) : "login"}>
          {!item ? (
            <>
              <p>
                使用本機庫存帳號。帳本與網頁示範資料分開，登入 15
                分鐘後自動上鎖。
              </p>
              <label>
                帳號
                <input
                  name="user"
                  defaultValue="owner"
                  autoComplete="username"
                  required
                />
              </label>
              <label>
                PIN
                <input
                  type="password"
                  name="pin"
                  autoComplete="current-password"
                  required
                />
              </label>
              <details>
                <summary>首次使用設定</summary>在店主電腦執行 python3
                scripts/hfd-stock.py init 建立空帳，再用 npm run stock
                啟動。詳見 docs/hfd-stock.md。
              </details>
            </>
          ) : (
            <>
              <p>
                {brands[item.brand]} · {item.item}
              </p>
              {item.retired ? (
                <p>{oldNote}</p>
              ) : (
                <>
                  <label>
                    適用車型與來源
                    <select
                      value={index}
                      onChange={(e) => {
                        setIndex(+e.target.value);
                        setError("");
                      }}
                    >
                      {selection.map((p, i) => (
                        <option value={i} key={i}>
                          {p.model} · {p.source}
                        </option>
                      ))}
                    </select>
                  </label>
                  <a href={item.url} target="_blank" rel="noreferrer">
                    核對{item.source}資料 ↗
                  </a>
                </>
              )}
              {!book ? (
                <p>
                  訂料前請核對型式、年式和規格。原廠手冊的規格代碼與供應商品號不一定是原廠訂貨號。
                </p>
              ) : (
                <>
                  <p>
                    帳面數量　{balances.get(refOf(item))?.on_hand ?? "未入帳"}
                    　·　庫存成本 {cash(balances.get(refOf(item))?.value ?? 0)}
                  </p>
                  <section className="offers">
                    <b>供應商比價</b>
                    <small>
                      每家取最近登錄的進價或報價，由低到高排列，單位為新台幣。
                    </small>
                    {offers?.map((o) => (
                      <div key={o.supplier}>
                        <strong>
                          {o.supplier}　{cash(o.price / 100)}
                        </strong>
                        {o.paid && (
                          <small>
                            進價 {cash(o.paid / 100)} ·{" "}
                            {o.purchased?.slice(0, 10)}
                          </small>
                        )}
                        {o.quote && (
                          <small>
                            報價 {cash(o.quote / 100)} ·{" "}
                            {o.quoted?.slice(0, 10)}
                          </small>
                        )}
                      </div>
                    ))}
                    {!offers && <small>尚無紀錄，可從庫存操作登錄報價。</small>}
                  </section>
                  <label>
                    庫存操作
                    <select
                      value={action}
                      onChange={(e) => {
                        setAction(e.target.value);
                        setError("");
                      }}
                    >
                      {offered(item).map(([k, v]) => (
                        <option value={k} key={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div key={action + index} className="deskFields">
                    {action === "open_wo" && (
                      <label>
                        工單號
                        <input name="wo" required />
                      </label>
                    )}
                    {["issue", "sell_off", "return_part", "close_wo"].includes(
                      action,
                    ) && (
                      <label>
                        {item.retired ? "未結工單號" : "此車型未結工單"}
                        <select
                          required
                          name="wo"
                          defaultValue={activeOrder?.wo}
                        >
                          {!openOrders.length && (
                            <option value="">請先開工單</option>
                          )}
                          {openOrders.map((o) => (
                            <option key={o.wo}>{o.wo}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    {["receive", "issue", "sell_off", "return_part"].includes(
                      action,
                    ) && (
                      <label>
                        數量
                        <input
                          name="qty"
                          type="number"
                          min="1"
                          defaultValue={
                            action === "receive" ? (pending?.need ?? 1) : 1
                          }
                          required
                        />
                      </label>
                    )}
                    {action === "rule" && (
                      <>
                        <label>
                          安全量
                          <input
                            name="minimum"
                            type="number"
                            min="0"
                            required
                            defaultValue={rule?.minimum}
                          />
                        </label>
                        <label>
                          目標量
                          <input
                            name="target"
                            type="number"
                            min="0"
                            required
                            defaultValue={rule?.target}
                          />
                        </label>
                        <small>皆填 0 即停用</small>
                      </>
                    )}
                    {action === "quote" && (
                      <>
                        <label>
                          供應商
                          <input name="supplier" required />
                        </label>
                        <label>
                          單位報價
                          <input
                            name="unit_cost"
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                          />
                        </label>
                      </>
                    )}
                    {action === "receive" && (
                      <>
                        <label>
                          單位進價
                          <input
                            name="unit_cost"
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                          />
                        </label>
                        <label>
                          供應商
                          <input name="supplier" required />
                        </label>
                        <label>
                          進貨單號
                          <input name="doc_no" required />
                        </label>
                      </>
                    )}
                    {action === "sell_off" && (
                      <label>
                        出清原因
                        <input name="reason" required />
                      </label>
                    )}
                    {action === "count" && (
                      <>
                        <label>
                          實盤數量
                          <input
                            name="counted"
                            type="number"
                            min="0"
                            required
                          />
                        </label>
                        <label>
                          盤點原因
                          <input name="reason" required />
                        </label>
                      </>
                    )}
                  </div>
                </>
              )}
            </>
          )}
          {visibleError}
          {(!item || loggedIn) && (
            <button className="primary" disabled={busy}>
              {busy ? "處理中…" : item ? "確認" + actions[action] : "登入帳本"}
            </button>
          )}
        </form>
      </dialog>
    </div>
  );
}
