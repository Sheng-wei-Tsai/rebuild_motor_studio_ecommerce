import { TrackedLink } from "@/components/marketing/TrackedLink";
import { shopInfo } from "@/lib/data";

/** Null until the owner confirms the LINE ID, so callers fall back to the phone. */
export function lineAddFriendUrl(): string | null {
  const id = (process.env.LINE_OFFICIAL_ACCOUNT_ID || shopInfo.lineOfficialId).trim();
  return /^@[\w.-]+$/.test(id) ? `https://line.me/R/ti/p/${encodeURIComponent(id)}` : null;
}

export function JournalCta({ service }: { service?: string }) {
  const lineUrl = lineAddFriendUrl();
  return (
    <section className="journal-cta" aria-labelledby="journal-cta-title">
      <div className="container journal-cta-inner">
        <div>
          <div className="eyebrow" style={{ color: "var(--red)" }}>
            Book a visit · 預約進廠
          </div>
          <h2 id="journal-cta-title">你的車也該保養了嗎？</h2>
          <p>
            好發達車業｜{shopInfo.addressCn}。天母、士林在地機車行，實際狀況與報價依車況現場說明。
          </p>
        </div>
        <div className="journal-cta-actions">
          <TrackedLink className="action" event="booking_click" href={service ? `/booking?service=${service}` : "/booking"}>
            預約進廠 →
          </TrackedLink>
          {lineUrl && (
            <TrackedLink className="journal-line-btn" event="line_click" href={lineUrl} target="_blank" rel="noopener noreferrer">
              加入 LINE 詢問
            </TrackedLink>
          )}
          <TrackedLink className="journal-tel" event="booking_click" href={shopInfo.telHref}>
            {shopInfo.phone}
          </TrackedLink>
        </div>
      </div>
    </section>
  );
}
