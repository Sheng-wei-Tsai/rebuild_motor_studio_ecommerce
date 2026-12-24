import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stockShelves, tyreBays, tyreConditions } from "@/lib/stockroom";

const [, ...lines] = readFileSync("data/hfd-parts.csv", "utf8").trim().split("\n");
const rows = new Set(lines);
const makers = ["台灣山葉", "光陽原廠", "三陽原廠", "台鈴原廠"];

describe("stockroom", () => {
  it("shows only parts the vehicle makers publish themselves", () => {
    for (const shelf of stockShelves) for (const p of shelf.parts) {
      const found = [...rows].find((r) => r.startsWith(`${shelf.brand},${p.partNo},`) && r.includes(`,${p.model},`) && r.endsWith(p.url));
      expect(found, `${shelf.brand} ${p.partNo}`).toBeTruthy();
      expect(makers.some((m) => found!.includes(`,${m},`)), found).toBe(true);
      // the name is the maker's; only our own note in brackets is left out
      expect(found!.replace(/（.*?）/g, "")).toContain(`,${p.name},`);
    }
  });

  it("fills every bin, with a label that fits its card", () => {
    expect(stockShelves.map((s) => s.brand).sort()).toEqual(["KYMCO", "SUZUKI", "SYM", "YAMAHA"]);
    for (const shelf of stockShelves) {
      expect(shelf.parts).toHaveLength(4);
      expect(new Set(shelf.parts.map((p) => p.partNo)).size).toBe(4);
      for (const p of shelf.parts) {
        expect(p.label.length).toBeLessThanOrEqual(5);
        expect(existsSync(`public/stockroom/part-${p.picture}.webp`), p.picture).toBe(true);
      }
    }
  });

  it("calls a tyre 熱熔 only where its maker or seller does", () => {
    const tyres = tyreBays.flatMap((b) => b.tyres);
    expect(tyres.filter((t) => t.kind.includes("熱熔")).map((t) => t.name)).toEqual(["M6237", "MA-R1"]);
    for (const t of tyres) {
      expect(existsSync(`public/stockroom/tyre-${t.id}.webp`), t.id).toBe(true);
      expect(t.url).toMatch(/^https:\/\/.+\/.+/);
    }
    for (const c of tyreConditions) expect(c.sources.length).toBeGreaterThan(0);
  });
});
