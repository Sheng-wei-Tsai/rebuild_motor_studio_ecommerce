"use client";

import Link from "next/link";
import { useState } from "react";
import { RoleBadge, RoleGate } from "@/components/RoleGate";
import { useDemoDesk } from "@/components/useDemoDesk";
import { bikes } from "@/lib/demo-line";
import { percent } from "@/lib/insights";
import { money } from "@/lib/orders";
import styles from "./insights.module.css";

const date = (at: number) =>
  new Date(at).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" });

export default function InsightsPage() {
  const [days, setDays] = useState<30 | 90>(30);
  const { data, busy, error, send, needRole } = useDemoDesk(false, false, "owner", days);
  const stats = data?.insights?.reminders;
  const crm = data?.insights?.customers;
  const care = data?.member?.care ?? [];
  const appointments = care
    .flatMap((row, i) => (row.slot ? [{ slot: row.slot, name: bikes[i].name, order: row.order }] : []))
    .sort((a, b) => a.slot.localeCompare(b.slot));
  const peak = Math.max(1, ...(crm?.months.map((m) => m.revenue) ?? [1]));
  return (
    <div className={`container hub ${styles.page}`}>
      <div className="stamp">INSIGHTS　/　店主模擬版</div>
      <div className="hubbar">
        <h1>顧客經營分析</h1>
        <div className="pills">
          {data && <RoleBadge role="owner" />}
          <Link href="/admin">回店主工作台 ↗</Link>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!data || !crm || !stats ? (
        busy && !needRole ? (
          <p>載入中…</p>
        ) : (
          <RoleGate
            role="owner"
            needRole={needRole}
            busy={busy}
            login={() => send({ action: "login" })}
            note="分析資料只由伺服器提供給店主身分，車主與技師都無法取得。"
          />
        )
      ) : (
        <>
          <div className="hubbar">
            <h2>回店與消費（模擬帳本）</h2>
            <div className="pills" role="group" aria-label="統計期間">
              {([30, 90] as const).map((d) => (
                <button key={d} aria-pressed={d === days} onClick={() => setDays(d)}>
                  近 {d} 天
                </button>
              ))}
            </div>
          </div>
          <small>
            {crm.customers} 位合成車主一年半的到店紀錄，加上本次模擬車主的履歷與已交車工單。姓名與電話一律遮罩。
          </small>
          <div className={styles.stats} aria-live="polite">
            <div>
              <b>回店率</b>
              <strong>{crm.returnRate}%</strong>
              <span>
                前 {days} 天來店 {crm.returnBase} 人，本期再回店 {crm.returned} 人
              </span>
            </div>
            <div>
              <b>期間營收</b>
              <strong className={styles.money}>{money(crm.revenue)}</strong>
              <span>
                {crm.visits} 次到店 · 客單價 {money(crm.ticket)}
              </span>
            </div>
            <div>
              <b>重複來店率</b>
              <strong>{crm.repeatRate}%</strong>
              <span>本期 {crm.active} 位到店車主中，來 2 次以上的比例</span>
            </div>
          </div>
          <div className={styles.grid}>
            <section className="panel">
              <h2>近六個月營收</h2>
              {crm.months.map((m) => (
                <div className={styles.row} key={m.month}>
                  <b>{m.month}</b>
                  <div aria-hidden>
                    <i style={{ width: percent(m.revenue, peak) + "%" }} />
                  </div>
                  <span>
                    {m.visits} 次 · {money(m.revenue)}
                  </span>
                </div>
              ))}
            </section>
            <section className="panel">
              <h2>服務營收占比</h2>
              {crm.mix.map((m) => (
                <div className={styles.row} key={m.name}>
                  <b>{m.name}</b>
                  <div aria-hidden>
                    <i style={{ width: percent(m.revenue, crm.revenue) + "%" }} />
                  </div>
                  <span>{money(m.revenue)}</span>
                </div>
              ))}
            </section>
          </div>
          <section className="panel">
            <div className="hubbar">
              <h2>流失風險車主</h2>
              <small>超過平均回店間隔 1.5 倍未到店，依累計消費排序</small>
            </div>
            <div className={styles.table} role="table" aria-label="流失風險車主">
              <div role="row">
                <span role="columnheader">車主</span>
                <span role="columnheader">車款</span>
                <span role="columnheader">最後到店</span>
                <span role="columnheader">平均間隔 / 已過</span>
                <span role="columnheader">累計消費</span>
              </div>
              {crm.atRisk.map((c) => (
                <div role="row" key={c.id}>
                  <span role="cell">
                    {c.name} <small>{c.phone}</small>
                  </span>
                  <span role="cell">{c.bike}</span>
                  <span role="cell">{date(c.lastVisit)}</span>
                  <span role="cell">
                    {c.interval} 天 / <b className="warning">{c.since} 天</b>
                  </span>
                  <span role="cell">
                    {money(c.lifetime)} · {c.visits} 次
                  </span>
                </div>
              ))}
            </div>
            <p>
              建議：只對已同意 LINE 提醒的車主發送保養提醒；未同意者請在下次到店時口頭詢問，不另外收集聯絡資料。
            </p>
          </section>
          <div className={styles.grid}>
            <section className="panel">
              <h2>累計消費前五名</h2>
              {crm.top.map((c) => (
                <div className="history" key={c.id}>
                  <b>
                    {c.name} <small>{c.phone}</small>
                  </b>
                  <span>
                    {c.visits} 次 · 每 {c.interval || "—"} 天
                  </span>
                  <strong>{money(c.lifetime)}</strong>
                </div>
              ))}
            </section>
            <section className="panel">
              <h2>本次模擬預約</h2>
              <div className={styles.counters}>
                {(
                  [
                    ["提醒", "sent"],
                    ["預約", "booked"],
                    ["取消", "cancelled"],
                    ["完成", "completed"],
                  ] as const
                ).map(([label, key]) => (
                  <span key={key}>
                    {label} <b>{care.reduce((sum, row) => sum + row[key], 0)}</b>
                  </span>
                ))}
              </div>
              {appointments.length ? (
                appointments.map(({ slot, name, order }) => (
                  <div className="history" key={name}>
                    <b>{name}</b>
                    <span>{order ? "已報到 · " + order : "機油保養"}</span>
                    <time dateTime={slot.replace(" ", "T") + ":00+08:00"}>{slot}（台灣）</time>
                  </div>
                ))
              ) : (
                <small>目前沒有待到店的預約。</small>
              )}
              <Link className="action" href="/admin/orders">
                到數位工單報到 →
              </Link>
            </section>
          </div>
          <div className="hubbar">
            <h2>LINE 提醒成效（獨立樣本）</h2>
          </div>
          <div className={styles.counters}>
            <span>
              轉換 <b>{stats.conversion}%</b>
            </span>
            <span>
              提醒 <b>{stats.sent}</b>
            </span>
            <span>
              預約後到店 <b>{percent(stats.visits, stats.booked)}%</b>
            </span>
            <span>
              回頭客 <b>{stats.repeatShare}%</b>
            </span>
          </div>
        </>
      )}
    </div>
  );
}
