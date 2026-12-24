import { JOBS } from "./search";
import type { Fact, Library, ModelRange } from "./types";

const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const text = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const page = (v: unknown) => Number.isInteger(v) && (v as number) >= 1;

function day(v: unknown, today: string): boolean {
  return typeof v === "string" && DAY.test(v) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v) && v <= today;
}

function rangeProblems(range: ModelRange | undefined): string[] {
  const out: string[] = [];
  if (!text(range?.model)) out.push("model range: no model");
  if (!text(range?.years)) out.push("model range: no years or edition");
  if (!Array.isArray(range?.codes)) out.push("model range: no type codes list");
  return out;
}

/** Everything that stops a fact from being shown. An empty list means it may be used. */
export function factProblems(fact: Partial<Fact>, lib: Pick<Library, "models" | "sources">, today: string): string[] {
  const out: string[] = [];
  const source = lib.sources.find((s) => s.id === fact.source);
  const model = lib.models.find((m) => m.id === fact.model);
  if (!source) out.push("no source");
  if (!page(fact.page) && !text(fact.section)) out.push("no locator");
  else if (source?.url.includes(".pdf") && !page(fact.page)) out.push("no locator: page of the PDF");
  if (!day(fact.checkedOn, today)) out.push("no check date");
  out.push(...rangeProblems(fact.range));
  if (!model) out.push("unknown model");
  else {
    if (source && !model.docs.includes(source.id)) out.push("source is not a document of this model");
    if (fact.range && (fact.range.model !== model.name || String(fact.range.codes) !== String(model.codes))) out.push("model range does not match the model");
  }
  if (source && (source.kind === "portal" || source.kind === "recall")) out.push("source is an index page, not a document");
  if (source && source.access !== "public") out.push("source is not public");
  if (!text(fact.value) || !text(fact.label)) out.push("no value");
  if (!JOBS.some((j) => j.id === fact.job)) out.push("unknown job");
  if (fact.readBy !== "text" && fact.readBy !== "eye") out.push("not said how it was read");
  if (typeof fact.safety !== "boolean" || ((fact.job === "brake" || fact.job === "tyre" || /扭力/.test(fact.label ?? "")) && !fact.safety)) out.push("safety flag");
  return out;
}

export function validateLibrary(lib: Library, today: string): string[] {
  const out: string[] = [];
  const say = (where: string, problems: string[]) => problems.forEach((p) => out.push(`${where}: ${p}`));
  const sources = new Set(lib.sources.map((s) => s.id));
  for (const [name, ids] of Object.entries({ brand: lib.brands, model: lib.models, source: lib.sources, fact: lib.facts }))
    if (new Set(ids.map((x) => x.id)).size !== ids.length) out.push(`${name}: duplicate id`);

  for (const s of lib.sources) {
    if (!/^https:\/\/[^\s/]+\//.test(s.url)) out.push(`${s.id}: not an https link`);
    if (!text(s.title) || !text(s.publisher)) out.push(`${s.id}: no title or publisher`);
    if (!["public", "purchase", "dealer"].includes(s.access)) out.push(`${s.id}: access`);
    if (!day(s.lastChecked, today)) out.push(`${s.id}: no check date`);
    if (s.check.mode === "none" && !text(s.check.why)) out.push(`${s.id}: not checked and no reason given`);
    if (s.access !== "public" && s.check.mode !== "none") out.push(`${s.id}: a paid or dealer page must not be fetched`);
  }
  for (const m of lib.models) {
    if (!lib.brands.some((b) => b.id === m.brand)) out.push(`${m.id}: unknown brand`);
    say(m.id, m.docs.filter((d) => !sources.has(d)).map((d) => `unknown document ${d}`));
  }
  for (const b of lib.brands)
    say(b.id, [...b.recall, ...b.portals, ...b.diagnostic.evidence.map((e) => e.source)].filter((d) => !sources.has(d)).map((d) => `unknown source ${d}`));

  const seen = new Map<string, string>();
  for (const f of lib.facts) {
    say(`${f.model} ${f.label}`, factProblems(f, lib, today));
    const key = [f.model, f.job, f.label, f.cond].join("|");
    if (seen.has(key)) out.push(`${f.model} ${f.label}: two answers`);
    seen.set(key, f.id);
  }
  for (const c of lib.conflicts) {
    for (const r of c.readings)
      say(`${c.model} ${c.label} (conflict)`, factProblems({ ...c, ...r, section: "", readBy: "text" }, lib, today));
    if (new Set(c.readings.map((r) => r.value)).size < 2) out.push(`${c.model} ${c.label}: not a conflict`);
    if (seen.has([c.model, c.job, c.label, c.cond].join("|"))) out.push(`${c.model} ${c.label}: conflict also shown as a fact`);
  }
  for (const f of lib.faults) {
    if (!/^[PCBU][0-9A-F]{4}$/.test(f.code) || !text(f.part) || !text(f.fault)) out.push(`${f.code}: incomplete`);
    if (!day(f.checkedOn, today)) out.push(`${f.code}: no check date`);
    if (Object.keys(f.at).length === 0) out.push(`${f.code}: no model`);
    for (const [id, p] of Object.entries(f.at)) {
      const model = lib.models.find((m) => m.id === id);
      if (!page(p)) out.push(`${f.code} ${id}: no locator`);
      if (!model?.docs.some((d) => lib.sources.find((s) => s.id === d)?.kind === "obd")) out.push(`${f.code} ${id}: no OBD document`);
    }
  }
  return out;
}
