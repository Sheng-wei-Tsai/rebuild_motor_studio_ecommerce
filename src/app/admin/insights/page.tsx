"use client";

import Link from "next/link";
import { useState } from "react";
import { useDemoDesk } from "@/components/useDemoDesk";
import { bikes } from "@/lib/demo-line";
import { insights, percent } from "@/lib/insights";
import styles from "./insights.module.css";

function Session() {
  const { data, busy, error, send } = useDemoDesk(false, true);
  const care = data?.member.care ?? [];
  const appointments = care
    .flatMap((row, i) =>
      row.slot ? [{ slot: row.slot, name: bikes[i].name }] : [],
    )
    .sort((a, b) => a.slot.localeCompare(b.slot));
  const counts = [
    ["提醒", "sent"],
    ["預約", "booked"],
    ["取消", "cancelled"],
    ["完成", "completed"],
  ] as const;

  return (
    <section className={`panel ${styles.session}`}>
      <div className="hubbar">
        <h2>本次模擬預約</h2>
        <Link href="/line">前往 LINE 體驗 ↗</Link>
      </div>
      <p>僅顯示這個模擬帳號的操作，每 4 秒更新。下方統計使用獨立樣本。</p>
      {error && <p role="alert">{error}</p>}
      {data ? (
        <>
          <div className={styles.counters}>
            {counts.map(([label, key]) => (
              <span key={key}>
                {label} <b>{care.reduce((sum, row) => sum + row[key], 0)}</b>
              </span>
            ))}
          </div>
          {appointments.length ? (
            appointments.map(({ slot, name }) => (
              <div className="history" key={name}>
                <b>{name}</b>
                <span>機油保養</span>
                <time dateTime={slot.replace(" ", "T") + ":00+08:00"}>
                  {slot}（台灣）
                </time>
              </div>
            ))
          ) : (
            <small>目前沒有待到店的預約。</small>
          )}
        </>
      ) : busy ? (
        "載入中…"
      ) : (
        <button onClick={() => send({ action: "login" })}>
          重新登入模擬帳號
        </button>
      )}
    </section>
  );
}

export default function InsightsPage() {
  const [days, setDays] = useState<30 | 90>(30);
  const stats = insights(days);
  const top = stats.popular[0];
  return (
    <div className={`container hub ${styles.page}`}>
      <div className="stamp">INSIGHTS　/　店主模擬版</div>
      <div className="hubbar">
        <h1>顧客行為分析</h1>
        <Link href="/admin">回店主工作台 ↗</Link>
      </div>
      <Session />
      <div className="hubbar">
        <h2>LINE 提醒成效</h2>
        <div className="pills" role="group" aria-label="統計期間">
          {([30, 90] as const).map((d) => (
            <button
              key={d}
              aria-pressed={d === days}
              onClick={() => setDays(d)}
            >
              近 {d} 天
            </button>
          ))}
        </div>
      </div>
      <small>模擬樣本依提醒日期分組，每位車主只計一次。</small>
      <div className={styles.stats} aria-live="polite">
        <div>
          <b>預約轉換率</b>
          <strong>{stats.conversion}%</strong>
          <span>
            {stats.sent} 人收到提醒，{stats.booked} 人預約
          </span>
        </div>
        <div>
          <b>預約後到店率</b>
          <strong>{percent(stats.visits, stats.booked)}%</strong>
          <span>
            {stats.booked} 人預約，{stats.visits} 人到店
          </span>
        </div>
        <div>
          <b>回頭客占比</b>
          <strong>{stats.repeatShare}%</strong>
          <span>
            {stats.visits} 人到店，{stats.returning} 人曾來過
          </span>
        </div>
      </div>
      <div className={styles.grid}>
        <section className="panel">
          <h2>熱門到店服務</h2>
          {stats.popular.map(({ name, count }) => (
            <div className={styles.row} key={name}>
              <b>{name}</b>
              <div aria-hidden>
                <i style={{ width: percent(count, stats.visits) + "%" }} />
              </div>
              <span>{count} 人</span>
            </div>
          ))}
        </section>
        <section className="panel">
          <h2>店主可以怎麼做？</h2>
          <b>先確認{top.name}的備料</b>
          <p>
            近 {days} 天的樣本中，{percent(top.count, stats.visits)}%
            的到店車主選擇這項服務。排班前可先查看庫存和補貨清單。
          </p>
          <Link className="action" href="/admin/materials">
            查看材料庫存 →
          </Link>
        </section>
      </div>
    </div>
  );
}
