"use client";
import { careFlow, flowSteps, forecast } from "@/lib/care";
import { money } from "@/lib/orders";
import type { Desk } from "@/components/useDemoDesk";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { OrderBook } from "@/lib/orders";
import { bikes, type Member, type Action } from "@/lib/demo-line";

async function simulate(
  action: Action | "login" | "logout" | "read",
  index = 0,
  km?: number,
) {
  const response = await fetch("/api/demo/line", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, index, km }),
  });
  if (!response.ok) throw new Error();
  return response.json() as Promise<{
    member: Member | null;
    book?: OrderBook;
    message?: string;
    history?: Desk["history"];
  }>;
}

export default function Garage() {
  const [member, setMember] = useState<Member | null>(null);
  const [book, setBook] = useState<OrderBook>();
  const [history, setHistory] = useState<Desk["history"]>();
  const [busy, setBusy] = useState(true);
  const [index, setIndex] = useState(0);
  const [km, setKm] = useState("");
  const [message, setMessage] = useState("");
  const bike = bikes[index];
  useEffect(() => {
    let active = true;
    simulate("read")
      .then((r) => {
        if (active) {
          setMember(r.member);
          setBook(r.book);
          setHistory(r.history);
        }
      })
      .catch(() => {
        if (active) setMessage("連線失敗，請重試");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function send(action: Action | "login" | "logout") {
    setBusy(true);
    try {
      const r = await simulate(
        action,
        index,
        action === "mileage" ? Number(km) : undefined,
      );
      setMember(r.member);
      setBook(r.book);
      setHistory(r.history);
      setMessage(r.message ?? "");
      if (action === "mileage" || action === "logout") setKm("");
      if (!r.member) setIndex(0);
    } catch {
      setMessage("連線失敗，請重試");
    } finally {
      setBusy(false);
    }
  }
  const left = member ? forecast(member, index).remaining : 0;
  return (
    <div className="hub container">
      <div className="stamp">MY GARAGE　/　車主體驗版</div>
      <div className="hubbar">
        <h1>我的車庫</h1>
        {member && (
          <button disabled={busy} onClick={() => send("logout")}>
            登出並清除
          </button>
        )}
      </div>
      <p>模擬帳號與里程，資料保留一小時。LINE 訊息只在這裡預覽。</p>
      <div className="pills">
        <Link className="button" href="/orders">
          我的工單 ↗
        </Link>
        <Link className="button button-ghost" href="/line">
          LINE 圖文選單 ↗
        </Link>
      </div>
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      {!member ? (
        <section className="panel welcome">
          <div>
            <div className="stamp">HFD　/　MEMBER</div>
            <h2>兩台愛車，一本保養手冊。</h2>
            <p>查看歷次工單、更新里程，試用 LINE 換油提醒。</p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => send("login")}
            >
              使用模擬車主登入 →
            </button>
          </div>
          <Image
            priority
            src={bikes[0].image}
            width={480}
            height={480}
            alt="SYM JET SL+"
          />
        </section>
      ) : (
        <>
          <div className="pills">
            {bikes.map((b, i) => (
              <button
                key={b.name}
                aria-pressed={i === index}
                disabled={busy}
                onClick={() => {
                  setIndex(i);
                  setKm("");
                  setMessage("");
                }}
              >
                {b.name}
              </button>
            ))}
          </div>
          <div className="split">
            <section className="panel">
              <div className="hubbar">
                <h2>{bike.name}</h2>
                <strong>
                  {member.mileage[index].toLocaleString("en-US")} km
                </strong>
              </div>
              <Image
                className="ride"
                src={bike.image}
                alt={bike.name}
                width={520}
                height={520}
              />
              <div className="hubbar">
                <b>
                  {left > 0 ? "距離換油還有 " + left + " km" : "機油保養已到期"}
                </b>
                <small>目標 {member.care[index].due} km</small>
              </div>
              <progress value={Math.max(0, 1000 - left)} max="1000" />
              <div className="hubbar">
                <input
                  disabled={busy}
                  aria-label="目前里程"
                  inputMode="numeric"
                  type="number"
                  placeholder="輸入最新里程"
                  value={km}
                  onChange={(e) => setKm(e.target.value)}
                />
                <button disabled={busy || !km} onClick={() => send("mileage")}>
                  更新里程
                </button>
              </div>
              <div className="careforecast">
                <div className="stamp">OIL SERVICE　/　智慧保養</div>
                <h3>
                  {left > 0
                    ? "預估 " + forecast(member, index).days + " 天後換油"
                    : "已達本次換油里程"}
                </h3>
                <p>
                  依前兩筆示範履歷估算，每天約 {member.care[index].daily}{" "}
                  km。模擬週期為 1,000 km，實際請依原廠手冊。
                </p>
                <ol className="flowsteps" aria-label="保養流程">
                  {flowSteps.map((step, n) => {
                    const at = careFlow(member, book?.orders ?? [], index);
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
                {member.care[index].slot && (
                  <b>
                    已預約換油 · {member.care[index].slot}
                    {member.care[index].order
                      ? " · 已報到 " + member.care[index].order
                      : ""}
                  </b>
                )}
                <Link href={"/line#ride-" + index}>
                  到 LINE {member.care[index].slot ? "管理預約" : "一鍵預約"} →
                </Link>
              </div>
              <h3>保養履歷</h3>
              {book?.orders
                .filter((o) => o.stage === "done" && o.bike === index)
                .map((o) => (
                  <div key={o.id} className="history">
                    <small>
                      {new Date(o.log[o.log.length - 1].at).toLocaleDateString(
                        "zh-TW",
                        { timeZone: "Asia/Taipei" },
                      )}
                    </small>
                    <Link href={"/orders#" + o.id}>
                      {o.id} · 查看已交車工單
                    </Link>
                    <span>{o.km} km</span>
                  </div>
                ))}
              {bike.records.map(([date, item, reading]) => (
                <div className="history" key={date}>
                  <small>{date}</small>
                  <b>{item}</b>
                  <span>{reading} km</span>
                </div>
              ))}
              {history && (
                <>
                  <div className="hubbar">
                    <h3>我的消費紀錄</h3>
                    <small>
                      {history.count} 次 · 累計 {money(history.spend)}
                    </small>
                  </div>
                  {history.visits
                    .filter((v) => v.bike === bike.name)
                    .map((v) => (
                      <div className="history" key={v.at + (v.order ?? "")}>
                        <small>
                          {new Date(v.at).toLocaleDateString("zh-TW", {
                            timeZone: "Asia/Taipei",
                          })}
                        </small>
                        <span>{v.items.join("、")}</span>
                        <b>{money(v.amount)}</b>
                      </div>
                    ))}
                  <small>
                    只有您本人看得到這份紀錄；店主分析時只看到遮罩後的姓名與電話。
                  </small>
                </>
              )}
            </section>
            <section className="panel">
              <div className="hubbar">
                <h2>LINE 服務</h2>
                <small>模擬綁定</small>
              </div>
              <p>
                開啟後，剩餘 150 km 或預估 7
                天內換油就會提醒。每台車每期一次，解除綁定會關閉提醒。
              </p>
              <button
                className={member.linked ? "" : "green"}
                disabled={busy}
                onClick={() => send(member.linked ? "unbind" : "bind")}
              >
                {member.linked ? "解除綁定" : "模擬綁定 LINE"}
              </button>
              <div className="hubbar consent">
                <b>機油保養提醒</b>
                <button
                  role="switch"
                  aria-checked={member.reminder}
                  disabled={!member.linked || busy}
                  onClick={() => send(member.reminder ? "stop" : "subscribe")}
                >
                  {member.reminder ? "已開啟" : "已關閉"}
                </button>
              </div>
              <div className="chat">
                <strong>好發達車業　·　預覽</strong>
                {member.inbox.length ? (
                  member.inbox.map((msg) => (
                    <p key={msg.bike}>
                      <b>{bikes[msg.bike].name}</b>
                      <br />
                      {msg.text}
                    </p>
                  ))
                ) : (
                  <p>目前沒有提醒。開啟後會依最新里程判斷。</p>
                )}
                <Link href="/workshop">看現場候時</Link>
                <Link href={"/line#ride-" + index}>LINE 一鍵預約</Link>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
