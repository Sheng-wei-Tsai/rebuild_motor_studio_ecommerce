import { cache } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { englishFacts } from "@/components/BikeCard";
import { newBikes, shopInfo } from "@/lib/data";
import { paired } from "@/lib/languages";
import { getPublicVehicle } from "@/lib/vehicles/store";
import { priceText, vehiclePath, type VehicleKind } from "@/lib/vehicles/types";
import "./english.css";

const read = cache(async (kind: VehicleKind, id: string) => {
  if (!/^[un]-[a-f0-9]{8,40}$/.test(id) || id[0] !== kind[0]) return null;
  return getPublicVehicle(kind, id).catch(() => undefined);
});
export async function listingMeta(kind: VehicleKind, id: string) {
  const bike = await read(kind, id);
  if (!bike) return { title: "Scooter listing", robots: { index: false } };
  return {
    title: { absolute: bike.name + (bike.sold ? " · Sold" : "") + " | Haofada Tianmu" },
    alternates: paired(vehiclePath(bike), true),
  };
}
export async function Listing({ kind, id }: { kind: VehicleKind; id: string }) {
  const bike = await read(kind, id);
  if (bike === null) notFound();
  const used = kind === "used";
  const official = !used && bike ? newBikes.find((model) => model.id === bike.catalogId) : undefined;
  return (
    <article className="english enamel en-details" lang="en">
      <div className="container">
        <Link className="text-link" href={used ? "/en/used-bikes" : "/en/new"}>
          ← {used ? "Used" : "New"} scooters
        </Link>
        {!bike ? (
          <>
            <h1>Listing temporarily unavailable</h1>
            <a href={shopInfo.telHref}>Call {shopInfo.phone}</a>
          </>
        ) : (
          <>
            <h1>{bike.name}</h1>
            <h2>{bike.sold ? "Sold" : bike.priceTwd === null ? "Ask for price" : priceText(bike.priceTwd)}</h2>
            <p>{englishFacts(bike)}</p>
            {official && (
              <a className="text-link" href={official.officialPageUrl} target="_blank" rel="noopener noreferrer">
                Manufacturer specifications · {official.model} ↗
              </a>
            )}
            {bike.note && (
              <div>
                <strong>Original shop notes</strong>
                <p lang="zh-Hant">{bike.note}</p>
              </div>
            )}
            <div className="button-row">
              <a className="button button-call" href={shopInfo.telHref}>
                {bike.sold ? "Ask about similar scooters" : "Call to confirm availability"}
              </a>
              <Link className="button" href={used ? "/en/trade?intent=buy" : "/en/trade?intent=new"}>
                Buying checklist
              </Link>
            </div>
            <div className="rider-photos">
              {bike.photos.map((p, i) => (
                <Image
                  key={p.id}
                  src={p.src}
                  alt={bike.name + " · " + (i + 1)}
                  width={p.width}
                  height={p.height}
                  sizes="(max-width:700px) 100vw, 44vw"
                />
              ))}
            </div>
          </>
        )}
      </div>
    </article>
  );
}
