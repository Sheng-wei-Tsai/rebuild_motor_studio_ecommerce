// Opens the official documents again and checks every stored fact against them.
//
//   npx tsx scripts/manuals/verify.ts            read only; exit 1 if anything is off
//   npx tsx scripts/manuals/verify.ts --write    also record fingerprints and today's date
//                                                for what passed. Values are never written.
//
// Needs pdftotext (brew install poppler). Downloads go to an empty temporary
// directory that is deleted at the end; nothing is kept or published.

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { USER_AGENT, lookAt, parseRobots, type Robots } from "../../src/lib/manuals/check";
import type { Fact, FaultCode, Fingerprint, Model, Source } from "../../src/lib/manuals/types";

const run = promisify(execFile);
const dir = path.join(process.cwd(), "data/manuals");
const load = <T>(name: string): T => JSON.parse(readFileSync(path.join(dir, name), "utf8"));
const rows = (name: string, list: unknown[]) => writeFileSync(path.join(dir, name), `[\n${list.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`);
type Proof = { text: string[] } | { eye: true; page: string | null; file: string | null };

const write = process.argv.includes("--write");
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
const sources = load<Source[]>("sources.json");
const facts = load<Fact[]>("facts.json");
const faults = load<FaultCode[]>("fault-codes.json");
const models = load<Model[]>("models.json");
const conflicts = load<{ model: string; label: string; checkedOn: string; readings: { value: string; source: string; page: number }[] }[]>("conflicts.json");
const proofs = load<Record<string, Proof>>("proofs.json");

/** Same folding as when the fragments were recorded: no spaces, one kind of dash and dot. */
const fold = (s: string) =>
  s.replace(/\s+/g, "").replace(/[〜～∼–]/g, "~").replace(/[\u0000-\u001f]/g, "").replace(/－/g, "-").replace(/．/g, ".").replace(/[•․]/g, "‧");
const sha = (d: string | Uint8Array) => createHash("sha256").update(d).digest("hex");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const problems: string[] = [];
const passed = new Set<string>();
let codeLines = 0;
const temp = mkdtempSync(path.join(tmpdir(), "manual-verify-"));
const obdOf = new Map(models.map((m) => [m.id, m.docs.find((d) => sources.find((s) => s.id === d)?.kind === "obd")]));

async function pagesOf(id: string, body: Uint8Array): Promise<string[]> {
  const file = path.join(temp, `${id}.pdf`);
  writeFileSync(file, body);
  const { stdout } = await run("pdftotext", ["-layout", file, "-"], { maxBuffer: 200_000_000 });
  rmSync(file);
  return stdout.split("\f");
}

async function document(source: Source) {
  const mine = facts.filter((f) => f.source === source.id);
  const codes = faults.flatMap((f) => Object.entries(f.at).filter(([m]) => obdOf.get(m) === source.id).map(([, page]) => ({ code: f.code, page })));
  const split = conflicts.flatMap((c) => c.readings.filter((r) => r.source === source.id).map((r) => ({ ...r, model: c.model, label: c.label })));
  const get = () => fetch(source.url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(120_000) });
  const res = await get().catch(async () => {
    await wait(5000); // a dropped connection gets one more try
    return get();
  });
  if (!res.ok || /text\/html/.test(res.headers.get("content-type") ?? "")) return void problems.push(`${source.id}: did not open (${res.status}) ${source.url}`);
  const body = new Uint8Array(await res.arrayBuffer());
  const seen: Fingerprint = {
    etag: res.headers.get("etag")?.replace(/^W\//, "") ?? null, lastModified: res.headers.get("last-modified"), length: body.length, sha256: sha(body),
  };
  if (source.baseline.sha256 && source.baseline.sha256 !== seen.sha256) problems.push(`${source.id}: the document changed since it was read`);
  if (mine.length + codes.length + split.length) {
    const pages = await pagesOf(source.id, body);
    const lines = pages.map((p) => p.split("\n").filter((l) => l.trim()).map(fold));
    for (const f of mine) {
      const proof = proofs[f.id];
      const page = (lines[f.page - 1] ?? []).join("\n");
      const good = !proof ? false
        : "text" in proof ? proof.text.length > 0 && proof.text.every((t) => page.includes(t))
        // Read by eye: the file, or at least that page, must be the one that was read.
        : proof.file === seen.sha256 || (proof.page !== null && proof.page === sha(page.replaceAll("\n", "")).slice(0, 16));
      if (good) passed.add(f.id);
      else problems.push(`${f.model} ${f.label} p.${f.page}: not found again in ${source.id}`);
    }
    for (const c of codes) {
      if (lines[c.page - 1]?.some((l) => l.includes(c.code))) codeLines += 1;
      else problems.push(`${source.id} ${c.code} p.${c.page}: not found again`);
    }
    for (const r of split) {
      const number = /\d+(?:\.\d+)?/.exec(r.value)![0];
      if (!(lines[r.page - 1] ?? []).join("").includes(number)) problems.push(`${r.model} ${r.label} p.${r.page}: conflict reading not found again`);
    }
  }
  source.baseline = seen;
  source.lastChecked = today;
}

const hosts = new Map<string, Source[]>();
for (const s of sources.filter((s) => s.check.mode !== "none")) {
  const { origin } = new URL(s.url);
  hosts.set(origin, [...(hosts.get(origin) ?? []), s]);
}
let opened = 0;
async function main() {
  await Promise.all([...hosts].map(async ([origin, list]) => {
    const res = await fetch(`${origin}/robots.txt`, { headers: { "user-agent": USER_AGENT } }).catch(() => null);
    const robots: Robots = parseRobots(res?.ok ? await res.text() : "");
    for (const s of list) {
      const { pathname, search } = new URL(s.url);
      if (!robots.allows(pathname + search)) {
        problems.push(`${s.id}: robots.txt does not allow ${s.url}`);
        continue;
      }
      await wait(Math.max(1000, robots.delayMs));
      try {
        if (s.check.mode === "file") await document(s);
        else {
          const looked = await lookAt(s, s.baseline, fetch);
          if (looked.result !== "ok" || !looked.seen) problems.push(`${s.id}: ${looked.result}`);
          else Object.assign(s, { baseline: looked.seen, lastChecked: today });
        }
        opened += 1;
      } catch (error) {
        problems.push(`${s.id}: ${error instanceof Error ? error.message : "failed"}`);
      }
    }
  }));
  const codes = faults.reduce((n, f) => n + Object.keys(f.at).length, 0);
  console.log(`${opened} sources opened, ${passed.size}/${facts.length} facts and ${codeLines}/${codes} fault code lines found again, ${problems.length} problems`);
  problems.forEach((p) => console.log(`- ${p}`));
  if (write) {
    if (problems.length) console.log("Nothing written: settle the problems first.");
    else {
      for (const f of [...facts, ...faults, ...conflicts]) f.checkedOn = today;
      rows("sources.json", sources);
      rows("facts.json", facts);
      rows("fault-codes.json", faults);
      rows("conflicts.json", conflicts);
    }
  }
  process.exitCode = problems.length ? 1 : 0;
}
main().finally(() => rmSync(temp, { recursive: true, force: true }));
