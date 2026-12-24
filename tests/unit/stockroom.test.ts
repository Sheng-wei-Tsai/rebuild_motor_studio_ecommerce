import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { drawnFor, fitments, labelSources, readLabel, stockShelves, tyreBays, tyreConditions, tyres } from "@/lib/stockroom";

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
    expect(tyres.filter((t) => t.kind.includes("熱熔")).map((t) => t.name)).toEqual(["M6237", "MA-R1"]);
    expect(tyreBays.map((b) => b.tyres.length)).toEqual([3, 3, 3]);
  });

  it("has every picture of every tyre, and its label drawn with the same size", () => {
    const labels = readFileSync("scripts/stockroom/labels.mjs", "utf8");
    for (const t of tyres) {
      for (const kind of ["tyre", "label", "side", "turn"]) expect(existsSync(`public/stockroom/${kind}-${t.id}.webp`), `${kind} ${t.id}`).toBe(true);
      expect(labels, t.id).toContain(/^\S+/.exec(t.size)![0].replace(/M\/C$/, ""));
    }
  });

  it("reads a label in the order it is printed", () => {
    const read = (id: string) => readLabel(tyres.find((t) => t.id === id)!);
    expect(read("m6237").map((p) => p.mark)).toEqual(["110", "/60", "-", "12", "49", "L", "TL", "SPORT"]);
    expect(read("m6237")[4].says).toContain("185 公斤");
    expect(read("sc2").map((p) => p.mark)).toEqual(["160", "/60", "R", "15", "67", "H", "REAR", "TUBELESS"]);
    // a racing size gives the outside diameter where a road size gives the height
    expect(read("v02")[1].says).toContain("外徑 655 公釐");
    for (const t of tyres) for (const p of readLabel(t)) expect(p.says, `${t.id} ${p.mark}`).not.toMatch(/undefined|NaN/);
  });

  it("backs every line with a page, and none with a site that refuses to be read", () => {
    for (const list of [labelSources, ...tyreConditions.map((c) => c.sources), ...tyres.map((t) => t.sources)]) {
      for (const [name, url] of list) {
        expect(name).toBeTruthy();
        expect(url).toMatch(/^https:\/\/.+\/.+/);
        expect(url).not.toMatch(/maxxis-moto\.com\.tw|applealmond|mobile01/);
      }
    }
    for (const c of tyreConditions) expect(c.sources.length).toBeGreaterThan(0);
    // MA-R1: its size is printed on the maker's label, and no page of the maker lists it
    expect(tyres.filter((t) => !t.sources.length).map((t) => t.id)).toEqual(["ma-r1"]);
  });

  it("takes factory tyres only from the bike makers' own manuals", () => {
    const manuals: { brand: string; kind: string; url: string }[] = JSON.parse(readFileSync("data/manuals/sources.json", "utf8"));
    expect(fitments.map((f) => f.zh)).toEqual(["三陽", "光陽", "山葉", "台鈴"]);
    for (const f of fitments) {
      expect(new Set(f.bikes.map((b) => b.model + b.code)).size).toBe(f.bikes.length);
      for (const b of f.bikes) {
        const [url, page] = b.url.split("#page=");
        expect(manuals.find((m) => m.url === url)?.brand, b.model).toBe(f.brand.toLowerCase());
        expect(Number(page), b.model).toBeGreaterThan(0);
        for (const size of [b.front, b.rear]) expect(size, b.model).toMatch(/^\d+(\/\d+|\.\d+)(-|R)\d{2}( \d{2}[A-Z])?$/);
        // KYMCO and SYM print the size alone
        if (f.brand === "KYMCO" || f.brand === "SYM") expect(b.tyre, b.model).toBeUndefined();
        if (drawnFor(b)) expect(b.tyre).toContain(drawnFor(b)!.name);
      }
    }
    expect(new Set(fitments[2].bikes.map((b) => drawnFor(b)?.id).filter(Boolean))).toEqual(new Set(["c922", "k6010", "ma-r1n"]));
  });
});
