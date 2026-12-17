"use client";
import { useState } from "react";
import { careFlow, flowSteps, forecast } from "@/lib/care";
import { bikes } from "@/lib/demo-line";
import type { useDemoDesk } from "./useDemoDesk";

export function CareCard({
  data,
  busy,
  send,
  error,
}: ReturnType<typeof useDemoDesk>) {
  const [index, setIndex] = useState(() => {
    const n = bikes.findIndex((_, i) => window.location.hash === "#ride-" + i);
    return n >= 0 ? n : (data?.member?.inbox[0]?.bike ?? 0);
  });
  const [selected, setSelected] = useState("");
  if (!data?.member?.linked) return null;
  const member = data.member;
  const slots = data.slots ?? [];
  const i = index;
  const c = member.care[i];
  const message = member.inbox.find((m) => m.bike === i);
  const options = slots.filter((t) => !member.care.some((c) => c.slot === t));
  const slot = options.includes(selected) ? selected : options[0];
  const { remaining, days } = forecast(member, i);
  return (
    <div className="carecard">
      <div className="carehead">
        <strong>換油保養</strong>
        <small>模擬預約 · 台灣時間</small>
      </div>
      <ol className="flowsteps" aria-label="保養流程">
        {flowSteps.map((step, n) => {
          const at = careFlow(member, data.book.orders, i);
          return (
            <li
              key={step}
              className={n <= at ? "reached" : ""}
              aria-current={n === at ? "step" : undefined}
            >
              {step}
            </li>
          );
        })}
      </ol>
      <div className="carebody">
        <select
          aria-label="預約車輛"
          value={i}
          disabled={busy}
          onChange={(e) => {
            setIndex(Number(e.target.value));
            setSelected("");
          }}
        >
          {bikes.map((b, n) => (
            <option key={b.name} value={n}>
              {b.name}
              {member.care[n].slot
                ? " · 已預約"
                : member.inbox.some((msg) => msg.bike === n)
                  ? " · 有提醒"
                  : ""}
            </option>
          ))}
        </select>
        {c.slot ? (
          <>
            <strong role="status">
              已預約換油 · {c.slot}
              {c.order ? " · 已報到 " + c.order : ""}
            </strong>
            {!c.order && <button
              disabled={busy}
              onClick={() =>
                send({
                  action: "cancelSlot",
                  index: i,
                  slot: c.slot!,
                  version: c.version,
                })
              }
            >
              取消預約
            </button>}
          </>
        ) : (
          <>
            <span>
              {message?.text ??
                (remaining <= 0
                  ? "已到換油里程"
                  : "還有 " + remaining + " km，預估 " + days + " 天後換油")}
            </span>
            <select
              aria-label="保養時段"
              disabled={busy}
              value={slot}
              onChange={(e) => setSelected(e.target.value)}
            >
              {options.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <button
              className="green"
              disabled={busy || !slot}
              onClick={() =>
                send({ action: "reserve", index: i, slot, version: c.version })
              }
            >
              一鍵預約換油
            </button>
          </>
        )}
        {error && <small role="alert">{error}</small>}
      </div>
    </div>
  );
}
