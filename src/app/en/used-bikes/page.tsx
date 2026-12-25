import Link from "next/link";
import { BikeCard } from "@/components/BikeCard";
import { ShopPhoto } from "@/components/Photos";
import { shopPhotos } from "@/lib/photos";
import { shopInfo } from "@/lib/data";
import { paired } from "@/lib/languages";
import { listPublicVehicles } from "@/lib/vehicles/store";
import "../english.css";
import "../../used-bikes/used-bikes.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: { absolute: "Used scooters in Tianmu | Haofada Motor Studio" },
  alternates: paired("/used-bikes", true),
};
export default async function Page() {
  const all = await listPublicVehicles("used").catch(() => null);
  const available = all?.filter((v) => !v.sold) ?? [];
  const sold = all?.filter((v) => v.sold) ?? [];
  return (
    <article className="english" lang="en">
      <header className="wall lit">
        <div className="container en-hero">
          <div>
            <p className="workshop-tag">TIANMU　/　TAIPEI</p>
            <h1>Used scooters</h1>
            <p>
              {!all
                ? "We can’t load listings right now. Call to check availability."
                : available.length
                  ? "Check with the shop before travelling to see a scooter."
                  : "No scooters are listed for sale right now. Call with your budget and preferred model to check availability."}
            </p>
            <div className="button-row">
              <Link className="button button-call" href="/en/trade?intent=buy">
                Buying checklist
              </Link>
              <Link className="button" href="/en/trade?intent=sell">
                Sell my scooter
              </Link>
            </div>
            {!available.length && (
              <p><Link className="text-link" href="/en/trade?intent=buy#shop-note">Ask about stock in Chinese →</Link></p>
            )}
            <a className="text-link en-hiring" href={shopInfo.telHref}>
              Call {shopInfo.phone}
            </a>
          </div>
          <ShopPhoto
            photo={{ ...shopPhotos.exhaust, alt: "A mechanic working on a customer’s white Vespa" }}
            sizes="(max-width:800px) 90vw, 36vw"
            loading="eager"
          />
        </div>
      </header>
      {[available, sold].map(
        (group, i) =>
          group.length > 0 && (
            <section key={i} className={"enamel bikes-sale" + (i ? " bikes-sold" : "")}>
              <div className="container">
                <h2>{i ? "Recently sold" : "Available at the shop"}</h2>
                <ul className="bike-list">
                  {group.map((v) => (
                    <BikeCard en bike={v} key={v.id} />
                  ))}
                </ul>
              </div>
            </section>
          ),
      )}
      <section className="enamel en-details">
        <div className="container">
          <h2>Keeping a classic Vespa?</h2>
          <p>Bring photos and any service records. We need to see the scooter before quoting for restoration.</p>
          <Link className="text-link" href="/en/guide/vespa-classic-repair-taipei">
            Plan a restoration →
          </Link>
        </div>
      </section>
    </article>
  );
}
