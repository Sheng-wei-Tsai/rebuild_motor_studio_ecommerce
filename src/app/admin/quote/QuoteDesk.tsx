"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { QuoteParts } from "@/app/api/admin/quote/route";
import {
  addDays, bikeName, BRANDS, dayLabel, findBikes, findParts, GENERATION, labourName, money, PART_GROUPS, partKey, partTotal,
  QUOTE_LIMITS, quoteProblems, quoteText, quoteTotal, readPrice, readQty, sourceLine, today,
  type LabourLine, type PartLine, type Quote, type QuoteBike, type QuoteBrand, type QuotePart,
} from "@/lib/quote";

type View = "bike" | "parts" | "quote";
type Question = { title: string; body: string; stay: string; go: string; run: () => void };
type Loaded = { key: string; parts?: QuotePart[] };
/** Unticking keeps what was typed, so a wrong tap costs nothing. */
type Picked = PartLine & { on: boolean };

const VALID = [[0, "今天"], [3, "3 天"], [7, "7 天"], [14, "14 天"]] as const;

/** The whole quote is React state in this component. Nothing is sent or stored. */
export function QuoteDesk({ bikes, signIns, onExpired, logout, children }: {
  bikes: QuoteBike[]; signIns: number; onExpired: () => void; logout: () => void; children: ReactNode;
}) {
  const [view, setView] = useState<View>("bike");
  const [bike, setBike] = useState<QuoteBike | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [tries, setTries] = useState(0);
  const [picked, setPicked] = useState<Record<string, Picked>>({});
  const [labour, setLabour] = useState<LabourLine[]>([]);
  const [validUntil, setValidUntil] = useState("");
  const [note, setNote] = useState<{ text: string; undo?: () => void } | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [checked, setChecked] = useState(false); // after the first try to copy, say what is missing
  const [copied, setCopied] = useState("");
  const [byHand, setByHand] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const places = useRef<Partial<Record<View, number>>>({});
  const leaving = useRef(false);
  const moved = useRef(false);

  const lines = useMemo(() => Object.values(picked).filter((p) => p.on), [picked]);
  const quote: Quote = { bike, parts: lines, labour, validUntil };
  const { sum, lines: count, pending } = quoteTotal(quote);
  const dirty = count > 0;
  const text = quoteText(quote);
  const problems = checked ? quoteProblems(quote) : [];
  const problemAt = (at: string) => problems.find((p) => p.at === at)?.message;

  // ---- The parts of the chosen bike ----
  const bikeKey = bike ? `${bike.brand}:${bike.model}` : "";
  useEffect(() => {
    if (!bike) return;
    const stop = new AbortController();
    (async () => {
      const key = `${bike.brand}:${bike.model}`;
      try {
        const res = await fetch(`/api/admin/quote?${new URLSearchParams({ brand: bike.brand, model: bike.model })}`, { cache: "no-store", signal: stop.signal });
        if (res.status === 401) onExpired();
        setLoaded(res.ok ? { key, parts: ((await res.json()) as QuoteParts).parts } : { key });
      } catch {
        if (!stop.signal.aborted) setLoaded({ key });
      }
    })();
    return () => stop.abort();
    // onExpired is a new function on every render of the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bike, signIns, tries]);
  const current = loaded?.key === bikeKey ? loaded : null;

  // ---- Moving between the three steps. The phone's back button goes one step back. ----
  function go(next: View) {
    if (next === view) return;
    places.current[view] = window.scrollY;
    if (next === "parts" && view === "bike") places.current.parts = 0;
    moved.current = true;
    window.history.pushState({ quoteView: next }, "");
    setView(next);
  }
  useLayoutEffect(() => {
    if (!moved.current) return;
    window.scrollTo({ top: places.current[view] ?? 0, behavior: "instant" });
    document.getElementById(`qx-${view}`)?.focus({ preventScroll: true });
  }, [view]);

  const leave = (href: string): Question => ({
    title: "離開會清掉這張估價", body: "估價沒有存檔。要留著請先複製。", stay: "留在估價", go: "離開並清掉",
    run: () => {
      leaving.current = true;
      window.location.assign(href);
    },
  });
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      const to = (e.state as { quoteView?: View } | null)?.quoteView;
      moved.current = true;
      if (!to && dirty) {
        // One more step back would close the page and the quote with it.
        window.history.pushState({ quoteView: "bike" }, "");
        if (view === "bike") setQuestion(leave("/admin"));
      }
      setView(to ?? "bike");
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [dirty, view]);
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => { if (!leaving.current) e.preventDefault(); };
    const link = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || !a.protocol.startsWith("http") || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      setQuestion(leave(a.href));
    };
    window.addEventListener("beforeunload", stop);
    document.addEventListener("click", link, true);
    return () => {
      window.removeEventListener("beforeunload", stop);
      document.removeEventListener("click", link, true);
    };
  }, [dirty]);

  // A phone keyboard covers the bottom of the page; the total stays above it.
  useEffect(() => {
    const seen = window.visualViewport;
    if (!seen) return;
    const fit = () => {
      const hidden = window.innerHeight - seen.height - seen.offsetTop;
      bar.current?.style.setProperty("--kb", `${seen.scale < 1.05 && hidden > 120 ? Math.round(hidden) : 0}px`);
    };
    seen.addEventListener("resize", fit);
    seen.addEventListener("scroll", fit);
    return () => {
      seen.removeEventListener("resize", fit);
      seen.removeEventListener("scroll", fit);
    };
  }, []);

  // ---- Changing the quote ----
  function choose(next: QuoteBike) {
    const start = () => {
      setBike(next);
      setPicked({});
      setNote(null);
      go("parts");
    };
    if (bike && bikeKey === `${next.brand}:${next.model}`) go("parts");
    else if (lines.length) setQuestion({
      title: `換成 ${bikeName(next)}？`, body: `會清掉 ${bikeName(bike!)} 已選的 ${lines.length} 項零件，因為料號不一定相同。工資會留著。`,
      stay: "不換", go: "換車款", run: start,
    });
    else start();
  }
  const setPart = (key: string, change: Partial<Picked>) => setPicked((all) => ({ ...all, [key]: { ...all[key], ...change } }));
  function toggle(part: QuotePart) {
    const key = partKey(part);
    if (picked[key]?.on) {
      setPart(key, { on: false });
      setNote({ text: `已拿掉「${part.item}」`, undo: () => setPart(key, { on: true }) });
      return;
    }
    if (lines.length >= QUOTE_LIMITS.parts) return setNote({ text: `一張估價最多 ${QUOTE_LIMITS.parts} 項零件，請分成兩張。` });
    setPicked((all) => ({ ...all, [key]: { part, qty: all[key]?.qty ?? "1", price: all[key]?.price ?? "", on: true } }));
    setNote(null);
  }
  const setWork = (id: string, change: Partial<LabourLine>) => setLabour((all) => all.map((l) => (l.id === id ? { ...l, ...change } : l)));
  function dropWork(line: LabourLine, at: number) {
    setLabour((all) => all.filter((l) => l.id !== line.id));
    setNote({ text: `已拿掉工資「${labourName(line) || "未填"}」`, undo: () => setLabour((all) => [...all.slice(0, at), line, ...all.slice(at)]) });
  }
  const clear = () => setQuestion({
    title: "清掉這張估價？", body: `${count} 個項目、數量和價格都會清掉，不能復原。`, stay: "不要清", go: "全部清掉",
    run: () => {
      setPicked({});
      setLabour([]);
      setValidUntil("");
      setBike(null);
      setNote(null);
      setChecked(false);
      setCopied("");
      setByHand(false);
      go("bike");
    },
  });

  async function copy() {
    setChecked(true);
    const [first] = quoteProblems(quote);
    if (first) {
      if (view !== "quote") go("quote");
      // The field gets the focus once its message is on the page.
      requestAnimationFrame(() => {
        const field = document.querySelector<HTMLElement>(`[data-at="${CSS.escape(first.at)}"]`);
        field?.focus({ preventScroll: true });
        field?.scrollIntoView({ block: "center" });
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setByHand(false);
    } catch {
      setByHand(true);
      go("quote");
    }
  }
  const isCopied = copied === text;

  return (
    <div className="hub container qx" data-view={view} data-left={view === "bike" || !bike ? "bike" : "parts"}>
      <div className="qx-top">
        <h1>現場估價</h1>
        <nav aria-label="後台">
          {/* A full page load on purpose: it closes the quote for good. */}
          <a href="/admin">店主工作台</a>
          <button type="button" onClick={() => (dirty ? setQuestion({ title: "登出會清掉這張估價", body: "估價沒有存檔。要留著請先複製。", stay: "留在估價", go: "登出並清掉", run: logout }) : logout())}>登出</button>
        </nav>
      </div>
      <p className="qx-keep">這張估價只在這個頁面，沒有存檔。關掉、重新整理或離開就會清掉，請先複製。</p>
      {children}

      <div className="qx-steps" role="group" aria-label="步驟">
        <button type="button" aria-pressed={view === "bike"} onClick={() => go("bike")}>車款</button>
        <button type="button" aria-pressed={view === "parts"} disabled={!bike} onClick={() => go("parts")}>零件</button>
        <button type="button" aria-pressed={view === "quote"} onClick={() => go("quote")}>估價{count ? `（${count}）` : ""}</button>
      </div>

      <div className="qx-body">
        <section className="qx-panel qx-bike" aria-labelledby="qx-bike">
          <h2 id="qx-bike" tabIndex={-1}>找車款</h2>
          <BikeList bikes={bikes} chosen={bikeKey} choose={choose} labourOnly={() => go("quote")} />
        </section>

        <section className="qx-panel qx-parts" aria-labelledby="qx-parts">
          <h2 id="qx-parts" tabIndex={-1}>{bike ? bikeName(bike) : "零件"}</h2>
          {bike ? (
            <>
              <button type="button" className="qx-swap" onClick={() => go("bike")}>換車款</button>
              {current?.parts ? <PartList key={bikeKey} parts={current.parts} picked={picked} toggle={toggle} />
                : current ? (
                  <div className="qx-none" role="alert"><strong>讀不到這台車的零件</strong><p>已選的項目還在。</p><button type="button" onClick={() => { setLoaded(null); setTries((n) => n + 1); }}>再試一次</button></div>
                ) : <p>讀取零件中…</p>}
            </>
          ) : null}
        </section>

        <section className="qx-panel qx-quote" aria-labelledby="qx-quote">
          <h2 id="qx-quote" tabIndex={-1} data-at="empty">估價</h2>
          <p className="qx-for">{bike ? bikeName(bike) : "還沒選車款"}</p>
          {problemAt("empty") ? <p className="qx-bad" role="alert">{problemAt("empty")}</p> : null}

          {lines.length ? (
            <ul className="qx-lines" aria-label="零件">
              {lines.map((line) => <PartEdit key={partKey(line.part)} line={line} checked={checked} set={(change) => setPart(partKey(line.part), change)} remove={() => toggle(line.part)} />)}
            </ul>
          ) : null}
          {bike ? <button type="button" className="qx-add" onClick={() => go("parts")}>{lines.length ? "再勾零件" : "勾零件"}</button> : null}

          <h3>工資</h3>
          {labour.length ? (
            <ul className="qx-lines" aria-label="工資">
              {labour.map((line, i) => <LabourEdit key={line.id} line={line} n={i + 1} nameProblem={problemAt(`name:${line.id}`)} set={(change) => setWork(line.id, change)} remove={() => dropWork(line, i)} />)}
            </ul>
          ) : null}
          {labour.length < QUOTE_LIMITS.labour ? (
            <button type="button" className="qx-add" onClick={() => setLabour((all) => [...all, { id: crypto.randomUUID(), name: "工資", price: "" }])}>加一筆工資</button>
          ) : <p>工資最多 {QUOTE_LIMITS.labour} 筆。</p>}

          <h3 id="qx-valid">有效日</h3>
          <div className="qx-days" role="group" aria-labelledby="qx-valid">
            {VALID.map(([days, label], i) => {
              const day = addDays(today(), days);
              return <button key={days} type="button" aria-pressed={validUntil === day} data-at={i ? undefined : "valid"} onClick={() => setValidUntil(day)}>{label}</button>;
            })}
          </div>
          <label className="qx-date">其他日期
            <input type="date" value={validUntil} min={today()} max={addDays(today(), QUOTE_LIMITS.days)} onChange={(e) => setValidUntil(e.target.value)} />
          </label>
          {validUntil ? <p>到 {dayLabel(validUntil)}</p> : null}
          {problemAt("valid") ? <p className="qx-bad" role="alert">{problemAt("valid")}（最長 {QUOTE_LIMITS.days} 天）</p> : null}

          {dirty ? (
            <>
              <h3 id="qx-text">要傳的文字</h3>
              {byHand ? <p className="qx-bad" role="alert">這支手機不能自動複製。請按住下面的文字，全選後複製。</p> : null}
              <textarea className="qx-text" aria-labelledby="qx-text" readOnly rows={Math.min(30, text.split("\n").length + 2)} value={text} onFocus={(e) => { if (byHand) e.target.select(); }} />
              <button type="button" className="qx-clear" onClick={clear}>清掉重來</button>
            </>
          ) : null}
        </section>
      </div>

      <div className="qx-bar" ref={bar}>
        {note ? (
          <p className="qx-note" role="status">
            <span>{note.text}</span>
            {note.undo ? <button type="button" onClick={() => { note.undo!(); setNote(null); }}>放回來</button> : null}
          </p>
        ) : null}
        <div>
          <output aria-label="合計" data-short={pending ? "" : undefined}>
            {count && pending === count ? <b>待確認</b> : <b>{money(sum)}<i> 元</i></b>}
            <span>{!count ? "還沒有項目" : pending ? `不完整，${pending} 項待確認` : `合計，共 ${count} 項`}</span>
          </output>
          <button type="button" className="primary qx-next" onClick={() => go("quote")} disabled={!count}>看估價</button>
          <button type="button" className="primary qx-copy" onClick={copy}>{isCopied ? "已複製" : "複製估價"}</button>
        </div>
        <span className="vh" role="status">{isCopied ? "已複製，可以貼到 LINE" : ""}</span>
      </div>
      {question ? <Ask question={question} close={() => setQuestion(null)} /> : null}
    </div>
  );
}

/** A shorter list would end above the screen; bring its start back under the search box. */
function toListStart(id: string) {
  const start = document.getElementById(id);
  if (start && start.getBoundingClientRect().top < 0) start.scrollIntoView({ behavior: "instant" });
}

function BikeList({ bikes, chosen, choose, labourOnly }: { bikes: QuoteBike[]; chosen: string; choose: (b: QuoteBike) => void; labourOnly: () => void }) {
  const [typed, setTyped] = useState("");
  const [brand, setBrand] = useState<QuoteBrand | null>(null);
  const type = (text: string) => { setTyped(text); toListStart("qx-bikes-top"); };
  const looking = Boolean(typed.trim() || brand);
  const found = looking ? findBikes(bikes, typed, brand) : [];
  return (
    <>
      <div id="qx-bikes-top" />
      <form className="qx-search" role="search" onSubmit={(e) => {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur(); // puts the phone keyboard away
        if (found.length === 1) choose(found[0]);
      }}>
        <label className="vh" htmlFor="qx-q">車款或型式代碼</label>
        <input id="qx-q" type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="GP125、勁戰、FX12T5" value={typed} onChange={(e) => type(e.target.value)} />
        {typed ? <button type="button" onClick={() => type("")}>清除</button> : null}
      </form>
      <div className="qx-brands" role="group" aria-label="品牌">
        {(Object.keys(BRANDS) as QuoteBrand[]).map((b) => <button key={b} type="button" aria-pressed={brand === b} onClick={() => setBrand(brand === b ? null : b)}>{BRANDS[b]}</button>)}
      </div>
      {looking ? <p className="qx-count" role="status">{found.length ? `${found.length} 個車款。先對行照或車身上的型式。` : "目錄沒有這台車"}</p> : <p>打車款，或先選品牌。同名車有不同型式，請先對行照或車身上的型式。</p>}
      {typed.match(GENERATION) && found.some((b) => b.series === "勁戰") ? <p className="qx-warn">山葉的零件目錄沒有標示第幾代，所以列出全部勁戰型式。</p> : null}
      {found.length ? (
        <ul className="qx-list">
          {found.map((b) => (
            <li key={`${b.brand}:${b.model}`}>
              <button type="button" aria-current={chosen === `${b.brand}:${b.model}` ? "true" : undefined} onClick={() => choose(b)}>
                <b>{b.model}</b>
                <span>{BRANDS[b.brand]}{b.series ? `　${b.series}` : ""}　{b.count} 個原廠料號</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {looking && !found.length ? (
        <div className="qx-none">
          <strong>請用車身號碼問原廠</strong>
          <p>這裡只有四家原廠在台灣公開的料號。不要拿相近車款的料號代替。工資可以先估。</p>
          <button type="button" onClick={labourOnly}>只估工資</button>
        </div>
      ) : null}
    </>
  );
}

function PartList({ parts, picked, toggle }: { parts: QuotePart[]; picked: Record<string, Picked>; toggle: (p: QuotePart) => void }) {
  const [typed, setTyped] = useState("");
  const [group, setGroup] = useState("");
  const type = (text: string) => { setTyped(text); toListStart("qx-parts-top"); };
  const groups = useMemo(() => PART_GROUPS.filter((g) => parts.some((p) => g.pattern.test(p.item))), [parts]);
  const chosen = parts.filter((p) => picked[partKey(p)]?.on);
  const pattern = groups.find((g) => g.name === group)?.pattern;
  const found = findParts(group === "已選" ? chosen : pattern ? parts.filter((p) => pattern.test(p.item)) : parts, typed);
  return (
    <>
      <div id="qx-parts-top" />
      <form className="qx-search" role="search" onSubmit={(e) => {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      }}>
        <label className="vh" htmlFor="qx-p">品名或料號</label>
        <input id="qx-p" type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="品名或料號" value={typed} onChange={(e) => type(e.target.value)} />
        {typed ? <button type="button" onClick={() => type("")}>清除</button> : null}
      </form>
      {groups.length > 1 || chosen.length ? (
        <div className="qx-groups" role="group" aria-label="常用零件">
          {[...groups.map((g) => g.name), ...(chosen.length ? ["已選"] : [])].map((name) => (
            <button key={name} type="button" aria-pressed={group === name} onClick={() => setGroup(group === name ? "" : name)}>{name}{name === "已選" ? ` ${chosen.length}` : ""}</button>
          ))}
        </div>
      ) : null}
      <p className="qx-count" role="status">{found.length ? `${found.length} 個原廠料號` : "這台車的原廠資料沒有這個零件，請用車身號碼問原廠。"}</p>
      <ul className="qx-list qx-ticks">
        {found.map((p) => {
          const key = partKey(p);
          return (
            <li key={key}>
              <label>
                <input type="checkbox" checked={Boolean(picked[key]?.on)} onChange={() => toggle(p)} />
                <span><b>{p.item}</b><em>{p.partNo}</em><small>{sourceLine(p)}</small></span>
              </label>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Price({ value, set, at }: { value: string; set: (v: string) => void; at: string }) {
  const id = useId();
  const { error } = readPrice(value);
  return (
    <div className="qx-field">
      <label htmlFor={id}>單價（元）</label>
      <input id={id} data-at={at} type="text" inputMode="numeric" autoComplete="off" enterKeyHint="next" maxLength={9} placeholder="待確認" value={value}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-bad` : undefined}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          const all = Array.from(document.querySelectorAll<HTMLInputElement>('.qx-lines input[data-at^="price"]'));
          const next = all[all.indexOf(e.currentTarget) + 1];
          if (next) next.focus();
          else e.currentTarget.blur();
        }} />
      {error ? <p className="qx-bad" id={`${id}-bad`}>{error}</p> : null}
    </div>
  );
}

function PartEdit({ line, checked, set, remove }: { line: PartLine; checked: boolean; set: (change: Partial<PartLine>) => void; remove: () => void }) {
  const id = useId();
  const { part } = line;
  const key = partKey(part);
  const qty = readQty(line.qty);
  const total = partTotal(line);
  const step = (by: number) => set({ qty: String(Math.min(QUOTE_LIMITS.qty, Math.max(1, (qty.value ?? 1) + by))) });
  return (
    <li aria-label={part.item}>
      <div className="qx-name">
        <b>{part.item}</b><em>{part.partNo}</em>
        <a href={part.url} target="_blank" rel="noreferrer">核對{sourceLine(part)}</a>
      </div>
      <div className="qx-edit">
        <div className="qx-field qx-qty">
          <label htmlFor={id}>數量</label>
          <div>
            <button type="button" aria-label="少一個" disabled={qty.value === 1} onClick={() => step(-1)}>−</button>
            <input id={id} data-at={`qty:${key}`} type="text" inputMode="numeric" autoComplete="off" maxLength={3} value={line.qty} aria-invalid={qty.error ? true : undefined} aria-describedby={qty.error ? `${id}-bad` : undefined} onFocus={(e) => e.target.select()} onChange={(e) => set({ qty: e.target.value })} />
            <button type="button" aria-label="多一個" disabled={qty.value === QUOTE_LIMITS.qty} onClick={() => step(1)}>＋</button>
          </div>
          {qty.error && (line.qty || checked) ? <p className="qx-bad" id={`${id}-bad`}>{qty.error}</p> : null}
        </div>
        <Price value={line.price} at={`price:${key}`} set={(price) => set({ price })} />
      </div>
      <div className="qx-sum">
        <button type="button" onClick={remove}>拿掉</button>
        <strong>{total === null ? "待確認" : `${money(total)} 元`}</strong>
      </div>
    </li>
  );
}

function LabourEdit({ line, n, nameProblem, set, remove }: { line: LabourLine; n: number; nameProblem?: string; set: (change: Partial<LabourLine>) => void; remove: () => void }) {
  const id = useId();
  const { value } = readPrice(line.price);
  const shown = labourName(line);
  return (
    <li aria-label={`工資 ${n}`}>
      <div className="qx-edit qx-work">
        <div className="qx-field">
          <label htmlFor={id}>項目</label>
          <input id={id} data-at={`name:${line.id}`} type="text" autoComplete="off" maxLength={QUOTE_LIMITS.name} value={line.name} aria-describedby={`${id}-note`} onFocus={(e) => e.target.select()} onChange={(e) => set({ name: e.target.value })} />
          <p id={`${id}-note`} className={nameProblem ? "qx-bad" : undefined}>{nameProblem ? "請填工資項目" : shown.includes("已隱藏］") ? `會寫成「${shown}」` : "不寫姓名、電話、車牌"}</p>
        </div>
        <Price value={line.price} at={`price:${line.id}`} set={(price) => set({ price })} />
      </div>
      <div className="qx-sum">
        <button type="button" onClick={remove}>拿掉</button>
        <strong>{value === null ? "待確認" : `${money(value)} 元`}</strong>
      </div>
    </li>
  );
}

function Ask({ question, close }: { question: Question; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current?.showModal(), []);
  return (
    <dialog className="qx-ask" ref={box} aria-labelledby="qx-ask" onClose={close}>
      <h2 id="qx-ask">{question.title}</h2>
      <p>{question.body}</p>
      <div>
        <button type="button" className="danger" onClick={() => { close(); question.run(); }}>{question.go}</button>
        <button type="button" autoFocus onClick={close}>{question.stay}</button>
      </div>
    </dialog>
  );
}
