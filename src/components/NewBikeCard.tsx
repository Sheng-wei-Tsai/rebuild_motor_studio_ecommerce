import Link from "next/link";
import type { NewBike } from "@/types/content";
import { BikeArt } from "@/components/BikeArt";
import { Viewer360 } from "@/components/Viewer360";

const TYPE_LABEL: Record<string, string> = {
  scooter: "速克達",
  naked: "街跑",
  sport: "全跑 / Sport",
  adv: "越野跨界",
  touring: "旅跑 Maxi",
  classic: "經典復古",
  electric: "電動",
};

const BRAND_COLORS: Record<string, string> = {
  SYM: "#1B5E20",
  KYMCO: "#0D47A1",
  YAMAHA: "#1565C0",
  HONDA: "#C62828",
  VESPA: "#5D4037",
  SUZUKI: "#C56B1D",
};

export function NewBikeCard({ bike }: { bike: NewBike }) {
  const accentColor = BRAND_COLORS[bike.brand] ?? "var(--ink)";

  return (
    <article className="card new-bike-card">
      {bike.isHot && (
        <div
          className="new-bike-hot"
          style={{ background: "var(--red)" }}
          aria-label="Hot model"
        >
          HOT
        </div>
      )}

      <div className="new-bike-image">
        {bike.frames360?.length ? (
          <Viewer360 frames={bike.frames360} alt={`${bike.brand} ${bike.model} 360°`} />
        ) : bike.imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={bike.imageUrl}
            alt={`${bike.brand} ${bike.model}`}
            style={{
              display: "block",
              filter: "drop-shadow(0 6px 18px rgba(0,0,0,0.16))",
              height: "100%",
              objectFit: "contain",
              position: "relative",
              transform: bike.flipImage ? "scaleX(-1)" : undefined,
              width: "100%",
              zIndex: 1,
            }}
          />
        ) : (
          <BikeArt brand={bike.brand} />
        )}
      </div>

      <div className="new-bike-body">
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          <span className="eyebrow" style={{ color: accentColor }}>{bike.brand}</span>
          <span className="chip" style={{ fontSize: "0.65rem" }}>{TYPE_LABEL[bike.type] ?? bike.type}</span>
        </div>

        <strong style={{ fontFamily: "var(--f-serif)", fontSize: "1.25rem", display: "block", marginTop: "0.25rem" }}>
          {bike.model}
        </strong>
        <span style={{ fontFamily: "var(--f-mono)", fontSize: "0.75rem", color: "var(--gray-oil)" }}>
          {bike.nameCn} · {bike.displacementCc > 0 ? `${bike.displacementCc}cc` : "電動"} · {bike.year}
        </span>

        {bike.priceTwd && (
          <div style={{ fontFamily: "var(--f-mono)", fontSize: "0.9rem", marginTop: "0.5rem", color: "var(--ink)" }}>
            NT$ {bike.priceTwd.toLocaleString()}
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginTop: "0.5rem" }}>
          {bike.tags.map((tag) => (
            <span key={tag} className="chip" style={{ fontSize: "0.62rem" }}>{tag}</span>
          ))}
        </div>

        <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.85rem" }}>
          <a
            href={bike.officialPageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="button"
            style={{ fontSize: "0.78rem", padding: "0.45rem 0.85rem" }}
          >
            🏍 探索車款
          </a>
          <Link
            href="/contact"
            className="button button-ghost"
            style={{ fontSize: "0.78rem", padding: "0.45rem 0.85rem" }}
          >
            詢問店家
          </Link>
        </div>
      </div>
    </article>
  );
}
