"use client";

import { useRef, useState } from "react";
import { TrackedLink } from "@/components/marketing/TrackedLink";
import { brands, serviceTimes, services, shopInfo } from "@/lib/data";
import type { BookingSlot } from "@/lib/booking";
import { LIMITS } from "@/lib/check/options";

type Prefill = { bike: string; note: string; brandId: string };

export function BookingForm({ slots, initial, prefill }: { slots: BookingSlot[]; initial?: string; prefill?: Prefill }) {
  const [summary, setSummary] = useState("");
  const selected = services.find(s => s.id === initial);
  const brand = brands.find(b => b.id === prefill?.brandId)?.nameCn;
  const fields = useRef<HTMLFieldSetElement>(null);

  function preview() {
    if (!fields.current) return;
    const values = new Map<string, string>();
    for (const field of Array.from(fields.current.elements)) {
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
        if (!field.reportValidity()) return;
        values.set(field.name, field.value.trim());
      }
    }
    const service = services.find(s => s.id === values.get("service"));
    setSummary(["date", "time", "brand", "model"].map(key => values.get(key)).concat(service?.nameCn, values.get("note")).filter(Boolean).join(" · "));
  }

  return (
    <fieldset ref={fields} className="card grid" style={{ padding: "1.5rem", minWidth: 0, margin: 0 }}
      aria-label="電話預約需求" onChange={() => setSummary("")}>
      {(prefill?.bike || prefill?.note) && <p style={{ margin: 0 }}>已帶入車況快篩的內容，請確認或修改。這裡不會自動送出。</p>}
      <div className="grid grid-2">
        <label className="field">服務項目
          <select name="service" defaultValue={selected?.id ?? ""} required>
            <option disabled value="">請選擇服務</option>
            {services.map(s => <option key={s.id} value={s.id}>{s.nameCn} · {s.price}</option>)}
          </select>
        </label>
        <label className="field">品牌
          <select name="brand" defaultValue={brand ?? ""} required>
            <option disabled value="">請選擇品牌</option>
            {brands.map(b => <option key={b.id}>{b.nameCn}</option>)}
            <option>其他品牌</option>
          </select>
        </label>
      </div>
      <label className="field">車型年份
        <input name="model" defaultValue={prefill?.bike} autoComplete="off" required maxLength={45} pattern=".*\S.*" placeholder="例如野狼 125，請勿填寫車牌或個資" />
      </label>
      <label className="field">症狀或備註（選填）
        <textarea name="note" autoComplete="off" defaultValue={prefill?.note} maxLength={LIMITS.bookingNote} placeholder="例如起步會抖，請勿填寫車牌、電話或個資" />
      </label>
      <div className="grid grid-2">
        <label className="field">希望日期
          <select name="date" required>
            {slots.map(s => <option key={s.isoDate} value={s.isoDate}>{s.label}</option>)}
          </select>
        </label>
        <label className="field">希望時段
          <select name="time" defaultValue="" required>
            <option disabled value="">請選擇時段</option>
            {serviceTimes.map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <button className="button button-red" type="button" onClick={preview}>整理預約需求</button>
      {summary && <div role="status">
        <strong>{summary}</strong>
        <p>尚未送出預約。請致電告知以上需求，由門市確認時間。</p>
        <TrackedLink className="button" event="booking_click" href={shopInfo.telHref}>致電 {shopInfo.phone}</TrackedLink>
      </div>}
    </fieldset>
  );
}
