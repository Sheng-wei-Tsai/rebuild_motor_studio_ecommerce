import Link from "next/link";
import type { NewBike } from "@/types/content";
import { BikeArt } from "@/components/BikeArt";
import { Viewer360 } from "@/components/Viewer360";
import { priceText, vehiclePath, type PublicVehicle } from "@/lib/vehicles/types";

/** A model from the makers' catalogue, with the ones standing in the shop attached. */
export function NewBikeCard({ bike, inShop = [], en }: { en?: boolean; bike: NewBike; inShop?: PublicVehicle[] }) {
  const name = `${en ? bike.brand : bike.brandCn} ${bike.model}`;
  return (
    <li className="new-bike">
      <div className="new-bike-image">
        {bike.frames360?.length ? (
          <Viewer360 en={en} frames={bike.frames360} alt={name} />
        ) : bike.imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={bike.imageUrl} alt={name} loading="lazy" className={bike.flipImage ? "flip" : undefined} />
        ) : (
          <BikeArt brand={bike.brand} />
        )}
      </div>
      <h3>{bike.model}</h3>
      <p>
        {bike.displacementCc > 0 ? `${bike.displacementCc}cc` : en ? "Electric" : "電動"}
        {en ? " · " : "，"}
        {bike.year}
        {!en && " 年式"}
      </p>
      {inShop.map((v) => (
        <Link key={v.id} className="text-link new-bike-here" href={(en ? "/en" : "") + vehiclePath(v)}>
          {en ? "In the shop" : "店裡有現車"}
          {v.color && `，${v.color}`}
          {v.priceTwd !== null && `，${priceText(v.priceTwd)}`}
        </Link>
      ))}
      <a
        className="text-link"
        href={bike.officialPageUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={en ? `${name} specifications` : `${name} 原廠規格`}
      >
        {en ? "Manufacturer specs ↗" : "原廠規格"}
      </a>
    </li>
  );
}
