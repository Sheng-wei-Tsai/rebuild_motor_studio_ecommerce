"use client";

import { FormEvent, useMemo, useState } from "react";
import { brands, serviceTimes, services } from "@/lib/data";
import type { BookingSlot } from "@/lib/booking";

type BookingFormProps = {
  slots: BookingSlot[];
};

type FieldErrors = Record<string, string>;

export function BookingForm({ slots }: BookingFormProps) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const defaultDate = useMemo(() => slots[0]?.isoDate ?? "", [slots]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setIsSubmitting(true);
    setStatus("");
    setFieldErrors({});

    const formData = new FormData(form);
    const payload = {
      serviceId: String(formData.get("serviceId") ?? ""),
      brandId: String(formData.get("brandId") ?? ""),
      model: String(formData.get("model") ?? ""),
      date: String(formData.get("date") ?? ""),
      time: String(formData.get("time") ?? ""),
      name: String(formData.get("name") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      lineId: String(formData.get("lineId") ?? ""),
    };

    const response = await fetch("/api/booking", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json() as { ok: boolean; fieldErrors?: FieldErrors; confirmationCode?: string };

    setIsSubmitting(false);
    if (!result.ok) {
      setFieldErrors(result.fieldErrors ?? {});
      return;
    }

    setStatus(`預約已送出，確認碼 ${result.confirmationCode}。目前會先保存在系統回應中；正式通知需接 LINE 或 email。`);
    form.reset();
  }

  return (
    <form className="card grid" onSubmit={handleSubmit} style={{ padding: "1rem" }}>
      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="serviceId">服務項目</label>
          <select id="serviceId" name="serviceId" defaultValue="">
            <option value="" disabled>請選擇服務</option>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.nameCn} · {service.price}
              </option>
            ))}
          </select>
          {fieldErrors.serviceId && <span className="error">{fieldErrors.serviceId}</span>}
        </div>
        <div className="field">
          <label htmlFor="brandId">品牌</label>
          <select id="brandId" name="brandId" defaultValue="">
            <option value="" disabled>請選擇品牌</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name} · {brand.nameCn}
              </option>
            ))}
          </select>
          {fieldErrors.brandId && <span className="error">{fieldErrors.brandId}</span>}
        </div>
      </div>

      <div className="field">
        <label htmlFor="model">車型年份</label>
        <input id="model" name="model" placeholder="例如：野狼 125 · 1985" />
        {fieldErrors.model && <span className="error">{fieldErrors.model}</span>}
      </div>

      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="date">日期</label>
          <select id="date" name="date" defaultValue={defaultDate}>
            {slots.map((slot) => (
              <option key={slot.isoDate} value={slot.isoDate}>
                {slot.label}
              </option>
            ))}
          </select>
          {fieldErrors.date && <span className="error">{fieldErrors.date}</span>}
        </div>
        <div className="field">
          <label htmlFor="time">時段</label>
          <select id="time" name="time" defaultValue="">
            <option value="" disabled>請選擇時段</option>
            {serviceTimes.map((time) => (
              <option key={time} value={time}>{time}</option>
            ))}
          </select>
          {fieldErrors.time && <span className="error">{fieldErrors.time}</span>}
        </div>
      </div>

      <div className="grid grid-3">
        <div className="field">
          <label htmlFor="name">姓名</label>
          <input id="name" name="name" autoComplete="name" />
          {fieldErrors.name && <span className="error">{fieldErrors.name}</span>}
        </div>
        <div className="field">
          <label htmlFor="phone">電話</label>
          <input id="phone" name="phone" autoComplete="tel" inputMode="tel" />
          {fieldErrors.phone && <span className="error">{fieldErrors.phone}</span>}
        </div>
        <div className="field">
          <label htmlFor="lineId">LINE ID</label>
          <input id="lineId" name="lineId" autoComplete="off" placeholder="@haofada" />
        </div>
      </div>

      <button className="button button-red" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "送出中..." : "確認預約"}
      </button>
      {status && <div className="status" role="status">{status}</div>}
    </form>
  );
}
