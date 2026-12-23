"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CheckResult } from "@/lib/check/diagnose";
import { LIMITS, MILEAGE_PRESETS, MORE_BIKES, POPULAR_BIKES, SYMPTOMS, type Symptom } from "@/lib/check/options";
import { shopInfo } from "@/lib/data";
import { trackMarketing } from "@/lib/marketing/track";

type Spec = CheckResult["catalog"]["specs"][number];

function SpecGroup({ group, open }: { group: Spec; open: boolean }) {
  return (
    <details className="check-specs" open={open}>
      <summary>
        {group.category} <small>{group.rows.length} 筆</small>
      </summary>
      <table>
        <thead>
          <tr>
            <th scope="col">料號／型號</th>
            <th scope="col">適用型式</th>
            <th scope="col">出處</th>
          </tr>
        </thead>
        <tbody>
          {group.rows.map((row) => (
            <tr key={row.item + row.partNo}>
              <td>
                <code>{row.partNo}</code>
                <small>{row.item}</small>
              </td>
              <td className="check-models">
                {row.models.map((m) => (
                  <a key={m.model} href={m.url} target="_blank" rel="noopener noreferrer">
                    {m.model}
                  </a>
                ))}
              </td>
              <td>
                {row.source}{" "}
                <a
                  href={row.models[0].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`核對官方手冊：${row.partNo}（${row.models[0].model}）`}
                >
                  核對官方手冊 ↗
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function Result({ result }: { result: CheckResult }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, [result]);
  const { catalog, urgency } = result;
  const compact = catalog.specs.reduce((n, g) => n + g.rows.length, 0) > 8;

  return (
    <section className="check-result" aria-labelledby="check-result-title">
      <header className={`check-verdict check-${urgency.level}`}>
        <span className="check-badge">{urgency.label}</span>
        <h2 id="check-result-title" ref={heading} tabIndex={-1}>
          {result.bikeModel} 的檢查方向
        </h2>
        <p>{result.summary}</p>
        <p>
          <strong>{urgency.advice}</strong>
        </p>
        <p className="check-disclaimer">{result.disclaimer}。以下是常見可能，不是診斷結果。</p>
      </header>

      <section aria-labelledby="check-causes">
        <h3 id="check-causes">3 個常見可能原因與檢查重點</h3>
        <ol className="check-causes">
          {result.causes.map((c) => (
            <li key={c.title}>
              <h4>{c.title}</h4>
              <p>{c.why}</p>
              <p>
                <strong>現場檢查：</strong>
                {c.check}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {result.mileageChecklist ? (
        <section aria-labelledby="check-mileage">
          <h3 id="check-mileage">依里程建議檢查</h3>
          <p>
            <strong>{result.mileageChecklist.title}</strong>
          </p>
          <ul className="check-list">
            {result.mileageChecklist.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="check-cta" aria-labelledby="check-next">
        <h3 id="check-next">下一步：{result.recommendedServiceName}</h3>
        <div className="check-actions">
          <Link className="action" href={result.bookingHref}>
            帶入這台車與症狀預約進廠 →
          </Link>
          <Link className="journal-line-btn" href="/line">
            加入 LINE 直接問師傅
          </Link>
          <a className="journal-tel" href={shopInfo.telHref}>
            {shopInfo.phone}
          </a>
        </div>
        <p className="check-note">會帶入車款、里程與選取的症狀，不會自動送出。補充說明不會帶過去，請當面或來電告訴師傅。</p>
      </section>

      <section aria-labelledby="check-catalog">
        <h3 id="check-catalog">這台車的台灣原廠手冊耗材參考</h3>
        <p className="check-note">{catalog.note}</p>
        {catalog.specs.map((g, i) => (
          <SpecGroup key={g.category} group={g} open={!compact || i === 0} />
        ))}
        {catalog.missing.length > 0 ? (
          <p className="check-note">{catalog.missing.join("、")}沒有已核對的官方料號，因此不列出，請到店依實車確認。</p>
        ) : null}
      </section>

      <section aria-labelledby="check-guides">
        <h3 id="check-guides">相關天母保養指南</h3>
        <ul className="check-guides">
          {result.relatedGuides.map((g) => (
            <li key={g.slug}>
              <Link href={`/guide/${g.slug}`}>{g.title}</Link>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}

export function CheckClient() {
  const [bike, setBike] = useState("");
  const [km, setKm] = useState("");
  const [symptoms, setSymptoms] = useState<Symptom[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CheckResult | null>(null);

  async function submit() {
    if (!bike.trim()) return setError("請先選擇或輸入車款。");
    if (!symptoms.length) return setError("請至少選一個症狀。");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bikeModel: bike, symptoms, mileageKm: km ? Number(km) : undefined, note: note || undefined }),
      });
      const data = await res.json();
      if (res.ok) {
        setResult(data);
        trackMarketing("check_submit");
      } else setError(data.error);
    } catch {
      setError("連線失敗，請再試一次，或直接來電。");
    } finally {
      setBusy(false);
    }
  }

  // Not a <form>: without JavaScript a submit would put the note into the URL.
  return (
    <div className="check-layout">
      <div className="check-form" role="group" aria-label="車況快篩">
        <fieldset>
          <legend>1. 你的車款</legend>
          <div className="check-pills">
            {POPULAR_BIKES.map((b) => (
              <button key={b} type="button" aria-pressed={bike === b} onClick={() => setBike(b)}>
                {b}
              </button>
            ))}
          </div>
          <label className="field">
            找不到？輸入車名或型式
            <input
              list="check-bikes"
              value={bike}
              maxLength={LIMITS.bike}
              autoComplete="off"
              placeholder="例如 JET SR、Address 110"
              onChange={(e) => setBike(e.target.value)}
            />
          </label>
          <datalist id="check-bikes">
            {[...POPULAR_BIKES, ...MORE_BIKES].map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </fieldset>

        <fieldset>
          <legend>2. 目前里程（選填）</legend>
          <div className="check-pills">
            {MILEAGE_PRESETS.map((n, i) => (
              <button key={n} type="button" aria-pressed={km === String(n)} onClick={() => setKm(km === String(n) ? "" : String(n))}>
                {n.toLocaleString("en-US")}
                {i === MILEAGE_PRESETS.length - 1 ? "+" : ""} km
              </button>
            ))}
          </div>
          <label className="field">
            里程（km）
            <input
              inputMode="numeric"
              value={km}
              maxLength={6}
              autoComplete="off"
              placeholder="例如 12000"
              onChange={(e) => setKm(e.target.value.replace(/\D/g, ""))}
            />
          </label>
        </fieldset>

        <fieldset>
          <legend>3. 症狀（可複選）</legend>
          <div className="check-pills">
            {SYMPTOMS.map((s) => (
              <label key={s}>
                <input
                  type="checkbox"
                  checked={symptoms.includes(s)}
                  onChange={(e) => setSymptoms(e.target.checked ? [...symptoms, s] : symptoms.filter((x) => x !== s))}
                />
                {s}
              </label>
            ))}
          </div>
          <label className="field">
            補充說明（選填）
            <textarea
              value={note}
              maxLength={LIMITS.note}
              autoComplete="off"
              aria-describedby="check-note-hint"
              placeholder="例如上坡特別明顯"
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <p className="check-note" id="check-note-hint">
            請勿填車牌或電話。我們不儲存你填的內容；車牌與電話會先遮蔽，若啟用 AI 潤飾，遮蔽後的文字會交由 Google Gemini 處理。
          </p>
        </fieldset>

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="action check-submit" type="button" disabled={busy} onClick={submit}>
          {busy ? "查詢中…" : "查規格與可能原因"}
        </button>
      </div>

      {result ? (
        <Result result={result} />
      ) : (
        <aside className="check-empty">
          <h2>你會看到</h2>
          <ul className="check-list">
            <li>3 個常見可能原因，以及現場會怎麼檢查</li>
            <li>依里程整理的檢查清單</li>
            <li>台灣原廠手冊的火星塞、電瓶等規格，附官方出處</li>
          </ul>
          <p className="check-note">沒有官方資料的項目會直接說明，不會用其他地區或副廠料號代替。</p>
        </aside>
      )}
    </div>
  );
}
