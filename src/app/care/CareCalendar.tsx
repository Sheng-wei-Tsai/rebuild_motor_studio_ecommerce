"use client";

import Link from "next/link";
import { useState } from "react";
import {
  CARE_ITEMS, EMISSION_RULE, MAX_DAYS, addDays, careItem, dayForMileage, defaultCareDay, emissionDay, emissionWindow,
  googleCalendarUrl, inRange, isClosed, tripDay, type CareId,
} from "@/lib/care-calendar";

type Props = { initial: CareId; today: string; base: string; channel: "line" | "direct" };

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const parts = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d, week: weekdays[new Date(`${iso}T00:00:00Z`).getUTCDay()] };
};
const short = (iso: string) => { const { y, m, d } = parts(iso); return `${y} 年 ${m} 月 ${d} 日`; };
const whole = (text: string) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : NaN);

export function CareCalendar({ initial, today, base, channel }: Props) {
  const [id, setId] = useState<CareId>(initial);
  const [date, setDate] = useState(defaultCareDay(initial, today));
  const [km, setKm] = useState({ now: "", next: "", weekly: "" });
  const [month, setMonth] = useState("");
  const [done, setDone] = useState(false);
  const [leave, setLeave] = useState("");

  const item = careItem(id)!;
  const filled = Boolean(km.now && km.next && km.weekly);
  const estimate = filled ? dayForMileage(whole(km.now), whole(km.next), whole(km.weekly), today) : null;
  const range = month ? emissionWindow(Number(month), today, done) : null;
  const last = addDays(today, MAX_DAYS);
  const valid = inRange(date, today);
  const outside = id === "emission-test" && range && valid && (date < range.from || date > range.to);
  const page = parts(valid ? date : defaultCareDay(id, today));

  function choose(next: CareId) {
    setId(next);
    setDate(defaultCareDay(next, today));
    setMonth("");
    setLeave("");
    setKm({ now: "", next: "", weekly: "" });
  }
  function typeKm(key: keyof typeof km, value: string) {
    const next = { ...km, [key]: value };
    setKm(next);
    if (!next.now || !next.next || !next.weekly) return;
    const result = dayForMileage(whole(next.now), whole(next.next), whole(next.weekly), today);
    if ("date" in result) setDate(result.date);
  }
  function pickMonth(value: string, isDone: boolean) {
    setMonth(value);
    setDone(isDone);
    if (value) setDate(emissionDay(emissionWindow(Number(value), today, isDone), today));
  }

  const kmField = (key: keyof typeof km, label: string, placeholder: string) => (
    <label className="field">{label}
      <input inputMode="numeric" autoComplete="off" maxLength={6} placeholder={placeholder} value={km[key]} onChange={(e) => typeKm(key, e.target.value)} />
    </label>
  );

  return (
    <div className="care-layout">
      <div className="care-form">
        <fieldset>
          <legend>要記得什麼</legend>
          <div className="care-items">
            {CARE_ITEMS.map((i) => (
              <label key={i.id}>
                <input type="radio" name="care" value={i.id} checked={id === i.id} onChange={() => choose(i.id)} />
                {i.name}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>哪一天</legend>
          <p>{item.why}</p>
          {id === "maintenance" && (
            <>
              <div className="care-km">
                {kmField("now", "現在里程（公里）", "例如 12300")}
                {kmField("next", "下次保養里程", "看貼紙或手冊")}
                {kmField("weekly", "每週大約騎幾公里", "例如 80")}
              </div>
              {estimate && "error" in estimate && <p className="error" role="alert">{estimate.error}</p>}
              {estimate && "date" in estimate && <p role="status">照這個騎法，大約在 {short(estimate.date)}。這是估算，里程先到就先來。</p>}
              <p className="care-note">每款車的週期不同，請照你的車主手冊。里程只在你的手機裡計算，不會送出。</p>
            </>
          )}
          {id === "emission-test" && (
            <>
              <label className="field care-short">行照上的發照月份
                <select value={month} onChange={(e) => pickMonth(e.target.value, done)}>
                  <option value="">請選月份</option>
                  {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1} 月</option>)}
                </select>
              </label>
              <label className="care-check"><input type="checkbox" checked={done} onChange={(e) => pickMonth(month, e.target.checked)} />這一次已經驗過了，記下一次</label>
              {range && <p role="status">可以驗的期間：{short(range.from)}到 {short(range.to)}。</p>}
              <p className="care-note">規定出處：<a href={EMISSION_RULE} target="_blank" rel="noopener noreferrer">環境部公告</a>。電動機車不用驗排氣。</p>
            </>
          )}
          {id === "trip" && (
            <label className="field care-short">出發日期
              <input type="date" min={addDays(today, 2)} max={last} value={leave}
                onChange={(e) => { setLeave(e.target.value); if (inRange(e.target.value, today)) setDate(tripDay(e.target.value, today)); }} />
            </label>
          )}
          <label className="field care-short">提醒日期（可以自己改）
            <input type="date" required min={addDays(today, 1)} max={last} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          {!valid && <p className="error" role="alert">請選明天起兩年內的日期。</p>}
          {valid && isClosed(date) && <p className="error" role="status">這天是週日，門市公休。</p>}
          {outside && <p className="error" role="status">這天不在可以驗的期間內。</p>}
        </fieldset>
      </div>

      <div className="care-sheet enamel">
        <div className="care-leaf" aria-hidden="true">
          <b>{item.short}</b>
          <span>{page.y} 年 {page.m} 月</span>
          <strong key={date}>{page.d}</strong>
          <span>星期{page.week}</span>
        </div>
        <div className="care-save">
          <h2>存進手機</h2>
          <p>{valid ? <>{short(date)}早上 10 點提醒，前一天也會先提醒一次。</> : "先選一個日期。"}</p>
          {valid && (
            <div className="button-row">
              <a className="button" href={`/api/care/calendar?item=${id}&date=${date}&from=${channel}`} download>加入手機行事曆</a>
              <a className="button button-plain" href={googleCalendarUrl({ item, date, base, channel })} target="_blank" rel="noopener noreferrer">加入 Google 日曆</a>
            </div>
          )}
          <details>
            <summary>加不進去？</summary>
            <p>在 LINE 裡打開的話，先<a href={`/care?item=${id}&utm_source=${channel}&openExternalBrowser=1`}>改用瀏覽器開這一頁</a>，再重新選一次。</p>
            <p>還是不行，就打開手機的行事曆，自己新增一筆：日期照上面，標題寫「機車{item.short}」。</p>
          </details>
          <p className="care-note">這只是提醒，不是預約。要先排時間，可以現在就<Link href={`/booking?service=${item.service}`}>預約進廠</Link>。</p>
        </div>
      </div>
    </div>
  );
}
