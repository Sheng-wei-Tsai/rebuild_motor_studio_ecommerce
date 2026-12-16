"use client";
import { useState } from "react";
import { PartLabel } from "@/components/PartLabel";
import { supplyIds } from "@/lib/picking";
import type { MaterialPart } from "@/types/materials";

export function Labels({
  parts,
}: {
  parts: Pick<MaterialPart, "id" | "sku" | "nameCn" | "location">[];
}) {
  const [filter, setFilter] = useState("");
  const [common, setCommon] = useState(true);
  const shown = parts.filter(
    (m) =>
      (!common || supplyIds.includes(m.id)) &&
      (m.nameCn + m.sku + m.location)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  );
  return (
    <>
      <div className="pills">
        <button aria-pressed={common} onClick={() => setCommon(true)}>
          工單常用
        </button>
        <button aria-pressed={!common} onClick={() => setCommon(false)}>
          全部材料
        </button>
        <input
          type="search"
          placeholder="材料、料號、庫位"
          aria-label="篩選標籤"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button
          className="primary"
          disabled={!shown.length}
          onClick={() => window.print()}
        >
          列印 {shown.length} 張
        </button>
      </div>
      <div className="labelsheet">
        {shown.map((m) => (
          <PartLabel key={m.id} part={m} />
        ))}
      </div>
      {!shown.length && <p>找不到材料，請換個關鍵字。</p>}
    </>
  );
}
