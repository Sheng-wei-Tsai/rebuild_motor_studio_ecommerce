import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BikeArt } from "@/components/BikeArt";
import { shopInfo, usedBikes } from "@/lib/data";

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

  return (
    <>
      <section className="section">
        <div className="container">
          <Link href="/used-bikes" className="eyebrow">Back to listing</Link>
          <div className="hero-grid" style={{ marginTop: "1rem" }}>
            <div className="hero-panel" style={{ background: bike.color, color: "var(--cream)" }}>
              <div className="hero-panel-top">
                <span>LOT #{String(bike.lot).padStart(3, "0")}</span>
                <span>FOR SALE</span>
              </div>
              <BikeArt brand={bike.brand} color="var(--cream)" />
            </div>
            <div>
              <div className="eyebrow">{bike.brand}</div>
              <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: "0.25rem 0" }}>
                {bike.nameCn}
              </h1>
              <div className="display-en" style={{ fontSize: "1.8rem" }}>{bike.nameEn}</div>
              <div className="price" style={{ fontSize: "2.4rem", marginTop: "1rem" }}>
                NT$ {bike.price.toLocaleString()}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "1rem" }}>
                {bike.tags.map((tag) => <span className="chip" key={tag}>{tag}</span>)}
              </div>
              <div className="hero-actions">
                <Link className="button button-red" href={`/booking?service=used-bike-trade&bike=${encodeURIComponent(bike.nameCn)}`}>預約看車</Link>
                <a className="button button-ghost" href={shopInfo.telHref}>致電 {shopInfo.phone}</a>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="section" style={{ background: "var(--paper-warm)" }}>
        <div className="container grid grid-3">
          {[
            ["年份", bike.year],
            ["排氣量", `${bike.displacementCc}cc`],
            ["里程", `${bike.mileageKm.toLocaleString()} km`],
            ["車況", `${bike.condition} 級`],
            ["品牌", bike.brand],
            ["狀態", "請來電確認是否在店"],
          ].map(([label, value]) => (
            <div className="card" key={label} style={{ padding: "1rem" }}>
              <div className="eyebrow">{label}</div>
              <strong style={{ fontSize: "1.4rem" }}>{value}</strong>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
