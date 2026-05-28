import Link from "next/link";
import type { UsedBike } from "@/types/content";
import { BikeArt } from "@/components/BikeArt";

type BikeCardProps = {
  bike: UsedBike;
};

export function BikeCard({ bike }: BikeCardProps) {
  return (
    <Link className="card bike-card" href={`/used-bikes/${bike.id}`}>
      <div className="bike-card-header" style={{ background: bike.color }}>
        <span>LOT #{String(bike.lot).padStart(3, "0")}</span>
        <span>FOR SALE · {bike.condition}級</span>
      </div>
      <div className="bike-art">
        <BikeArt brand={bike.brand} />
      </div>
      <div className="bike-card-body">
        <span className="eyebrow">{bike.brand}</span>
        <strong style={{ fontFamily: "var(--f-serif)", fontSize: "1.2rem" }}>{bike.nameCn}</strong>
        <span style={{ color: "var(--gray-oil)", fontFamily: "var(--f-mono)", fontSize: "0.78rem" }}>
          {bike.year} · {bike.displacementCc}cc · {bike.mileageKm.toLocaleString()}km
        </span>
        <span className="price">NT$ {bike.price.toLocaleString()}</span>
      </div>
    </Link>
  );
}
