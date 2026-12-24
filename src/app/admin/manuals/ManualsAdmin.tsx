"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { ManualsData } from "@/app/api/admin/manuals/route";
import { findModels, groupBy, JOBS, parseQuery, squash } from "@/lib/manuals/search";
import type { JobId } from "@/lib/manuals/types";
import { ModelSheet } from "./ModelSheet";
import { FaultList, outdated, post, ShopManuals, SourceReview, type Tools } from "./parts";
import "../journal/journal-admin.css";
import "./manuals.css";

type Load = { state: "loading" | "error" | "unavailable" } | { state: "login"; mode: string } | { state: "ready"; data: ManualsData };

export function ManualsAdmin() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [problem, setProblem] = useState("");

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/manuals", { cache: "no-store" });
      const data = await res.json();
      if (res.status === 503) return setLoad({ state: "unavailable" });
      if (res.status === 401) return setLoad({ state: "login", mode: data.mode });
      setLoad(res.ok ? { state: "ready", data } : { state: "error" });
    } catch {
      setLoad({ state: "error" });
    }
  }, []);

  useEffect(() => {
    // Initial load from the owner API (external system), not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  // Same session as /admin/journal.
  async function session(body: Record<string, unknown>) {
    const res = await post("/api/admin/journal", body).catch(() => null);
    setProblem(res?.ok ? "" : body.action === "login" ? "登入失敗，請確認權杖。" : "登出失敗，請再試一次。");
    if (res?.ok) await refresh();
  }

  if (load.state === "ready") return <Desk data={load.data} refresh={refresh} logout={() => session({ action: "logout" })} problem={problem} />;

  return (
    <div className="hub container jadmin-login">
      <div className="stamp">SERVICE LIBRARY　/　技師登入</div>
      <h1>原廠手冊查詢</h1>
      {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
      {load.state === "loading" ? <p>讀取中…</p> : null}
      {load.state === "unavailable" ? <p className="jadmin-problem">後台尚未設定登入權杖，無法使用。請先設定 JOURNAL_ADMIN_TOKEN。</p> : null}
      {load.state === "error" ? <><p className="jadmin-problem">讀取失敗。</p><button type="button" onClick={refresh}>再試一次</button></> : null}
      {load.state === "login" && load.mode === "demo" ? (
        <button type="button" className="primary" onClick={() => session({ action: "login", demo: true })}>以示範模式登入</button>
      ) : null}
      {load.state === "login" && load.mode === "token" ? (
        <form onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          void session({ action: "login", token: String(new FormData(e.currentTarget).get("token") ?? "") });
        }}>
          <label>店主權杖<input name="token" type="password" autoComplete="current-password" required /></label>
          <button type="submit" className="primary">登入</button>
        </form>
      ) : null}
    </div>
  );
}

const HEADLINE: Partial<Record<JobId, RegExp>> = { plug: /火星塞$/, tyre: /^胎壓/, brake: /規格/, belt: /更換|檢查/, coolant: /更換/, diag: /./ };

function Desk({ data, refresh, logout, problem }: { data: ManualsData; refresh: () => Promise<void>; logout: () => void; problem: string }) {
  const params = useSearchParams();
  const [typed, setTyped] = useState(params.get("q") ?? "");
  const brandParam = params.get("brand");
  const jobParam = params.get("job");
  const modelId = params.get("m");

  const go = useCallback((next: Record<string, string | null>, replace = false) => {
    const url = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(next)) if (v) url.set(k, v);
      else url.delete(k);
    const href = `${window.location.pathname}${url.size ? `?${url}` : ""}`;
    if (replace) window.history.replaceState(null, "", href);
    else window.history.pushState(null, "", href);
  }, []);

  // Back and forward change the address, so the box follows it.
  useEffect(() => {
    const follow = () => setTyped(new URLSearchParams(window.location.search).get("q") ?? "");
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, []);

  const tools: Tools = useMemo(() => {
    const sources = new Map(data.sources.map((s) => [s.id, s]));
    const states = new Map(data.states.map((s) => [s.id, s]));
    return { data, sources, states, refresh };
  }, [data, refresh]);
  const facts = useMemo(() => groupBy(data.facts, (f) => f.model), [data]);

  const q = parseQuery(typed, data.brands);
  const model = data.models.find((m) => m.id === modelId);
  // A bike opened from a link: the list beside it shows its own brand.
  const brand = q.brand ?? data.brands.find((b) => b.id === brandParam)?.id ?? (typed ? null : model?.brand) ?? null;
  const job = JOBS.find((j) => j.id === (q.job ?? jobParam))?.id ?? null;
  const looking = Boolean(brand || q.rest.length || job);
  const found = looking ? findModels(data.models, { brand, rest: q.rest }) : [];
  const waiting = data.states.filter((s) => s.changedAt && tools.sources.has(s.id));
  // Honda and Gogoro publish nothing we may copy per model: say that, not "not found".
  const bare = data.brands.find((b) => b.id === brand && !data.models.some((m) => m.brand === b.id));
  const jobName = JOBS.find((j) => j.id === job)?.name;

  const headline = (id: string) => {
    if (!job) return null;
    const list = (facts.get(id) ?? []).filter((f) => f.job === job);
    const f = list.find((x) => (HEADLINE[job] ?? /加油量|更換週期/).test(x.label)) ?? list[0];
    return f ? { label: f.cond ? `${f.label}（${f.cond}）` : f.label, value: f.value, hide: outdated(tools.states.get(f.source), f.checkedOn) || Boolean(tools.states.get(f.source)?.changedAt) } : undefined;
  };

  return (
    <div className="hub container mx" data-open={model ? "sheet" : "list"} data-job={job ?? undefined}>
      <div className="mx-top">
        <h1>原廠手冊查詢</h1>
        <nav aria-label="後台">
          <Link href="/admin">店主工作台</Link>
          <button type="button" onClick={logout}>登出</button>
        </nav>
      </div>
      {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}

      <form className="mx-search" role="search" onSubmit={(e) => {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur(); // puts the phone keyboard away
        if (found.length === 1) go({ m: found[0].id });
      }}>
        <label className="vh" htmlFor="mx-q">車型、型號代碼、工作或故障碼</label>
        <input id="mx-q" type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="GP 125 火星塞" value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            go({ q: e.target.value || null, m: null }, true);
          }} />
        {typed || brandParam || jobParam || model ? (
          <button type="button" onClick={() => { setTyped(""); go({ q: null, brand: null, job: null, m: null }); }}>清除</button>
        ) : null}
      </form>

      <div className="mx-brands" role="group" aria-label="品牌">
        {data.brands.map((b) => (
          <button key={b.id} type="button" aria-pressed={brand === b.id} onClick={() => { if (q.brand) setTyped(""); go({ brand: brand === b.id ? null : b.id, m: null, ...(q.brand ? { q: null } : {}) }); }}>
            {b.nameCn}
          </button>
        ))}
      </div>
      <div className="mx-jobs" role="group" aria-label="工作">
        {JOBS.map((j) => (
          <button key={j.id} type="button" aria-pressed={job === j.id} onClick={() => go({ job: job === j.id && !q.job ? null : j.id })}>{j.name}</button>
        ))}
      </div>

      {data.storage ? null : (
        <p className="mx-warn" role="status">讀不到來源變動記錄和本店手冊。數值仍是上次核對的內容，動手前請打開原廠頁再對一次。</p>
      )}

      <div className="mx-body">
        <div className="mx-list">
          {q.code ? <FaultList code={q.code} brand={brand} model={model?.id} tools={tools} open={(id) => go({ m: id })} /> : null}
          {looking && !q.code ? (
            <section aria-label="車型">
              <p className="mx-count" role="status">{found.length ? `${found.length} 個車型。先對型號代碼再看數值。` : bare ? `${bare.nameCn}：沒有逐車型的數值` : "找不到這個車型"}</p>
              {found.length ? (
                <ul className="mx-models">
                  {found.map((m) => {
                    const h = headline(m.id);
                    return (
                      <li key={m.id}>
                        <button type="button" aria-current={m.id === model?.id ? "true" : undefined} onClick={() => { go({ m: m.id }); window.scrollTo({ top: 0 }); }}>
                          <b>{m.name}</b>
                          <span>{m.codes.length ? m.codes.join("、") : m.docs.length ? "手冊未標型號代碼" : "沒有公開手冊"}</span>
                          {job ? h ? <em><small>{h.label}</small>{h.hide ? "來源有變動，先核對" : h.value}</em> : <em className="none"><small>{jobName}</small>原廠資料待補</em> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mx-none">
                  <strong>原廠資料待補</strong>
                  <p>{bare ? "每台車都要從下面的官方管道查，不要拿別家或相近車型的數值代替。" : "這裡只收原廠公開網站有的車型。舊款和停產車請直接問原廠，不要拿相近車型的數值代替。"}</p>
                  {brand ? <BrandHelp id={brand} tools={tools} /> : null}
                </div>
              )}
              {brand && found.length === 0 && q.rest.length === 0 ? null : brand && !model && found.length ? <BrandHelp id={brand} tools={tools} /> : null}
            </section>
          ) : null}
          {!looking && !q.code ? (
            <>
              {waiting.length ? (
                <section className="mx-review" aria-label="待核對">
                  <h2>原廠來源有變動，請技師核對</h2>
                  {waiting.map((s) => <SourceReview key={`${s.id}${s.changedAt}`} id={s.id} tools={tools} />)}
                </section>
              ) : null}
              <p className="mx-lead">選品牌，或直接打車型和工作。每個數值都附原廠 PDF 的頁碼（和紙本印的頁碼可能不同），沒有來源的不會出現。</p>
              <ShopManuals tools={tools} />
            </>
          ) : null}
        </div>
        {model ? <ModelSheet key={model.id} model={model} facts={facts.get(model.id) ?? []} job={job} code={q.code} tools={tools} close={() => go({ m: null })} allJobs={() => { if (q.job) setTyped(""); go({ job: null, ...(q.job ? { q: null } : {}) }); }} /> : null}
      </div>
    </div>
  );
}

function BrandHelp({ id, tools }: { id: string; tools: Tools }) {
  const b = tools.data.brands.find((x) => x.id === id)!;
  return (
    <div className="mx-help">
      <h2>{b.nameCn}官方管道</h2>
      <p>{b.restricted}</p>
      <div className="mx-links">
        {[...b.portals, ...b.recall].map((s) => tools.sources.get(s)!).map((s) => (
          <a key={s.id} href={s.url} target="_blank" rel="noreferrer">{s.title}{s.access === "public" ? "" : s.access === "purchase" ? "（付費）" : "（經銷商）"}</a>
        ))}
        {b.phone ? <a href={`tel:${squash(b.phone)}`}>原廠客服 {b.phone}</a> : null}
      </div>
    </div>
  );
}
