"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { ShopAction, ShopView } from "@/lib/workshop";
import { StudioModel } from "./StudioModel";

export function WorkshopBoard({ owner = false }: { owner?: boolean }) {
  const [data, setData] = useState<ShopView>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    async function read() {
      try {
        const view: ShopView = await (
          await fetch("/api/demo/shop", { cache: "no-store" })
        ).json();
        if (live) {
          setData((old) => (old && view.revision < old.revision ? old : view));
          setError((e) => (e.startsWith("連線") ? "" : e));
        }
      } catch {
        if (live) setError("連線中斷，暫停更新");
      }
    }
    read();
    const id = setInterval(read, 5000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, []);
  async function change(action: ShopAction, bay = 0) {
    if (!data || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/demo/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, bay, revision: data.revision }),
      });
      setData(await res.json());
      setError(res.ok ? "" : "工位已變更、綁定工單或已達上限，請確認後再試。");
    } catch {
      setError("連線中斷，請確認工位狀態");
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <p>{error || "正在讀取工位…"}</p>;
  const count = data.bays.filter(Boolean).length;
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div className="bay-layout">
        {!owner && (
          <StudioModel
            count={count}
            occupied={data.states
              .map((s) => (s === "pending" ? "2" : s === "free" ? "0" : "1"))
              .join("")}
          />
        )}
        <section className="panel wait">
          <div className="stamp">
            {count < 3 ? "目前有空位" : data.wait >= 30 ? "現場繁忙" : "維修中"}
          </div>
          <h2>
            預估等候 <strong>{data.wait}</strong> 分鐘
          </h2>
          <p>
            施工中 {count} / 3　·　排隊 {data.waiting} 台
          </p>
          {data.bays.map((time, i) => (
            <div key={i} className="bay-row">
              <b>0{i + 1} 號</b>
              <span className={"bay-" + data.states[i]}>
                {data.states[i] === "pending"
                  ? "待確認 · "
                  : data.states[i] === "working"
                    ? "施工中 · "
                    : ""}
                {time ? "約 " + time + " 分" : "可進場"}
              </span>
              {owner && (
                <div>
                  {data.states[i] === "demo" && (
                    <button disabled={busy} onClick={() => change("extend", i)}>
                      ＋10 分
                    </button>
                  )}
                  {["working", "pending"].includes(data.states[i]) ? (
                    <Link href="/admin/orders">工單管理 ↗</Link>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => change(time ? "finish" : "start", i)}
                    >
                      {time ? "完工" : "開工"}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          {owner ? (
            <div className="hubbar">
              <button
                className="primary"
                disabled={busy}
                onClick={() => change("join")}
              >
                新增來車
              </button>
              <button
                disabled={
                  busy ||
                  data.states.some((s) => s === "working" || s === "pending")
                }
                onClick={() => change("reset")}
              >
                重設示範
              </button>
            </div>
          ) : (
            <Link className="action" href="/booking">
              電話預約進廠 →
            </Link>
          )}
        </section>
        {owner && (
          <div className="panel">
            <h2>店主操作</h2>
            <p>新增來車會分配空位，每台先估 30 分鐘。工位全滿時自動排隊。</p>
            <p>
              工單車輛從工單按完工才會釋放工位。一般示範車可直接按完工或等倒數結束。
            </p>
            <Link href="/workshop">查看車主看到的畫面 ↗</Link>
          </div>
        )}
      </div>
      {!owner && (
        <section className="panel quiet">
          <div className="hubbar">
            <h2>什麼時候比較空？</h2>
            <b>建議 {data.quiet.map((h) => h + ":00").join("、")}</b>
          </div>
          <div className="hours">
            {data.history.map(({ hour, wait }) => (
              <div key={hour}>
                <small>{wait}分</small>
                <i
                  style={{
                    height: wait * 1.7,
                    background: data.quiet.includes(hour)
                      ? "#16a078"
                      : "#bec3ca",
                  }}
                />
                {hour}時
              </div>
            ))}
          </div>
          <small>
            平日各時段平均等待時間，採用模擬資料。現場依實際車況與門市安排為準。
          </small>
        </section>
      )}
    </>
  );
}
