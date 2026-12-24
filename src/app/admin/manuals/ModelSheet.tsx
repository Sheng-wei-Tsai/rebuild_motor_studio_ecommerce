"use client";

import { useEffect, useRef } from "react";
import { groupBy, JOBS, squash } from "@/lib/manuals/search";
import type { Fact, JobId, Model } from "@/lib/manuals/types";
import { Cite, day, outdated, ShopManuals, SourceReview, type Tools } from "./parts";

const ACCESS = { public: "公開", purchase: "付費", dealer: "限經銷商" };
const ORDER = [/加油量|^標準火星塞|^指定火星塞|^胎壓/, /規格|間隙$|^電瓶/, /更換週期|更換建議|檢查週期/, /扭力/];
const rank = (f: Fact) => (ORDER.findIndex((r) => r.test(f.label)) + 1 || 9);

/** The number first; a second unit or remark in brackets goes underneath, smaller. */
function Value({ label, cond, value, note }: { label: string; cond?: string | null; value: string; note?: string }) {
  const [, main, extra] = /^([^（]{1,18})（([^（）]+)）$/.exec(value) ?? [null, value, ""];
  return (
    <div data-size={main.length <= 13 ? "s" : main.length <= 20 ? "m" : "l"}>
      <dt>{label}{cond ? <span>{cond}</span> : null}</dt>
      <dd>{main}{extra ? <i>{extra}</i> : null}{note ? <small>{note}</small> : null}</dd>
    </div>
  );
}

export function ModelSheet({ model, facts, job, code, tools, close, allJobs }: {
  model: Model; facts: Fact[]; job: JobId | null; code: string | null; tools: Tools; close: () => void; allJobs: () => void;
}) {
  const { data, sources, states } = tools;
  const brand = data.brands.find((b) => b.id === model.brand)!;
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);

  const docs = model.docs.map((d) => sources.get(d)!);
  const waiting = docs.filter((d) => states.get(d.id)?.changedAt);
  const conflicts = data.conflicts.filter((c) => c.model === model.id);
  const blocks = JOBS.filter((j) => !job || j.id === job).map((j) => ({
    ...j,
    groups: [...groupBy(facts.filter((f) => f.job === j.id).sort((a, b) => rank(a) - rank(b)), (f) => `${f.source} ${f.page}`).values()],
    conflicts: conflicts.filter((c) => c.job === j.id),
  }));
  const filled = blocks.filter((b) => b.groups.length || b.conflicts.length);
  const empty = blocks.filter((b) => !filled.includes(b));
  const faults = data.faults.filter((f) => model.id in f.at && (!code || f.code === code));
  const obd = docs.find((d) => d.kind === "obd");
  const years = facts.find((f) => docs[0]?.id === f.source)?.range.years ?? (docs[0] ? `原廠未標年份。手冊版次：${docs[0].edition ?? "網站現行版"}` : "");
  const torque = facts.some((f) => /扭力/.test(f.label));
  const showExtra = !job || job === "diag";

  return (
    <article className="mx-sheet" aria-labelledby="mx-model">
      <header>
        <div className="mx-nav">
          <button type="button" className="mx-back" onClick={close}>回車型列表</button>
          {job ? <button type="button" onClick={allJobs}>這台車的全部項目</button> : null}
        </div>
        <p>{brand.name}</p>
        <h2 id="mx-model" ref={title} tabIndex={-1}>{model.name}</h2>
        <p className="mx-codes">{model.codes.length ? model.codes.map((c) => <b key={c}>{c}</b>) : docs.length ? "原廠手冊未標型號代碼，以手冊車名與版次為準" : "原廠公開網站沒有這台車的手冊"}</p>
        {years ? <p>{years}</p> : null}
      </header>

      {waiting.length ? (
        <section className="mx-review" aria-label="待核對">
          <h3>原廠來源有變動，請技師核對</h3>
          {waiting.map((d) => <SourceReview key={`${d.id}${states.get(d.id)!.changedAt}`} id={d.id} tools={tools} />)}
        </section>
      ) : null}

      {filled.map((b) => (
        <section key={b.id} className="mx-job" aria-label={b.name}>
          <h3>{b.name}</h3>
          <div>
            {b.groups.map((group) => {
              const source = sources.get(group[0].source)!;
              const state = states.get(source.id);
              const stale = outdated(state, group[0].checkedOn);
              return (
                <div key={`${group[0].source}${group[0].page}`} className="mx-group" data-flag={state?.changedAt || stale ? "" : undefined}>
                  {stale ? (
                    <p className="mx-stale"><strong>先以原廠文件為準</strong>{state!.confirmedBy} 在 {day(state!.confirmedAt!)} 標記這份文件的數值要更新{state!.note ? `：${state!.note}` : "。"}</p>
                  ) : (
                    <dl>
                      {group.map((f) => (
                        <Value key={f.id} label={f.label} cond={f.cond} value={f.value} note={f.note} />
                      ))}
                    </dl>
                  )}
                  {state?.changedAt ? <p className="mx-stale">來源有變動，用之前先打開原廠頁核對。</p> : null}
                  {group.some((f) => f.safety) ? <p className="mx-safe">安全項目：動手前打開原廠頁再對一次。</p> : null}
                  <Cite source={source} page={group[0].page} checkedOn={group[0].checkedOn} />
                </div>
              );
            })}
            {b.conflicts.map((c) => (
              <div key={c.label + c.cond} className="mx-group" data-flag="">
                <p className="mx-stale"><strong>{c.label}{c.cond ? `（${c.cond}）` : ""}：原廠手冊前後寫法不同</strong>不選哪一個，請看車上標示或問原廠。</p>
                <dl>
                  {c.readings.map((r) => <Value key={r.page} label={`PDF 第 ${r.page} 頁寫`} value={r.value} />)}
                </dl>
                {c.readings.map((r) => <Cite key={r.page} source={sources.get(r.source)!} page={r.page} checkedOn={c.checkedOn} />)}
              </div>
            ))}
          </div>
        </section>
      ))}

      {empty.length || (!job && !torque) ? (
        <section className="mx-none" aria-label="待補">
          <strong>原廠資料待補</strong>
          <p>{[...empty.map((e) => e.name), ...(job || torque ? [] : ["扭力表"])].join("、")}。{docs.length ? "公開文件沒有寫，或還沒有人核對。" : "這台車的手冊不在原廠公開網站。"}</p>
          <p>{brand.restricted}</p>
        </section>
      ) : null}

      {faults.length && obd && (showExtra || code) ? (
        <section className="mx-job" aria-label="故障碼">
          <h3>故障碼</h3>
          <details open={Boolean(code)}>
            <summary>{faults.length} 筆，依原廠 OBD 故障碼表（PDF 頁碼）</summary>
            <table>
              <thead className="vh"><tr><th>代碼</th><th>檢查哪裡</th><th>頁</th></tr></thead>
              <tbody>{faults.map((f) => <tr key={f.code + f.part + f.fault}><th scope="row">{f.code}</th><td><b>{f.part}</b>{f.fault}</td><td><a href={`${obd.url}#page=${f.at[model.id]}`} target="_blank" rel="noreferrer" aria-label={`${f.code} 原廠 PDF 第 ${f.at[model.id]} 頁`}>第 {f.at[model.id]} 頁</a></td></tr>)}</tbody>
            </table>
            <p>這張表只說要檢查哪裡。拆裝與量測步驟在經銷商用的維修手冊。排除後要用診斷工具清除故障碼。</p>
            <Cite source={obd} checkedOn={faults[0].checkedOn} />
          </details>
        </section>
      ) : null}

      {showExtra ? (
        <section className="mx-job" aria-label="診斷系統">
          <h3>診斷系統</h3>
          <div>
            <p className="mx-tool">{brand.diagnostic.tool}</p>
            <dl className="mx-plain">
              <div><dt>做什麼</dt><dd>{brand.diagnostic.does}</dd></div>
              <div><dt>誰能取得</dt><dd>{brand.diagnostic.who}</dd></div>
              <div><dt>去哪裡問</dt><dd>{brand.diagnostic.apply}</dd></div>
            </dl>
            <div className="mx-links">
              {brand.phone ? <a href={`tel:${squash(brand.phone)}`}>原廠客服 {brand.phone}</a> : null}
              {brand.diagnostic.evidence.map((e) => {
                const s = sources.get(e.source)!;
                return <a key={e.source} href={`${s.url}${e.page && s.url.includes(".pdf") ? `#page=${e.page}` : ""}`} target="_blank" rel="noreferrer">依據：{e.label}{e.page ? ` PDF 第 ${e.page} 頁` : ""}</a>;
              })}
            </div>
          </div>
        </section>
      ) : null}

      {!job ? (
        <>
          <section className="mx-job" aria-label="召回">
            <h3>召回</h3>
            <div>
              <p>保養前先查一次。用車身號碼或車型在原廠頁查，這裡不代替查詢結果。</p>
              <div className="mx-links">{brand.recall.map((id) => sources.get(id)!).map((s) => <a key={s.id} href={s.url} target="_blank" rel="noreferrer">{s.title}</a>)}</div>
            </div>
          </section>
          <section className="mx-job" aria-label="原廠文件">
            <h3>原廠文件</h3>
            <ul className="mx-docs">
              {[...docs, ...brand.portals.map((p) => sources.get(p)!)].map((s) => {
                const st = states.get(s.id);
                return (
                  <li key={s.id}>
                    <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
                    <span>{ACCESS[s.access]}，{s.language === "en" ? "英文" : "中文"}，{s.publisher}{s.edition ? `，${s.edition}` : ""}</span>
                    <span>{s.lastChecked.replaceAll("-", "/")} 重新打開核對{st ? `，${day(st.checkedAt)} 自動檢查${{ ok: "沒有變動", changed: "有變動", missing: "連結失效", unreachable: "連不上", blocked: "網站不允許" }[st.result]}` : ""}{s.check.why ? `。${s.check.why}` : ""}</span>
                    {st?.confirmedBy ? <span>{st.confirmedBy} 在 {day(st.confirmedAt!)} 確認：{st.outcome === "still_valid" ? "數值仍正確" : "數值要更新"}{st.note ? `（${st.note}）` : ""}</span> : null}
                  </li>
                );
              })}
            </ul>
          </section>
          <ShopManuals tools={tools} model={model} />
        </>
      ) : null}
    </article>
  );
}
