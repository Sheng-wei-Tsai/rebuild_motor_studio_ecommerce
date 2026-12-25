"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SaveTicket } from "@/components/BookingTicket";
import { TrackedLink } from "@/components/marketing/TrackedLink";
import { STATUS_LABELS, slotLabel, type BookingDay, type BookingFieldErrors } from "@/lib/booking";
import type { LinkBooking } from "@/lib/booking/http";
import { newBookingToken } from "@/lib/booking/token";
import { LIMITS } from "@/lib/check/options";
import { chestDrawers } from "@/lib/chest";
import { brands, services, shopInfo } from "@/lib/data";
import { opened } from "@/components/chest/pictures";

type Prefill = { bike: string; note: string; brandId: string };
type Props = {
  days: BookingDay[];
  firstDate: string;
  /** False: the shop takes bookings by phone only. */
  online: boolean;
  initial?: string;
  prefill?: Prefill;
};

const PhoneLink = () => <TrackedLink className="button button-call" event="booking_click" href={shopInfo.telHref}>致電 {shopInfo.phone}</TrackedLink>;

/** The day, and every time on it with what is left. A full one stays on show, so nobody wonders where it went. */
export function SlotPicker({ days, firstDate, current }: { days: BookingDay[]; firstDate: string; current?: { date: string; time: string } }) {
  const [date, setDate] = useState(firstDate);
  const [time, setTime] = useState("");
  const day = days.find((d) => d.isoDate === date) ?? days.find((d) => d.isoDate === firstDate) ?? days[0];
  const all = [...(day?.times ?? []), ...(day?.full ?? [])].sort();
  return (
    <>
      <label className="field">希望日期
        <select name="date" required value={day?.isoDate} onChange={(e) => setDate(e.target.value)}>
          {days.map((d) => <option key={d.isoDate} value={d.isoDate} disabled={d.times.length === 0}>{d.label}{d.times.length === 0 && "（已滿）"}</option>)}
        </select>
      </label>
      <fieldset className="slots">
        <legend>希望時段</legend>
        {all.map((t) => {
          const own = current?.date === day.isoDate && current.time === t;
          const off = own || !day.times.includes(t);
          return (
            <label key={t}>
              <input type="radio" name="time" value={t} required disabled={off} checked={!off && time === t} onChange={() => setTime(t)} />
              <span><strong className="figures">{t}</strong>{own ? <small>原時段</small> : off ? <small>已滿</small> : day.left?.[t] ? <small>剩 {day.left[t]} 位</small> : null}</span>
            </label>
          );
        })}
      </fieldset>
    </>
  );
}

/** Values of every named field, or null after pointing at the first invalid one. */
export function readFields(fieldset: HTMLFieldSetElement | null) {
  if (!fieldset) return null;
  const values = new Map<string, string>();
  for (const field of Array.from(fieldset.elements)) {
    if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
      if (!field.reportValidity()) return null;
      if (field instanceof HTMLInputElement && field.type === "radio" && !field.checked) continue;
      values.set(field.name, field.value.trim());
    }
  }
  return values;
}

function Notice() {
  return (
    <details className="booking-notice">
      <summary>個人資料蒐集告知</summary>
      <ul>
        <li>蒐集者：{shopInfo.nameCn}（{shopInfo.addressCn}）。</li>
        <li>目的：安排與聯絡這次預約，並留下您的服務紀錄，下次進廠時可以查。不用於行銷。</li>
        <li>項目：稱呼、電話、車款、服務、時段與您填的備註。請勿填寫車牌。</li>
        <li>使用方式：只有門市人員登入後台後看得到。資料存放於網站使用的雲端主機與資料庫，可能位於台灣境外。</li>
        <li>期間：保留到您要求刪除。系統不會自動刪除。</li>
        <li>您可以隨時致電 {shopInfo.phone} 要求查詢、閱覽、複製、補充、更正、停止使用或刪除。</li>
        <li>不提供時無法線上預約，仍可直接致電。</li>
      </ul>
    </details>
  );
}

function Received({ booking, token }: { booking: LinkBooking; token: string }) {
  const [copied, setCopied] = useState("");
  const path = `/booking/status#${token}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + path);
      setCopied("已複製連結");
    } catch {
      setCopied("無法自動複製，請打開連結後從網址列複製");
    }
  }
  return (
    <div className="booking-card pad enamel">
      <div className="booking-state" role="status">
        <h2>{STATUS_LABELS[booking.status]}</h2>
        {"ref" in booking && <p>{slotLabel(booking.date, booking.time)} · {booking.service} · 編號 {booking.ref}</p>}
      </div>
      <p>
        這還不是確定的預約。門市確認後，狀態會更新在您的專屬連結，我們不會另外傳簡訊，請記得回來查看。
      </p>
      <p><strong>請先存下連結。</strong>查詢、改期和取消都靠它，遺失後只能致電處理。拿到連結的人都能更改這筆預約，請勿轉傳。</p>
      <div className="button-row">
        <Link className="button" href={path} prefetch={false}>查看、改期或取消</Link>
        <button className="button button-plain" type="button" onClick={copy}>複製連結</button>
        {"ref" in booking && <SaveTicket booking={booking} />}
      </div>
      <span aria-live="polite">{copied}</span>
    </div>
  );
}

export function BookingForm({ days, firstDate, online, initial, prefill }: Props) {
  const router = useRouter();
  const [summary, setSummary] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ booking: LinkBooking; token: string } | null>(null);
  // Kept across retries, so pressing send again can never make a second booking.
  const token = useRef("");
  const fields = useRef<HTMLFieldSetElement>(null);
  const selected = services.find(s => s.id === initial);
  const [serviceId, setServiceId] = useState(selected?.id);
  // The matching drawer of the shop's chest slides out as soon as a service is chosen.
  const service = services.find(s => s.id === serviceId);
  const drawer = chestDrawers.find(d => d.services.some(s => s.id === serviceId));
  const brand = brands.find(b => b.id === prefill?.brandId)?.nameCn;

  const summarize = (values: Map<string, string>) =>
    ["date", "time", "brand", "model"].map(key => values.get(key))
      .concat(services.find(s => s.id === values.get("service"))?.plainName, values.get("note")).filter(Boolean).join(" · ");

  function preview() {
    const values = readFields(fields.current);
    if (values) setSummary(summarize(values));
  }

  async function submit() {
    const values = readFields(fields.current);
    if (!values || busy) return;
    token.current ||= newBookingToken();
    setBusy(true);
    setProblem("");
    setSummary("");
    let status = 0;
    let data: { ok?: boolean; error?: string; booking?: LinkBooking; fieldErrors?: BookingFieldErrors } = {};
    try {
      const response = await fetch("/api/booking", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token: token.current,
          serviceId: values.get("service"),
          brandId: brands.find(b => b.nameCn === values.get("brand"))?.id ?? "other",
          model: values.get("model"),
          note: values.get("note"),
          date: values.get("date"),
          time: values.get("time"),
          name: values.get("name"),
          phone: values.get("phone"),
          consent: true,
        }),
        signal: AbortSignal.timeout(20_000),
      });
      status = response.status;
      data = await response.json();
    } catch {
      // No usable answer: treated as not received below.
    }
    setBusy(false);
    if (data.ok && data.booking) return setDone({ booking: data.booking, token: token.current });
    if (data.fieldErrors) setProblem(Object.values(data.fieldErrors).join("、"));
    else if (data.error === "slot_full") setProblem("這個時段剛被約滿，請改選其他時段。");
    else {
      setProblem(status === 429 ? "送出次數過多，請稍後再試，或直接致電。" : "沒有收到系統確認，這筆需求還不算送出。可以再按一次送出（不會重複），或直接致電。");
      setSummary(summarize(values));
    }
    if (data.fieldErrors || data.error === "slot_full") router.refresh();
  }

  if (done) return <Received {...done} />;

  // Online it comes first: nobody should fill in a page for a time that is taken.
  const when = <>
    <h2>哪天方便</h2>
    <SlotPicker days={days} firstDate={firstDate} />
  </>;

  return (
    <fieldset ref={fields} className="booking-form pad enamel"
      aria-label={online ? "線上預約需求" : "電話預約需求"} onChange={() => { setSummary(""); setProblem(""); }}>
      {(prefill?.bike || prefill?.note) && <p className="booking-hint">已帶入前一頁的內容，請確認或修改。這裡不會自動送出。</p>}
      {online && when}
      <h2>車子和要做的事</h2>
      <label className="field">服務項目
        <select name="service" defaultValue={selected?.id ?? ""} required onChange={(e) => setServiceId(e.target.value)}>
          <option disabled value="">請選擇服務</option>
          {services.map(s => <option key={s.id} value={s.id}>{s.plainName}</option>)}
        </select>
      </label>
      {drawer && service && (
        <div className="booking-drawer lacquer">
          <Image key={drawer.id} src={opened[drawer.id as keyof typeof opened].wide} alt="" sizes="320px" loading="eager" />
          <p><span className="figures">{service.duration}</span>{service.price}，檢查車況後說明費用。</p>
        </div>
      )}
      <div className="field-pair">
        <label className="field">品牌
          <select name="brand" defaultValue={brand ?? ""} required>
            <option disabled value="">請選擇品牌</option>
            {brands.map(b => <option key={b.id}>{b.nameCn}</option>)}
            <option>其他品牌</option>
          </select>
        </label>
        <label className="field">車型年份
          <input name="model" defaultValue={prefill?.bike} autoComplete="off" required maxLength={45} pattern=".*\S.*" placeholder="例如野狼 125" />
        </label>
      </div>
      <label className="field">症狀或備註（選填）
        <textarea name="note" autoComplete="off" defaultValue={prefill?.note} maxLength={LIMITS.bookingNote} placeholder="例如起步會抖" />
      </label>
      <p className="booking-note">車型和備註請勿填寫車牌、電話或個資。</p>
      {!online && when}
      {online ? <>
        <h2>怎麼聯絡您</h2>
        <div className="field-pair">
          <label className="field">稱呼
            <input name="name" autoComplete="name" required maxLength={30} pattern=".*\S.*" placeholder="例如陳先生" />
          </label>
          <label className="field">聯絡電話
            <input name="phone" type="tel" autoComplete="tel" required minLength={8} maxLength={24} placeholder="門市確認時段用" />
          </label>
        </div>
        <Notice />
        <label className="booking-consent">
          <input className="tick" name="consent" type="checkbox" required />
          <span>我已閱讀並同意上述個人資料蒐集告知</span>
        </label>
        <button className="button" type="button" disabled={busy} onClick={submit}>{busy ? "送出中…" : "送出預約需求"}</button>
      </> : <button className="button" type="button" onClick={preview}>整理預約需求</button>}
      {problem && <p className="error" role="alert">{problem}</p>}
      {summary && <div className="booking-state" role="status">
        <strong>{summary}</strong>
        <p>尚未送出預約。請致電告知以上需求，由門市確認時間。</p>
        <PhoneLink />
      </div>}
    </fieldset>
  );
}
