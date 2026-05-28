import Image from "next/image";
import type { MaterialPart } from "@/types/materials";

const iconLabel: Record<string, string> = {
  "air-filter": "濾芯",
  "oil-filter": "濾芯",
  "brake-pad": "煞車",
  "brake-shoe": "鼓煞",
  "drive-belt": "皮帶",
  cable: "線材",
  bulb: "燈泡",
  relay: "繼電",
  "spark-plug": "火星塞",
  battery: "電瓶",
  tire: "輪胎",
  "oil-bottle": "機油",
};

export function MaterialImage({ material }: { material: MaterialPart }) {
  const label = iconLabel[material.image] ?? "材料";

  return (
    <div
      aria-label={`${material.nameCn} 圖片`}
      role="img"
      style={{
        alignItems: "center",
        aspectRatio: "1 / 1",
        background: "var(--paper-warm)",
        border: "1.5px solid var(--ink)",
        display: "grid",
        justifyItems: "center",
        minWidth: 82,
        padding: "0.5rem",
      }}
    >
      {material.imageUrl ? (
        <Image
          src={material.imageUrl}
          alt={`${material.nameCn} 實品圖片`}
          width={128}
          height={128}
          unoptimized
          style={{ height: "72px", objectFit: "contain", width: "72px" }}
        />
      ) : (
        <svg aria-hidden="true" viewBox="0 0 96 96" width="72" height="72">
          <rect x="8" y="8" width="80" height="80" fill="var(--cream)" stroke="var(--ink)" strokeWidth="2" />
          {material.category === "tire" ? (
            <>
              <circle cx="48" cy="48" r="30" fill="var(--ink)" />
              <circle cx="48" cy="48" r="16" fill="var(--paper-warm)" />
            </>
          ) : material.category === "transmission" ? (
            <path d="M18 60 C32 24 64 24 78 60 C60 52 38 52 18 60Z" fill="var(--ink)" />
          ) : material.category === "battery" ? (
            <>
              <rect x="24" y="30" width="48" height="38" fill="var(--ink)" />
              <rect x="30" y="24" width="10" height="8" fill="var(--red)" />
              <rect x="56" y="24" width="10" height="8" fill="var(--ink)" />
            </>
          ) : material.category === "brake" ? (
            <>
              <path d="M25 66 C24 36 40 22 68 28 L58 66Z" fill="var(--ink)" />
              <circle cx="52" cy="48" r="8" fill="var(--paper-warm)" />
            </>
          ) : (
            <>
              <rect x="28" y="22" width="40" height="52" rx="8" fill="var(--ink)" />
              <rect x="34" y="32" width="28" height="6" fill="var(--paper-warm)" />
              <rect x="34" y="46" width="28" height="6" fill="var(--paper-warm)" />
            </>
          )}
        </svg>
      )}
      <strong style={{ fontFamily: "var(--f-mono)", fontSize: "0.75rem", letterSpacing: "0.1em" }}>{label}</strong>
    </div>
  );
}
