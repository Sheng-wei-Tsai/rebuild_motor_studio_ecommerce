import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { BikeArt } from "@/components/BikeArt";
import { shopInfo, usedBikes } from "@/lib/data";
import "../used-bikes.css";

type BikePageProps = {
  params: Promise<{ id: string }>;
};

export function generateStaticParams() {
  return usedBikes.map((bike) => ({ id: bike.id }));
}

export async function generateMetadata({ params }: BikePageProps): Promise<Metadata> {
  const { id } = await params;
  const bike = usedBikes.find((item) => item.id === id);
  if (!bike) return {};
  return {
    title: `${bike.nameCn} · ${bike.year}`,
    description: `${bike.nameEn}, ${bike.displacementCc}cc, NT$ ${bike.price.toLocaleString()}`,
  };
}

export default async function BikeDetailPage({ params }: BikePageProps) {
  const { id } = await params;
  const bike = usedBikes.find((item) => item.id === id);
  if (!bike) notFound();

  const facts = [
    ["品牌", bike.brand],
    ["年份", bike.year],
    ["排氣量", `${bike.displacementCc}cc`],
    ["里程", `${bike.mileageKm.toLocaleString()} km`],
    ["車況", `${bike.condition} 級`],
    ...(bike.tags.length ? [["備註", bike.tags.join("、")]] : []),
    ["狀態", "請來電確認是否在店"],
  ];
  return (
    <div className="enamel"><div className="container bike-detail">
      <div><BikeArt brand={bike.brand} /></div>
      <div>
        <Link className="text-link" href="/used-bikes">回二手車</Link>
        <h1>{bike.nameCn}</h1>
        <p className="bike-price">NT$ {bike.price.toLocaleString()}</p>
        <dl>
          {facts.map(([label, value]) => <Fragment key={label}><dt>{label}</dt><dd>{value}</dd></Fragment>)}
        </dl>
        <div className="button-row">
          <Link className="button" href={`/booking?service=used-bike-trade&bike=${encodeURIComponent(bike.nameCn)}`}>預約看車</Link>
          <a className="button button-plain" href={shopInfo.telHref}>致電 {shopInfo.phone}</a>
        </div>
      </div>
    </div></div>
  );
}
