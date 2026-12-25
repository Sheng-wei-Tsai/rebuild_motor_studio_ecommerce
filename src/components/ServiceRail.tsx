"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { shopInfo } from "@/lib/data";
import "./service-rail.css";

const jobs = [
  ["排氣定檢", "想順便保養？先告訴我們車型和方便到店的時間，一趟把兩件事辦好。", "emission-test", "看定檢服務", "M3 8h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M4 16h5a3 3 0 1 1-3 3"],
  ["機車全省託運", "從哪裡寄、寄到哪裡？告訴我們車型和日期，先確認收車地點與運費。", "transport", "看託運服務", "M2 17V5h13v12H8m7-9h4l3 5v4h-1m-6 0h1M8 18a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0m13 0a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0M15 13h7"],
  ["代辦強制險", "剛買車要投保，或保單快到期？來店前先問要帶哪些資料，少跑一趟。", "insurance", "看保險服務", "M12 2 3 6v6q0 6 9 10 9-4 9-10V6ZM8 12l3 3 5-6"],
  ["代辦機車報廢", "車子還能騎嗎？先說明車況、停放地點和車牌是否還在，我們幫你理清回收與報廢手續。", "", "來電問報廢", "M8 8l4-6 5 8m-5-1 5 1 1-5m0 8 4 7H12m4-4-4 4 4 3M9 20H2l5-9m-5 1 5-1 1 5"],
  ["代辦政府補助", "有汰舊換新的打算？先問舊車年份和想換的車款適用哪個方案，再準備申請文件。", "", "來電問補助", "M5 2h10l4 4v16H5ZM14 2v5h5M9 10h6M9 15l2 2 4-4"],
  ["修繕與舊車翻新", "想保留原漆，還是先讓引擎恢復順暢？帶著老車來，和師傅排出整修順序。", "vespa-specialist", "看老車整修", "M21 4l-5 5-2-2 5-5a6 6 0 0 0-8 7L3 17a3 3 0 0 0 4 4l8-8a6 6 0 0 0 6-9Z"],
  ["道路救援", "車子在天母附近拋錨？打電話告訴我們路口、附近地標和故障情況，先確認能否派車。", "", "打給門市", "M6 3h4l1 5-3 2q2 4 6 6l2-3 5 1v4q0 4-5 3Q5 18 3 7q-1-4 3-4Z"],
] as const;

export function ServiceRail() {
  const strip = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ first: true, last: false });
  function shift(dir: number) {
    const list = strip.current!;
    list.scrollBy({ left: dir * (list.children[1].getBoundingClientRect().left - list.children[0].getBoundingClientRect().left) });
  }
  return (
    <section className="service-rail lacquer" aria-labelledby="rail-title" id="counter">
      <div className="container">
        <div className="rail-top">
          <h2 id="rail-title">門市服務</h2>
          <div>
            {([-1, 1] as const).map(dir => (
              <button type="button" key={dir} aria-label={dir < 0 ? "上一項服務" : "下一項服務"}
                disabled={dir < 0 ? edges.first : edges.last} onClick={() => shift(dir)}>
                <svg viewBox="0 0 24 24" width="26" aria-hidden="true" style={{ transform: dir < 0 ? "rotate(180deg)" : undefined }}><path d="M3 12h18m-8-8 8 8-8 8"/></svg>
              </button>
            ))}
          </div>
        </div>
        <ul ref={strip} tabIndex={0} aria-label="左右滑動查看七項服務" onScroll={event => {
          const el = event.currentTarget;
          setEdges({first: el.scrollLeft < 2, last: el.scrollWidth - el.clientWidth - el.scrollLeft < 2});
        }}>
          {jobs.map(([title, note, anchor, action, path], i) => (
            <li className="enamel" key={title}>
              <div><svg width="40" viewBox="0 0 24 24" aria-hidden="true"><path d={path}/></svg><span aria-hidden="true">0{i + 1} / 07</span></div>
              <h3>{title}</h3><p>{note}</p>
              {anchor ? <Link href={"/services#" + anchor}>{action}　↓</Link> : <a href={shopInfo.telHref}>{action}　↗</a>}
            </li>
          ))}
        </ul>
        <div className="rail-bottom">
          <Link href="/services#maintenance">查看全部維修保養項目</Link>
          <Link href="/contact#feedback">意見回饋　↘</Link>
        </div>
      </div>
    </section>
  );
}

export function Feedback() {
  const note = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState("");
  async function copy() {
    const field = note.current!;
    if (!field.value.trim()) {
      field.focus();
      setStatus("請先寫下想說的話。");
      return;
    }
    try {
      await navigator.clipboard.writeText(field.value.trim());
      setStatus("已複製。請到粉絲專頁的私訊貼上，再按傳送。");
    } catch {
      field.select();
      setStatus("請手動複製選取的文字，再貼到粉專私訊。");
    }
  }
  return (
    <section className="wall feedback-bay" id="feedback" aria-labelledby="feedback-title">
      <div className="container">
        <div>
          <h2 id="feedback-title">意見回饋</h2>
          <p>車牽回去，騎起來怎麼樣？有哪裡想請師傅再看看，或是店裡能做得更好的地方，都歡迎告訴我們。</p>
          <a className="button button-call" href={shopInfo.telHref}>打給門市 {shopInfo.phone}</a>
        </div>
        <div className="enamel feedback-slip">
          <label htmlFor="shop-note">給好發達的話</label>
          <textarea id="shop-note" ref={note} maxLength={1000} rows={4} autoComplete="off" onChange={() => setStatus("")}
            placeholder="例如：上週換過煞車皮，這幾天慢慢煞車時還有聲音…" />
          <p>草稿只留在這頁，請勿填寫車牌或個資。複製後，到粉專私訊貼上送出。</p>
          <div className="button-row">
            <button className="button" type="button" onClick={copy}>複製留言</button>
            <a className="button button-plain" target="_blank" rel="noreferrer" href="https://www.facebook.com/profile.php?id=100063734023706">開啟粉絲專頁 ↗</a>
          </div>
          <p role="status">{status}</p>
          <a className="text-link" target="_blank" rel="noreferrer" href="https://haofada2017.com/contact-us/">也可以填寫原站回饋表單 ↗</a>
        </div>
      </div>
    </section>
  );
}
