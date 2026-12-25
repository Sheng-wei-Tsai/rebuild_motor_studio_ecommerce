"use client";

import Link from "next/link";
import {
  startTransition,
  useMemo,
  useState,
  useRef,
  useEffect,
  type FormEvent,
} from "react";
import {
  countPart,
  countWord,
  orderBy,
  shopUse,
  togglePin,
  topUses,
} from "@/lib/parts-search/habits";
import type { Pack } from "@/lib/parts-search/pack";
import {
  BRANDS,
  listingsFor,
  marks,
  openCatalog,
  partRef,
  search,
  withNumber,
  type Term,
} from "@/lib/parts-search/search";
import { FIRST_ROWS, hitKeys, Marked, More, SearchBox } from "@/lib/parts-search/SearchBox";
import {
  changeHabits,
  habitsNow,
  useHabits,
  useInBrowser,
} from "@/lib/parts-search/useHabits";
import "../parts-search.css";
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
const brands: Record<string, string> = BRANDS;
/** Offered before anything is typed, until this device has its own common words. */
const COMMON_WORDS = ["火星塞", "電瓶", "皮帶", "機油", "煞車", "燈泡"];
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
/** Rows shown before 「顯示更多」. While typing, the first few are drawn with the keystroke. */
const PAGE = 24;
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
const refOf = (p: Part) => partRef(p.brand, p.no);
const shopUseNow = () => shopUse(habitsNow(), Date.now());

export default function StockDesk({ pack }: { pack: Pack }) {
  const [work, setWork] = useState("");
  const [brand, setBrand] = useState(""),
    [text, setText] = useState(""),
    [filter, setFilter] = useState("");
  const [book, setBook] = useState<Book | null>(null),
    [limit, setLimit] = useState(PAGE);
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
  // Old part numbers come with the ledger. They can be looked up, never bought.
  const old = JSON.stringify(
    (book?.stock ?? []).filter((b) => b.retired).map((b) => [b.ref, b.item]),
  );
  const catalog = useMemo(
    () =>
      openCatalog(
        pack,
        (JSON.parse(old) as [string, string][]).map(([ref, item]) => {
          const cut = ref.indexOf(":");
          return {
            brand: ref.slice(0, cut),
            partNo: ref.slice(cut + 1),
            item,
            words: "舊料號",
          };
        }),
      ),
    [pack, old],
  );
  const known = pack.parts.length;
  const numbers = useMemo(
    () => new Set(catalog.parts.slice(0, known).map((p) => p.key)).size,
    [catalog, known],
  );
  /** The rows of a part as the dialog lists them, the bikes that were searched for first. */
  const rowsOf = (
    id: number,
    terms: Term[] = [],
    order: Order | null | undefined = activeOrder,
  ): Part[] => {
    const { brand, partNo: no, item } = catalog.parts[id];
    if (id >= known)
      return [
        {
          brand,
          no,
          item,
          model: "",
          source: "舊料號",
          url: "",
          series: "",
          retired: true,
        },
      ];
    return listingsFor(catalog, id, terms)
      .rows.filter((l) => !order || l.place.model === order.model)
      .map(({ place, url }) => ({
        brand,
        no,
        item,
        model: place.model,
        source: place.source,
        url,
        series: place.series,
      }));
  };
  // A work order opened for a model that left the catalog can still be finished.
  const orderPlaces = useMemo(
    () =>
      activeOrder &&
      catalog.places
        .filter(
          (p) => p.brand === activeOrder.brand && p.model === activeOrder.model,
        )
        .map((p) => p.id),
    [catalog, activeOrder],
  );
  const oldOrder = !!activeOrder && !orderPlaces?.length;
  const inBrowser = useInBrowser();
  const habits = useHabits();
  // In the ledger first, then what the shop uses, as it was when the page opened or the ledger changed.
  const order = useMemo(() => {
    const use = inBrowser ? shopUseNow() : new Map<string, number>();
    return orderBy(
      catalog.parts,
      new Map(
        catalog.parts.map((p) => [
          p.key,
          (balances.has(p.key) ? 1e12 : 0) + (use.get(p.key) ?? 0),
        ]),
      ),
    );
  }, [catalog, balances, inBrowser]);
  const keep = useMemo(
    () =>
      Uint8Array.from(catalog.parts, (p) => {
        const b = balances.get(p.key);
        return Number(
          !(brand && brand !== p.brand) &&
            !(oldOrder && p.id < known) &&
            !(
              (filter === "on" && !b?.on_hand) ||
              (filter === "zero" && b?.on_hand !== 0) ||
              (filter === "none" && b)
            ),
        );
      }),
    [catalog, balances, brand, filter, oldOrder, known],
  );
  const { results, terms } = useMemo(() => {
    const at = orderPlaces?.length ? orderPlaces : undefined;
    const found = search(catalog, text, { order, keep, at });
    // One line for a number, whatever names it has.
    const byRef = new Map<string, number[]>();
    for (const id of found.ids) {
      const key = catalog.parts[id].key;
      const same = byRef.get(key);
      if (same) same.push(id);
      else byRef.set(key, [id]);
    }
    return { results: [...byRef.values()], terms: found.terms };
  }, [catalog, text, order, keep, orderPlaces]);
  const words = useMemo(() => marks(terms), [terms]);
  const also = terms.flatMap((t) => t.also);
  const commonWords = [
    ...new Set([...topUses(habits.words), ...COMMON_WORDS]),
  ].slice(0, 8);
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
    if (parts.length)
      changeHabits((h) => {
        const now = Date.now();
        return countWord(countPart(h, refOf(parts[0]), now), text, now);
      });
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
          <strong>{numbers.toLocaleString()}</strong>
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
              setLimit(PAGE);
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
                        show(
                          catalog.parts
                            .filter((p) => p.id < known && p.key === r.ref)
                            .flatMap((p) => rowsOf(p.id, [], null)),
                        );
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
              setLimit(PAGE);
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
        <SearchBox
          id="desk-search"
          label="搜尋材料"
          hits="desk-parts"
          placeholder={
            history
              ? "搜尋料號、供應商、單號、工單"
              : "搜尋料號、車型、品名，例如 迪爵 火星塞"
          }
          value={text}
          onText={(typed) => {
            setText(typed);
            setLimit(FIRST_ROWS);
          }}
          onEnter={(typed) => {
            if (history) return false;
            const scanned = withNumber(catalog, typed)
              .filter((id) => keep[id])
              .flatMap((id) => rowsOf(id));
            if (scanned.length) show(scanned);
            return scanned.length > 0;
          }}
        />
        {!history && book && (
          <select
            aria-label="庫存篩選"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setLimit(PAGE);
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
          <div className="deskWords" role="group" aria-label="常用字">
            {commonWords.map((w) => (
              <button
                key={w}
                aria-pressed={text === w}
                onClick={() => {
                  setText(text === w ? "" : w);
                  setLimit(PAGE);
                }}
              >
                {w}
              </button>
            ))}
            {Object.keys(habits.words).length > 0 && (
              <button className="plain" onClick={() => changeHabits(null)}>
                清除常用
              </button>
            )}
          </div>
          <div className="deskBrands">
            {["", ...Object.keys(brands)].map((b) => (
              <button
                key={b}
                aria-pressed={brand === b}
                disabled={!!activeOrder && !!b && b !== activeOrder.brand}
                onClick={() => {
                  setBrand(b);
                  setLimit(PAGE);
                }}
              >
                {brands[b] || "全部"}
              </button>
            ))}
            <span aria-live="polite">
              {results.length} 筆料號
              {also.length > 0 && results.length > 0 && (
                <small>也找了「{also.join("」「")}」</small>
              )}
            </span>
          </div>
          <div className="partLine titles">
            <span>品牌與料號</span>
            <span>品名</span>
            <span>{label}</span>
            <span>{book ? "平均成本" : "資料來源"}</span>
          </div>
          <div id="desk-parts" onKeyDown={hitKeys("desk-search")}>
            {results.slice(0, limit).map((ids, i) => {
              const rows = ids.flatMap((id) => rowsOf(id, terms)),
                p = rows[0],
                ref = refOf(p),
                b = balances.get(ref),
                bikes = new Set(rows.map((r) => r.model)).size,
                model = (
                  <>
                    <Marked text={p.model} words={words} />
                    {bikes > 1 ? ` 等 ${bikes} 款` : ""}
                  </>
                );
              return (
                <button
                  className="partLine"
                  data-hit=""
                  key={i}
                  onClick={() => show(rows)}
                >
                  <span>
                    <small>
                      {brands[p.brand]} · {p.brand}
                      {habits.pins.includes(ref) ? " · ★" : ""}
                    </small>
                    <b>
                      <Marked text={p.no} words={words} />
                    </b>
                  </span>
                  <span>
                    <Marked text={p.item} words={words} />
                    {book && (
                      <small>
                        {p.retired ? "舊料號，只盤點與出清" : model}
                      </small>
                    )}
                  </span>
                  <span>
                    {book ? (b ? b.on_hand + " 件" : "未入帳") : model}
                  </span>
                  <span>
                    {book ? (b?.avg_cost ? cash(b.avg_cost) : "—") : p.source}
                    　↗
                  </span>
                </button>
              );
            })}
          </div>
          {!results.length && <p>查無材料，請調整關鍵字或篩選條件。</p>}
          {results.length > limit && limit < PAGE && (
            <More
              as="div"
              onNear={() => startTransition(() => setLimit(PAGE))}
            />
          )}
          {results.length > limit && limit >= PAGE && (
            <button className="more" onClick={() => setLimit(limit + PAGE)}>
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
          {item && (
            <button
              className="pin"
              aria-pressed={habits.pins.includes(refOf(item))}
              onClick={() => changeHabits((h) => togglePin(h, refOf(item)))}
            >
              {habits.pins.includes(refOf(item)) ? "★ 已釘選" : "☆ 釘選"}
            </button>
          )}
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
