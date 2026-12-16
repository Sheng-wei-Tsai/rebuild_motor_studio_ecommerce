"use client";
import { useEffect, useRef, useState } from "react";
import type { MaterialPart } from "@/types/materials";
import { labelCode } from "@/lib/picking";
export function PartLabel({
  part,
}: {
  part: Pick<MaterialPart, "sku" | "nameCn" | "location">;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [href, setHref] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const target = canvas.current!;
    import("qrcode")
      .then(async (QR) => {
        if (!active) return;
        await QR.toCanvas(target, labelCode(part.sku), {
          width: 384,
          margin: 4,
          errorCorrectionLevel: "M",
        });
        target.style.removeProperty("width");
        target.style.removeProperty("height");
        if (active) setHref(target.toDataURL());
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [part.sku]);
  return (
    <div className="partlabel">
      <canvas
        ref={canvas}
        aria-label={part.nameCn + " QR Code"}
        width="384"
        height="384"
      />
      <div>
        <b>{part.nameCn}</b>
        <br />
        <code>{part.sku}</code>
        <p>庫位 {part.location}</p>
        {href && (
          <a href={href} download={part.sku + ".png"}>
            下載 QR 標籤 ↓
          </a>
        )}
        {error && <p role="alert">標籤產生失敗，請重新開啟。</p>}
      </div>
    </div>
  );
}
