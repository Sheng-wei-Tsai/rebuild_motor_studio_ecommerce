"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SignIn } from "@/components/admin/SignIn";
import { adminFetch, signOut } from "@/components/admin/api";
import type { AccessData } from "@/lib/admin/access";
import { eventName } from "./events";
import "@/components/admin/signin.css";
import "./access.css";

type Load = { state: "loading" | "login" } | { state: "ready"; data: AccessData };
type Person = AccessData["people"][number];
type Device = Person["devices"][number];
type Invited = { code: string; link: string; qr: string; minutes: number; person: string };

const when = (at: string) => new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(at));
const day = (at: string) => new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", dateStyle: "medium" }).format(new Date(at));
const BY = { setup: "用電腦上的設定代碼加入", invite: "用邀請代碼加入", recovery: "用備用代碼加入" };

/** Who can sign in, with which phones, and what happened lately. */
export function Access() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState("");
  const [invited, setInvited] = useState<Invited | null>(null);
  const [sheet, setSheet] = useState<string[] | null>(null);
  const [name, setName] = useState("");

  const refresh = useCallback(async () => {
    const res = await adminFetch("/api/admin/access").catch(() => null);
    const data = await res?.json().catch(() => null);
    if (res?.ok) setLoad({ state: "ready", data });
    else if (res && (res.status === 401 || (res.status === 503 && data?.mode))) setLoad({ state: "login" });
    else setProblem("現在讀不到資料，請重新整理。");
  }, []);
  useEffect(() => {
    // Initial load from the owner API (external system), not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  async function act<T>(body: Record<string, unknown>): Promise<T | null> {
    setBusy(true);
    setProblem("");
    setNotice("");
    const res = await adminFetch("/api/admin/access", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (res?.ok) return data as T;
    if (res?.status === 401) setLoad({ state: "login" });
    else setProblem(data?.code === "fresh_passkey" || data?.code === "confirm_passkey" ? "沒有確認是本人，所以沒有改。" : (data?.error ?? "沒有成功，請再試一次。"));
    return null;
  }
  async function change(body: Record<string, unknown>, done: string) {
    const data = await act<AccessData>(body);
    setAsking("");
    if (!data) return;
    // This very phone was signed out or turned off.
    if (load.state === "ready" && body.id === load.data.thisDevice) return setLoad({ state: "login" });
    setLoad({ state: "ready", data });
    setNotice(done);
  }
  async function invite(person: { id: string } | { name: string }) {
    const made = await act<Invited>({ action: "invite", ...person });
    if (!made) return;
    setInvited(made);
    setName("");
    await refresh();
  }
  async function recovery() {
    const made = await act<{ codes: string[] }>({ action: "recovery" });
    setAsking("");
    if (!made) return;
    setSheet(made.codes);
    await refresh();
  }

  if (load.state !== "ready")
    return (
      <div className="hub container">
        <div className="stamp">SHOP DESK</div>
        <h1>誰能登入</h1>
        {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
        {load.state === "login" ? <SignIn onSignedIn={refresh} /> : <p role="status">讀取中…</p>}
      </div>
    );

  const { data } = load;
  const mine = data.people.find((p) => p.id === data.me);
  const phones = data.people.flatMap((p) => p.devices.map((d) => ({ ...d, person: p.name })));
  const fresh = phones.filter((d) => d.isNew);
  const here = phones.find((d) => d.id === data.thisDevice);
  const demo = data.mode === "demo";

  return (
    <div className="hub container access">
      <div className="stamp">SHOP DESK</div>
      <div className="hubbar">
        <h1>誰能登入</h1>
        <div className="pills">
          <Link href="/admin">回店主工作台</Link>
          <button type="button" onClick={async () => ((await signOut()) ? setLoad({ state: "login" }) : setProblem("登出失敗，請再試一次。"))}>登出</button>
        </div>
      </div>
      {demo ? <p className="access-demo">示範模式：沒有真的手機名單，按了也不會生效。正式網站用刷臉或指紋登入。</p> : null}
      {fresh.length ? (
        <div className="access-alert" role="alert">
          <b>最近多了{fresh.length === 1 ? "一支" : ` ${fresh.length} 支`}手機</b>
          {fresh.map((d) => <p key={d.id}>{d.person}的 {d.name}，{when(d.addedAt)}{BY[d.addedBy]}</p>)}
          <p>不是你們加的？馬上在下面按「停用」。</p>
        </div>
      ) : null}
      {here?.addedBy === "recovery" && phones.some((d) => d.person === here.person && d.id !== here.id) ? <p className="access-alert">你是用備用代碼加入的。舊手機如果不見了，請在下面停用它，再印一張新的備用代碼。</p> : null}
      {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
      {notice ? <p className="notice" role="status">{notice}</p> : null}

      {data.people.map((person) => (
        <section key={person.id} className="access-person" aria-label={person.name}>
          <header>
            <h2>{person.name}{person.id === data.me ? <small>你</small> : null}</h2>
            <button type="button" disabled={busy} onClick={() => invite({ id: person.id })}>加一支手機</button>
          </header>
          {person.devices.length ? null : <p>還沒有手機加入。</p>}
          {person.devices.map((d) => (
            <Phone key={d.id} device={d} here={d.id === data.thisDevice} busy={busy} asking={asking} setAsking={setAsking}
              onSignOut={() => change({ action: "sign_out", id: d.id }, `${person.name}的 ${d.name} 已經登出。`)}
              onDisable={() => change({ action: "disable", id: d.id }, `${person.name}的 ${d.name} 已經停用，不能再登入。`)} />
          ))}
          {person.id === data.me ? null : asking === `person ${person.id}` ? (
            <Sure text={`${person.name}的手機全部停用，也不能再加入。`} yes="確定移除" busy={busy} onYes={() => change({ action: "remove_person", id: person.id }, `${person.name}已經移除。`)} onNo={() => setAsking("")} />
          ) : (
            <button type="button" className="access-quiet" disabled={busy} onClick={() => setAsking(`person ${person.id}`)}>移除{person.name}</button>
          )}
        </section>
      ))}

      {invited ? (
        <section className="access-code" aria-label="加入代碼">
          <h2>讓{invited.person}用新手機掃描</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={invited.qr} alt="加入用 QR code" width={260} height={260} />
          <p>掃不到就在新手機打開 {invited.link.split("#")[0].replace(/^https?:\/\//, "")}，輸入：</p>
          <strong>{invited.code}</strong>
          <p>{invited.minutes} 分鐘內有效，只能用一次。請當面掃，不要用 LINE 傳。</p>
          <button type="button" onClick={() => setInvited(null)}>好了，收起來</button>
        </section>
      ) : null}

      <div className="access-pair">
        <section className="panel">
          <h2>加一個人</h2>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); void invite({ name }); }}>
            <label>名字<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" required /></label>
            <button className="primary" disabled={busy || demo}>產生加入代碼</button>
          </form>
          <p>加進來的人看得到全部後台資料，包含客人的電話。只給需要的人。</p>
        </section>
        <section className="panel">
          <h2>備用代碼</h2>
          <p>{data.recoveryLeft ? <>你還有 <b>{data.recoveryLeft} 組</b>沒用過。</> : <b>你還沒有備用代碼。</b>}手機都不見時，用它加入新手機。印出來，收在店外安全的地方，不要拍照。</p>
          {asking === "recovery" ? <Sure text="舊的那張會馬上失效。" yes="產生新的" busy={busy} onYes={recovery} onNo={() => setAsking("")} />
            : <button type="button" className="primary" disabled={busy || demo} onClick={() => (data.recoveryLeft ? setAsking("recovery") : void recovery())}>{data.recoveryLeft ? "換一張新的" : "產生備用代碼"}</button>}
        </section>
      </div>

      {sheet ? (
        <section className="sheet" aria-label="備用代碼">
          {/* No shop name: a sheet that gets lost should say as little as possible. */}
          <h2>備用代碼</h2>
          <p>{mine?.name}，{day(new Date().toISOString())}。每組只能用一次。手機不見時，在後台網址後面加 /admin/join 打開，輸入一組，就能加入新手機。</p>
          <ol>{sheet.map((code) => <li key={code}>{code}</li>)}</ol>
          <p className="sheet-keep">只顯示這一次。印好或抄好再關掉。</p>
          <div className="pills">
            <button type="button" className="primary" onClick={() => window.print()}>列印</button>
            <button type="button" onClick={() => setSheet(null)}>收好了，關掉</button>
          </div>
        </section>
      ) : null}

      <details className="access-log">
        <summary>最近發生的事</summary>
        <ul>
          {data.log.map((line, i) => (
            <li key={i}><time dateTime={line.at}>{when(line.at)}</time><span>{eventName(line.event)}{line.about ? `：${line.about}` : ""}</span><small>{[line.person, line.device].filter(Boolean).join("　")}</small></li>
          ))}
        </ul>
        {data.refusedCodes ? <p>過去 24 小時記到 {data.refusedCodes} 次輸入錯的代碼（每小時最多記 30 次）。輸入錯的進不來，所以不逐行列出。</p> : null}
        <p>紀錄保留兩年，任何人都不能從後台修改或刪除。</p>
      </details>
    </div>
  );
}

function Phone({ device: d, here, busy, asking, setAsking, onSignOut, onDisable }: { device: Device; here: boolean; busy: boolean; asking: string; setAsking: (what: string) => void; onSignOut: () => void; onDisable: () => void }) {
  return (
    <article className="access-phone" data-here={here || undefined}>
      <div>
        <b>{d.name}</b>{here ? <mark>這一支</mark> : null}
        <p>{day(d.addedAt)}{BY[d.addedBy]}{d.lastUsedAt ? `，上次登入 ${when(d.lastUsedAt)}` : "，還沒登入過"}</p>
        {d.synced ? <p>會同步：同一個 Apple 或 Google 帳號的其他裝置也能用它登入。</p> : null}
        <p className={d.sessions.length ? "access-on" : ""}>{d.sessions.length ? d.sessions.map((s) => `${s.browser} 登入中，${when(s.seen)} 還在用`).join("；") : "目前沒有登入"}</p>
      </div>
      {asking === d.id ? <Sure text={here ? "停用後，這支手機就不能再登入。" : "停用後不能再登入，用它做的代碼也會失效。"} yes="確定停用" busy={busy} onYes={onDisable} onNo={() => setAsking("")} /> : (
        <div className="access-acts">
          <button type="button" disabled={busy || !d.sessions.length} onClick={onSignOut}>登出這支手機</button>
          <button type="button" className="access-off" disabled={busy} onClick={() => setAsking(d.id)}>停用</button>
        </div>
      )}
    </article>
  );
}

function Sure({ text, yes, busy, onYes, onNo }: { text: string; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="access-sure" role="group" aria-label={yes}>
      <p>{text}</p>
      <button type="button" className="primary" disabled={busy} onClick={onYes}>{yes}</button>
      <button type="button" disabled={busy} onClick={onNo}>取消</button>
    </div>
  );
}
