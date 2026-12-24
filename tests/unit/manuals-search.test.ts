import { describe, expect, it } from "vitest";
import { library } from "@/lib/manuals/library";
import { factRef, manualRef, manualRefLine, parseManualRefLine, shopManualRef } from "@/lib/manuals/ref";
import { findFaults, findModels, groupBy, parseQuery } from "@/lib/manuals/search";

const ask = (text: string) => {
  const q = parseQuery(text, library.brands);
  return { ...q, models: findModels(library.models, q).map((m) => m.id) };
};

describe("search", () => {
  it.each([
    ["gp125 火星塞", "plug", "kymco-gp-125"],
    ["火星塞ＧＰ 125", "plug", "kymco-gp-125"],
    ["光陽 many110 換機油", "oil", "kymco-many110"],
    ["SJ25ZH 胎壓", "tyre", "kymco-gp-125"],
    ["SYM 迪爵 125 煞車油", "brake", "sym-duke"],
    ["racing s 150 齒輪油", "gear", "kymco-racing-s-150"],
    ["mt03 汽門", "valve", "yamaha-mt-03"],
  ])("%s", (text, job, model) => {
    const r = ask(text);
    expect(r.job).toBe(job);
    expect(r.models[0]).toBe(model);
  });

  it("offers every model a nickname can mean, and leaves the choice to the technician", () => {
    expect(ask("勁戰").models).toEqual(["yamaha-cygnus-xr", "yamaha-cygnus-xr-dx", "yamaha-cygnus-x-abs", "yamaha-cygnus-x-ubs"]);
  });

  it("does not swap in a similar model for one it does not have", () => {
    for (const text of ["六代勁戰", "racing 180", "GP 150", "SJ25ZZ"]) expect(ask(text).models, text).toEqual([]);
  });

  it("reads fault codes, and keeps each model's own meaning apart", () => {
    expect(ask("p0107").code).toBe("P0107");
    expect(ask("P0107").models).toHaveLength(library.models.length);
    expect(ask("SJ25ZA").code).toBeNull();
    const all = findFaults(library.faults, "P0107");
    expect(all.length).toBeGreaterThan(1);
    expect(findFaults(library.faults, "P0107", "yamaha-force-2-0").map((f) => f.fault)).toEqual(["搭鐵短路"]);
    expect(findFaults(library.faults, "P0107", "kymco-gp-125")).toEqual([]);
  });

  it("groups in order", () => {
    expect([...groupBy([1, 2, 3, 4], (n) => (n % 2 ? "odd" : "even"))]).toEqual([["odd", [1, 3]], ["even", [2, 4]]]);
  });
});

describe("the reference line for a journal post", () => {
  const fact = library.facts.find((f) => f.model === "kymco-gp-125" && f.job === "plug")!;
  const source = library.sources.find((s) => s.id === fact.source)!;

  it("names the document, edition and page, and opens at that page", () => {
    const ref = factRef(fact, source);
    expect(ref).toEqual({ title: "GP 125 使用說明書（2024/03/01 版） PDF 第 48 頁", url: `${source.url}#page=48` });
    expect(parseManualRefLine(manualRefLine(ref))).toEqual(ref);
    expect(parseManualRefLine(` ${manualRefLine(manualRef(source))}\n`)).toEqual(manualRef(source));
  });

  it("survives a round trip for every document", () => {
    for (const s of library.sources) expect(parseManualRefLine(manualRefLine(manualRef(s, 3))), s.id).toEqual(manualRef(s, 3));
  });

  it("never carries the shop's shelf or private link", () => {
    const own = { title: "GP 125 維修手冊", edition: "2021", location: "辦公室", link: "https://drive.example/secret" };
    expect(manualRefLine(shopManualRef(own))).toBe("參考手冊：GP 125 維修手冊（2021）");
    expect(parseManualRefLine("參考手冊：GP 125 維修手冊（2021）")).toEqual({ title: "GP 125 維修手冊（2021）" });
  });

  it("refuses anything else", () => {
    for (const line of ["", "GP 125", "參考手冊：", "參考手冊：x｜javascript:alert(1)", "參考手冊：x｜http://a.tw/", "參考手冊：x｜not a link", "參考手冊：a\nb"]) expect(parseManualRefLine(line), line).toBeNull();
  });
});
