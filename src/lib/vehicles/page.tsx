import { paired } from "@/lib/languages";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { bikeLine } from "@/components/BikeCard";
import { BikeDetail, BikeUnavailable } from "@/components/BikeDetail";
import { shareImage } from "@/lib/journal/photo-jpeg";
import { getPublicVehicle, listPublicVehicles } from "./store";
import { priceText, vehiclePath, type VehicleKind } from "./types";

// One read for the title and the page. Only null means there is no such bike.
const read = cache((kind: VehicleKind, id: string) => (/^[un]-[0-9a-f]{8,40}$/.test(id) ? getPublicVehicle(kind, id) : Promise.resolve(null)).catch(() => undefined));

/** /used-bikes/[id] and /new/[id] are the same page. */
export async function bikeMetadata(kind: VehicleKind, id: string): Promise<Metadata> {
  const bike = await read(kind, id);
  if (bike === undefined) return { title: "車輛資料暫時無法讀取" };
  if (!bike) return { title: "找不到這台車", robots: { index: false } };
  const title = `${bike.name}${bike.sold ? "（已售出）" : ""}`;
  const description = [bikeLine(bike), bike.sold ? "已售出" : bike.priceTwd === null ? "價格請洽門市" : priceText(bike.priceTwd), "天母好發達車業"].filter(Boolean).join("，");
  return {
    title,
    description,
    alternates: paired(vehiclePath(bike)),
    openGraph: { title, description, type: "website", locale: "zh_TW", images: bike.photos.slice(0, 1).map((p) => shareImage({ ...p, publicUrl: p.src })) },
  };
}

export async function BikePage({ kind, id }: { kind: VehicleKind; id: string }) {
  const bike = await read(kind, id);
  if (bike === undefined) return <BikeUnavailable />;
  if (!bike) notFound();
  const others = (await listPublicVehicles(kind).catch(() => [])).filter((b) => b.id !== id && !b.sold).slice(0, 2);
  return <BikeDetail bike={bike} others={others} />;
}
