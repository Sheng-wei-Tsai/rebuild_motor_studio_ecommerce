import Image from "next/image";
import Link from "next/link";
import { mileageText, priceText, vehiclePath, type PublicVehicle } from "@/lib/vehicles/types";

/** What the shop said about it, in one line. Year and mileage are asked about when missing; the rest is left out. */
export function bikeLine(v: PublicVehicle): string {
  const known = [
    v.year !== null && `${v.year} 年`,
    v.kind === "used" && v.mileageKm !== null && mileageText(v.mileageKm),
    v.displacementCc !== null && `${v.displacementCc} cc`,
    v.color,
  ].filter(Boolean);
  if (v.sold) return known.join("，");
  const ask = [v.year === null && "年份", v.kind === "used" && v.mileageKm === null && "里程"].filter(Boolean);
  return [...known, ask.length > 0 && `${ask.join("、")}請洽門市`].filter(Boolean).join("，");
}

/** One bike the shop has in. The first on the page is shown large. */
export function BikeCard({ bike, large, en }: { en?: boolean; bike: PublicVehicle; large?: boolean }) {
  const cover = bike.photos[0];
  return (
    <li className={large ? "bike-item bike-large" : "bike-item"}>
      <Link href={(en ? "/en" : "") + vehiclePath(bike)}>
        {cover && (
          <Image
            src={cover.src}
            alt=""
            width={cover.width}
            height={cover.height}
            sizes={large ? "(max-width:899px) 100vw, 800px" : "(max-width:699px) 100vw, 640px"}
            preload={large}
          />
        )}
        <h3>{bike.name}</h3>
        <p className="bike-price">
          {bike.sold
            ? en
              ? "Sold"
              : "已售出"
            : bike.priceTwd === null
              ? en
                ? "Ask for price"
                : "價格請洽門市"
              : priceText(bike.priceTwd)}
        </p>
        <p>{en ? englishFacts(bike) : bikeLine(bike)}</p>
      </Link>
    </li>
  );
}

export function englishFacts(v: PublicVehicle) {
  return [
    v.year ?? "Ask for year",
    v.kind === "used" && (v.mileageKm === null ? "Ask for mileage" : v.mileageKm.toLocaleString("en-US") + " km"),
    v.displacementCc !== null && v.displacementCc + " cc",
    v.color,
  ]
    .filter(Boolean)
    .join(" · ");
}
