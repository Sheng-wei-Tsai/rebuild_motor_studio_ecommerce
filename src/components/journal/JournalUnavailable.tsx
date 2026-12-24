import Link from "next/link";

export function JournalUnavailable() {
  return (
    <section className="wall lit journal-down">
      <div className="container">
        <h1>日誌暫時無法讀取</h1>
        <p>請稍後再試。需要安排維修嗎？</p>
        <div className="button-row"><Link className="button" href="/booking">預約進廠</Link></div>
      </div>
    </section>
  );
}
