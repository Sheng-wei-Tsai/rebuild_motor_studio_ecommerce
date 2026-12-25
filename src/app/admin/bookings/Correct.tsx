"use client";

import { useState, type FormEvent } from "react";
import { LIMITS } from "@/lib/check/options";
import type { AdminBooking } from "@/lib/booking/store";

/** The new number already belongs to someone: how many visits, and under which names. */
type Joins = { others: number; names: string[] };
export type Correction = { ok: boolean; data: { error?: string; code?: string } & Partial<Joins> };
type Props = { busy: boolean; send: (body: object) => Promise<Correction>; onDone: (phone: string) => void; onBack: () => void };

const typed = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
};

/** Name and phone, for all visits of one customer. */
export function CorrectCustomer({ visits, called, busy, send, onDone, onBack }: Props & { visits: AdminBooking[]; called: string[] }) {
  const [to, setTo] = useState({ name: called[0], phone: visits[0].phone });
  const [joins, setJoins] = useState<Joins | null>(null);

  async function save(customer: typeof to, join?: number) {
    setTo(customer);
    const { ok, data } = await send({ customer, join });
    if (ok) onDone(customer.phone);
    else setJoins(data.code === "joins" ? { others: data.others!, names: data.names! } : null);
  }

  if (joins)
    return (
      <div className="bk-erase" role="group" aria-label="確認合併">
        <p><strong>{to.phone} 已經有 {joins.others} 筆紀錄，稱呼是「{joins.names.join("」「")}」。</strong>更正後兩邊會變成同一位客人，之後無法自動分開。不是同一個人就按返回，再核對電話。</p>
        <div className="pills">
          <button type="button" className="primary" disabled={busy} onClick={() => save(to, joins.others)}>是同一位，合併</button>
          <button type="button" disabled={busy} onClick={() => setJoins(null)}>返回</button>
        </div>
      </div>
    );
  return (
    <form className="bk-correct" aria-label="更正稱呼和電話" onSubmit={(e) => { const { name, phone } = typed(e); void save({ name: name.trim(), phone: phone.trim() }); }}>
      <label>稱呼<input name="name" defaultValue={to.name} autoComplete="off" required maxLength={30} pattern=".*\S.*" /></label>
      <label>電話<input name="phone" type="tel" defaultValue={to.phone} autoComplete="off" required minLength={8} maxLength={24} /></label>
      <p>{visits.length} 筆預約會一起更正。{called.length > 1 && `目前有 ${called.length} 個稱呼，會全部改成上面這一個。`}</p>
      <div className="pills">
        <button type="submit" className="primary" disabled={busy}>更正 {visits.length} 筆</button>
        <button type="button" disabled={busy} onClick={onBack}>返回</button>
      </div>
    </form>
  );
}

/** Bike and note of one visit. */
export function CorrectVisit({ visit, busy, send, onDone, onBack }: Props & { visit: AdminBooking }) {
  async function save(event: FormEvent<HTMLFormElement>) {
    const { model, note } = typed(event);
    if ((await send({ id: visit.id, visit: { model, note } })).ok) onDone(visit.phone);
  }
  return (
    <form className="bk-correct" aria-label="更正車款和備註" onSubmit={save}>
      <label>車型年份<input name="model" defaultValue={visit.model} autoComplete="off" required maxLength={45} pattern=".*\S.*" /></label>
      <label>備註（選填）<textarea name="note" defaultValue={visit.note} autoComplete="off" maxLength={LIMITS.bookingNote} rows={3} /></label>
      <p>只更正這一筆。</p>
      <div className="pills">
        <button type="submit" className="primary" disabled={busy}>更正這筆</button>
        <button type="button" disabled={busy} onClick={onBack}>返回</button>
      </div>
    </form>
  );
}
