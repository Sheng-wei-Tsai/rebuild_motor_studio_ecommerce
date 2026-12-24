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
    <section className="steel closing" aria-labelledby="visit-title">
      <div className="container">
        <div>
          <h2 id="visit-title">車子要保養或修理</h2>
          <p>{shopInfo.addressCn}，實際狀況與報價依車況現場說明。</p>
        </div>
        <div className="button-row">
          <TrackedLink className="button button-call" event="booking_click" href={shopInfo.telHref}>
            致電 {shopInfo.phone}
          </TrackedLink>
          <TrackedLink className="button" event="booking_click" href={service ? `/booking?service=${service}` : "/booking"}>
            預約進廠
          </TrackedLink>
          {lineUrl && (
            <TrackedLink className="button button-plain" event="line_click" href={lineUrl} target="_blank" rel="noopener noreferrer">
              加入 LINE 詢問
            </TrackedLink>
          )}
        </div>
      </div>
    </section>
  );
}
