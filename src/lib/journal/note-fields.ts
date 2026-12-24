// 「原廠零件：…」, 「依手冊：…」 and the 「參考手冊：…｜link」 line copied from /admin/manuals, in the owner's note. Only lines the owner
// labelled count: a part is never called genuine because the text mentions one.

import type { GenuinePart, ManualRef } from "@/lib/journal/types";

const PARTS = /^(?:使用)?(?:原廠零件|正廠零件|原廠料件)\s*[:：]\s*(.+)$/;
const MANUAL = /^(?:依手冊|依原廠手冊|原廠手冊|手冊依據|參考手冊)\s*[:：]\s*(.+)$/;
/** 5TL-E7632-00, 94702-00419, 23100KUDU01: has a digit, and reads as a code. */
const PART_NO = /(?:^|\s|\(|（|#)((?=[A-Z0-9-]*\d)(?:[A-Z0-9]{2,}(?:-[A-Z0-9]+)+|[A-Z0-9]{8,}))\s*[)）]?$/i;

export const MAX_PARTS = 20;

export function parsePart(text: string): GenuinePart | null {
  const value = text.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!value) return null;
  const code = PART_NO.exec(value);
  const name = (code ? value.slice(0, code.index) : value).replace(/[\s(（#:：]+$/, "").trim();
  if (!name) return code ? { name: code[1].toUpperCase() } : null;
  return code ? { name: name.slice(0, 60), partNo: code[1].toUpperCase() } : { name: name.slice(0, 60) };
}

export function parseManual(text: string): ManualRef | null {
  const url = /https:\/\/\S+/.exec(text)?.[0];
  const title = text.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").replace(/[，,、｜\s]+$/, "").trim().slice(0, 120);
  if (!title) return null;
  return url && URL.canParse(url) ? { title, url: url.slice(0, 500) } : { title };
}

/** Splits labelled lines out of a note. `text` is what is left for the article. */
export function readNoteFields(note: string): { text: string; genuineParts: GenuinePart[]; manualRef: ManualRef | null } {
  const genuineParts: GenuinePart[] = [];
  let manualRef: ManualRef | null = null;
  const rest: string[] = [];
  // A label may follow a full stop on the same line, as it does when dictated.
  for (const line of note.split(/\r?\n|(?<=[。；;])\s*(?=(?:使用)?(?:原廠零件|正廠零件|原廠料件|依手冊|依原廠手冊|原廠手冊|手冊依據|參考手冊)\s*[:：])/)) {
    const value = line.trim();
    const parts = PARTS.exec(value);
    const manual = MANUAL.exec(value);
    if (parts) {
      for (const p of parts[1].replace(/。$/, "").split(/[、，,；;]/).map(parsePart)) if (p) genuineParts.push(p);
    } else if (manual) manualRef = parseManual(manual[1].replace(/。$/, "")) ?? manualRef;
    else if (value) rest.push(line);
  }
  return { text: rest.join("\n"), genuineParts: genuineParts.slice(0, MAX_PARTS), manualRef };
}

export function mergeParts(have: GenuinePart[], more: GenuinePart[]): GenuinePart[] {
  const out = [...have];
  for (const p of more) {
    const at = out.findIndex((x) => x.name === p.name);
    if (at < 0) out.push(p);
    else if (p.partNo) out[at] = p;
  }
  return out.slice(0, MAX_PARTS);
}

/** Console input, or anything else that did not come from the parser. */
export function cleanParts(value: unknown): GenuinePart[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value
    .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === "object")
    .map((p) => ({ name: String(p.name ?? "").trim().slice(0, 60), partNo: String(p.partNo ?? "").trim().slice(0, 40) }))
    .filter((p) => p.name)
    .map((p) => (p.partNo ? p : { name: p.name }))
    .slice(0, MAX_PARTS);
}

export function cleanManual(value: unknown): ManualRef | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== "object") return null;
  const { title, url } = value as Record<string, unknown>;
  const name = String(title ?? "").trim().slice(0, 120);
  if (!name) return null;
  const link = String(url ?? "").trim();
  return URL.canParse(link) && new URL(link).protocol === "https:" ? { title: name, url: link.slice(0, 500) } : { title: name };
}
