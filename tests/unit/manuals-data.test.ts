import { describe, expect, it } from "vitest";
import proofs from "../../data/manuals/proofs.json";
import { library } from "@/lib/manuals/library";
import { factProblems, validateLibrary } from "@/lib/manuals/validate";
import type { Fact, Library } from "@/lib/manuals/types";

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
const fact = library.facts[0];
const without = (key: keyof Fact) => ({ ...fact, [key]: undefined });

describe("the stored library", () => {
  it("has a source, a locator, a model range and a check date for every value", () => {
    expect(library.facts.length).toBeGreaterThan(1000);
    expect(validateLibrary(library, today)).toEqual([]);
  });

  it("keeps a proof for every value, so it can be found again in the document", () => {
    const kept = proofs as Record<string, { text?: string[]; eye?: boolean; page?: string | null; file?: string | null }>;
    expect(Object.keys(kept).sort()).toEqual(library.facts.map((f) => f.id).sort());
    for (const f of library.facts) {
      const p = kept[f.id];
      expect(f.readBy === "eye" ? Boolean(p.eye && (p.page || p.file)) : Boolean(p.text?.length && p.text.every((t) => t.length > 2)), `${f.model} ${f.label}`).toBe(true);
    }
  });

  it("links only to the manufacturers, the authorities and their own document hosts", () => {
    const official = ["sym-global.com", "kymco.com.tw", "yamaha-motor.com.tw", "suzukimotor.com.tw", "eready.com.tw", "honda.tw", "honda-taiwan.com.tw", "hondamotopub.com", "global.honda", "piaggiogroup.com", "vespa.com", "gogoro.com", "nhtsa.gov", "car-safety.org.tw", "moenv.gov.tw"];
    for (const s of library.sources) {
      const { hostname } = new URL(s.url);
      expect(official.some((d) => hostname === d || hostname.endsWith(`.${d}`)), s.url).toBe(true);
    }
  });

  it("does not answer where the factory manual contradicts itself", () => {
    expect(library.conflicts.map((c) => c.model).sort()).toEqual(["suzuki-saluto", "suzuki-sui-125", "sym-cruisym"]);
  });
});

describe("a value is rejected", () => {
  const reject = (bad: Partial<Fact>, why: RegExp) => expect(factProblems(bad, library, today).join("\n")).toMatch(why);

  it("without a source, or with one we do not know", () => {
    reject(without("source"), /no source/);
    reject({ ...fact, source: "a-forum-post" }, /no source/);
  });
  it("without a locator", () => {
    reject({ ...fact, page: undefined, section: "" }, /no locator/);
    reject({ ...fact, page: 0 }, /no locator/);
    reject({ ...fact, page: undefined }, /no locator: page of the PDF/);
  });
  it("without a model range, or with another model's", () => {
    reject(without("range"), /no model.*\n.*no years/);
    reject({ ...fact, range: { ...fact.range, years: "" } }, /no years/);
    reject({ ...fact, range: { ...fact.range, model: "" } }, /no model/);
    reject({ ...fact, range: library.facts.find((f) => f.model !== fact.model)!.range }, /does not match the model/);
  });
  it("without a real check date", () => {
    reject(without("checkedOn"), /no check date/);
    for (const checkedOn of ["", "2026", "2026-02-30", "2099-01-01"]) reject({ ...fact, checkedOn }, /no check date/);
  });
  it("when the document belongs to another model", () => {
    const other = library.facts.find((f) => f.source !== fact.source)!;
    reject({ ...fact, source: other.source }, /not a document of this model/);
  });
  it("when brakes, tyres or torque are not marked as safety items", () => {
    const tyre = library.facts.find((f) => f.job === "tyre")!;
    reject({ ...tyre, safety: false }, /safety/);
    const torque = library.facts.find((f) => /扭力/.test(f.label))!;
    reject({ ...torque, safety: false }, /safety/);
  });
  it("and stops the whole library from passing", () => {
    const broken: Library = { ...library, facts: [{ ...fact, source: "" }, ...library.facts.slice(1)] };
    expect(validateLibrary(broken, today).join("\n")).toMatch(/no source/);
    expect(validateLibrary({ ...library, facts: [...library.facts, { ...fact, id: "again", value: "9 公升" }] }, today).join()).toMatch(/two answers/);
  });
});
