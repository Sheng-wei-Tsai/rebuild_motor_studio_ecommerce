import { TrackedLink } from "@/components/marketing/TrackedLink";
import { getGoogleReviews, type GoogleReview, type GoogleReviews } from "@/lib/marketing/google-reviews";
import { buildLocalBusinessSchema } from "@/lib/seo";
import "./google-reviews.css";

type Variant = "home" | "card";

function Review({ review }: { review: GoogleReview }) {
  const name = <strong>{review.author}</strong>;
  return (
    <li className="greview">
      <header>
        {review.authorPhoto ? (
          // Google requires the reviewer's avatar; it is served by Google, so it skips the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={review.authorPhoto} alt="" width={40} height={40} loading="lazy" referrerPolicy="no-referrer" />
        ) : null}
        <div>
          {review.authorUrl ? (
            <a href={review.authorUrl} target="_blank" rel="noopener noreferrer">
              {name}
            </a>
          ) : (
            name
          )}
          <small>{review.relativeTime}</small>
        </div>
      </header>
      <p className="greview-stars" role="img" aria-label={`${review.rating} 顆星，滿分 5 顆星`}>
        {"★".repeat(Math.round(review.rating))}
      </p>
      <p className="greview-text">{review.text}</p>
      <footer>
        {review.translated ? <small>由 Google 翻譯</small> : null}
        {review.url ? (
          <a href={review.url} target="_blank" rel="noopener noreferrer" aria-label={`在 Google 地圖看 ${review.author} 的完整評論`}>
            看完整評論 ↗
          </a>
        ) : null}
      </footer>
    </li>
  );
}

export function GoogleReviewsView({ data, variant }: { data: GoogleReviews; variant: Variant }) {
  const live = data.mode === "google";
  const section = (
    <section className={`greviews greviews-${variant}`} aria-labelledby="google-reviews-title">
      <div className={variant === "home" ? "container" : undefined}>
        <div className="greviews-bar">
          <div>
            {variant === "home" ? <div className="stamp">GOOGLE MAPS</div> : null}
            <h2 id="google-reviews-title">{live ? "Google 地圖車主評價" : "車主怎麼說，直接看 Google 地圖"}</h2>
            {live ? (
              <p className="greviews-score">
                <b>★ {data.rating.toFixed(1)}</b> · {data.userRatingCount.toLocaleString("en-US")} 則 Google 地圖真實評價
              </p>
            ) : (
              <p>評分與評論以 Google 地圖上的為準。完成 Google 官方連線後，這裡會即時顯示，連線前不列任何數字。</p>
            )}
          </div>
          <div className="greviews-actions">
            <TrackedLink className="action" event="review_link_click" href={data.mapsUrl} target="_blank" rel="noopener noreferrer">
              {live ? "查看全部 Google 地圖評價 ↗" : "前往 Google 地圖看車主真實評價 ↗"}
            </TrackedLink>
            <TrackedLink className="greviews-write" event="review_link_click" href={data.writeReviewUrl} target="_blank" rel="noopener noreferrer">
              {live ? "幫師傅留個好評 ⭐" : "歡迎留下一則 Google 評論 ⭐"}
            </TrackedLink>
          </div>
        </div>
        {data.reviews.length > 0 ? (
          <ul className="greviews-list">
            {data.reviews.map((r, i) => (
              <Review key={r.url ?? i} review={r} />
            ))}
          </ul>
        ) : null}
        {live ? (
          <p className="greviews-source">
            資料來源：Google 地圖（<span translate="no">Google Maps</span>）。
            {data.reviews.length > 0 ? "這裡依 Google 提供的順序，只列出 4 星以上且有文字的評論；總評分與則數包含所有評論。" : null}
          </p>
        ) : null}
      </div>
    </section>
  );
  if (!live) return section;
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildLocalBusinessSchema(data)).replace(/</g, "\\u003c") }}
      />
      {section}
    </>
  );
}

export async function GoogleReviewsSection({ variant = "home" }: { variant?: Variant }) {
  return <GoogleReviewsView data={await getGoogleReviews()} variant={variant} />;
}
