import Link from "next/link";
import { BikeCard } from "@/components/BikeCard";
import { BikeGallery } from "@/components/BikeGallery";
import { newBikes, shopInfo } from "@/lib/data";
import { siteUrl } from "@/lib/line/client";
import { ASK_SHOP, factRows, priceText, vehiclePath, type PublicVehicle } from "@/lib/vehicles/types";
import "@/app/used-bikes/used-bikes.css";

/** Opens the shop's LINE chat with the bike already written in. Nothing is sent until the customer presses send. */
function lineLink(bike: PublicVehicle): string | null {
  const id = (process.env.LINE_OFFICIAL_ACCOUNT_ID || shopInfo.lineOfficialId).trim();
  if (!/^@[\w.-]+$/.test(id)) return null;
  return `https://line.me/R/oaMessage/${encodeURIComponent(id)}/?${encodeURIComponent(`您好，我想看這台車：${bike.name}\n${siteUrl()}${vehiclePath(bike)}`)}`;
}

/** Only what the shop said. No price means no offer, and never a rating. */
export function bikeSchema(bike: PublicVehicle) {
  const base = siteUrl();
  const url = `${base}${vehiclePath(bike)}`;
  const list = bike.kind === "used" ? { name: "二手車", item: `${base}/used-bikes` } : { name: "新車", item: `${base}/new` };
  return [
    {
      "@context": "https://schema.org",
      "@type": ["Product", "Motorcycle"],
      "@id": `${url}#bike`,
      url,
      name: bike.name,
      ...(bike.note ? { description: bike.note } : {}),
      image: bike.photos.map((p) => (/^https?:/.test(p.src) ? p.src : `${base}${p.src}`)),
      itemCondition: `https://schema.org/${bike.kind === "used" ? "UsedCondition" : "NewCondition"}`,
      ...(bike.brand ? { brand: { "@type": "Brand", name: bike.brand } } : {}),
      ...(bike.year !== null ? { vehicleModelDate: String(bike.year) } : {}),
      ...(bike.color ? { color: bike.color } : {}),
      ...(bike.mileageKm !== null ? { mileageFromOdometer: { "@type": "QuantitativeValue", value: bike.mileageKm, unitCode: "KMT" } } : {}),
      ...(bike.displacementCc !== null ? { vehicleEngine: { "@type": "EngineSpecification", engineDisplacement: { "@type": "QuantitativeValue", value: bike.displacementCc, unitCode: "CMQ" } } } : {}),
      ...(bike.priceTwd !== null
        ? { offers: { "@type": "Offer", url, price: bike.priceTwd, priceCurrency: "TWD", availability: `https://schema.org/${bike.sold ? "SoldOut" : "InStock"}`, seller: { "@id": `${base}/#shop` } } }
        : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [{ "@type": "ListItem", position: 1, ...list }, { "@type": "ListItem", position: 2, name: bike.name, item: url }],
    },
  ];
}

export function BikeDetail({ bike, others }: { bike: PublicVehicle; others: PublicVehicle[] }) {
  const line = lineLink(bike);
  const official = bike.kind === "new" ? newBikes.find((b) => b.id === bike.catalogId) : undefined;
  const list = bike.kind === "used" ? { href: "/used-bikes", name: "二手車" } : { href: "/new", name: "新車" };
  const facts = factRows(bike).filter((f) => f.label !== "價格" && (f.value || (f.asks && !bike.sold)));
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(bikeSchema(bike)).replaceAll("<", "\\u003c") }} />
      <div className={bike.sold ? "lacquer bike-top bike-gone" : "lacquer bike-top"}>
        <div className="container"><Link className="text-link" href={list.href}>回{list.name}</Link></div>
        <BikeGallery name={bike.name} photos={bike.photos} />
      </div>
      <div className="enamel">
        <div className="container bike-detail">
          <div>
            <h1>{bike.name}</h1>
            <p className="bike-price">{bike.sold ? "已售出" : priceText(bike.priceTwd)}{!bike.sold && bike.priceTwd === null && <small>價格</small>}</p>
            <dl>
              {facts.map((f) => (
                <div key={f.label}><dt>{f.label}</dt><dd>{f.value || ASK_SHOP}</dd></div>
              ))}
            </dl>
            {bike.note && <p className="bike-note">{bike.note}</p>}
            {official && <a className="text-link" href={official.officialPageUrl} target="_blank" rel="noopener noreferrer">{official.brandCn} {official.model} 原廠規格</a>}
          </div>
          <aside aria-label="看車">
            {bike.sold ? (
              <>
                <h2>這台車已經賣出</h2>
                <p>想找類似的車，告訴我們車款、年份與預算。</p>
                <div className="button-row">
                  <a className="button button-call" href={shopInfo.telHref}>致電 {shopInfo.phone}</a>
                  <Link className="button button-plain" href="/booking?service=used-bike-trade">寫下想找的車</Link>
                </div>
              </>
            ) : (
              <>
                <h2>到店看車</h2>
                <p>來之前先打電話，確認車還在店裡。</p>
                <div className="button-row">
                  <a className="button button-call" href={shopInfo.telHref}>致電 {shopInfo.phone}</a>
                  {line && <a className="button" href={line} target="_blank" rel="noopener noreferrer">用 LINE 問這台</a>}
                  <Link className="button button-plain" href={`/booking?service=used-bike-trade&bike=${encodeURIComponent(bike.name.slice(0, 45))}`}>預約看車</Link>
                </div>
              </>
            )}
            <p className="bike-shop">{shopInfo.addressCn}<br />週一至週五 {shopInfo.hoursWeekday}，週六 {shopInfo.hoursSaturday}</p>
            {bike.igPermalink && <a className="text-link" href={bike.igPermalink} target="_blank" rel="noopener noreferrer">Instagram 上的這台車</a>}
          </aside>
        </div>
      </div>
      {others.length > 0 && (
        <section className="enamel bikes-sale bikes-more" aria-labelledby="more-bikes">
          <div className="container">
            <h2 id="more-bikes">店裡還有</h2>
            <ul className="bike-list">{others.map((b) => <BikeCard key={b.id} bike={b} />)}</ul>
          </div>
        </section>
      )}
    </>
  );
}

export function BikeUnavailable() {
  return (
    <section className="wall lit bay">
      <div className="container">
        <h1>車輛資料暫時無法讀取</h1>
        <div>
          <p>請稍後再試，或直接打電話問這台車。</p>
          <div className="button-row"><a className="button button-call" href={shopInfo.telHref}>致電 {shopInfo.phone}</a></div>
        </div>
      </div>
    </section>
  );
}
