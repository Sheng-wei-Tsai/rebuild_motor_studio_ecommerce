import Link from "next/link";
import type { UsedBike } from "@/types/content";
import { BikeArt } from "@/components/BikeArt";

export function BikeCard({ bike }: { bike: UsedBike }) {
  return (
    <Link className="bike-item" href={`/used-bikes/${bike.id}`}>
      <div><BikeArt brand={bike.brand} /></div>
      <strong>{bike.nameCn}</strong>
      <span>{bike.brand}，{bike.year} 年，{bike.displacementCc}cc，{bike.mileageKm.toLocaleString()} km，車況 {bike.condition} 級</span>
      <span className="bike-price">NT$ {bike.price.toLocaleString()}</span>
    </Link>
  );
}
