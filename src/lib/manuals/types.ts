// Technician service library: official links plus single sourced facts.
// See docs/service-manuals.md for the rules behind these shapes.

export type BrandId = "sym" | "kymco" | "yamaha" | "suzuki" | "honda" | "vespa" | "gogoro";
export type Access = "public" | "purchase" | "dealer";
export type JobId = "oil" | "gear" | "plug" | "tyre" | "belt" | "coolant" | "brake" | "valve" | "air" | "battery" | "chassis" | "diag";

export type Fingerprint = { etag: string | null; lastModified: string | null; length: number | null; sha256: string | null };

/** How the scheduled check looks at a source.
 *  file: the document itself. links / text: only the parts of a page that match `watch`.
 *  none: a person opens it (`why` says the reason). */
export type SourceCheck = { mode: "file"; why?: string } | { mode: "none"; why?: string } | { mode: "links" | "text"; watch: string; why?: string };

export type Source = {
  id: string;
  brand: BrandId | "gov";
  kind: "owner" | "maintenance" | "obd" | "portal" | "recall" | "bulletin" | "law";
  title: string;
  publisher: string;
  url: string;
  edition: string | null;
  language: "zh-TW" | "en";
  access: Access;
  lastChecked: string;
  check: SourceCheck;
  baseline: Fingerprint;
};

export type ModelRange = { model: string; codes: string[]; years: string };

export type Model = { id: string; brand: BrandId; name: string; codes: string[]; aliases: string[]; docs: string[] };

export type Fact = {
  id: string;
  model: string;
  job: JobId;
  label: string;
  value: string;
  cond: string | null;
  source: string;
  /** Page of the PDF file, counted from 1. */
  page: number;
  section: string;
  range: ModelRange;
  checkedOn: string;
  /** eye: the page is a picture or its text is unreadable to software. */
  readBy: "text" | "eye";
  /** Brakes, tyres and tightening torque. */
  safety: boolean;
  note?: string;
};

/** The official documents disagree with each other, so no value is shown as the answer. */
export type Conflict = {
  model: string;
  job: JobId;
  label: string;
  cond: string | null;
  range: ModelRange;
  checkedOn: string;
  safety: boolean;
  readings: { value: string; source: string; page: number }[];
};

/** `at` maps a model id to the page of that model's own OBD document. */
export type FaultCode = { code: string; part: string; fault: string; checkedOn: string; at: Record<string, number> };

export type Brand = {
  id: BrandId;
  name: string;
  nameCn: string;
  phone?: string;
  diagnostic: { tool: string; toolKnown: boolean; does: string; who: string; apply: string; evidence: { source: string; page?: number; label: string }[] };
  restricted: string;
  recall: string[];
  portals: string[];
};

export type Library = { brands: Brand[]; models: Model[]; sources: Source[]; facts: Fact[]; conflicts: Conflict[]; faults: FaultCode[] };

/** A licensed manual the shop owns. `link` is private: it is never copied into a reference. */
export type ShopManual = {
  id: string;
  brand: BrandId;
  model: string;
  title: string;
  edition: string;
  location: string;
  link: string;
  addedBy: string;
  addedAt: string;
};

export type CheckResult = "ok" | "changed" | "missing" | "unreachable" | "blocked";
export type Outcome = "still_valid" | "needs_update";

export type SourceState = {
  id: string;
  result: CheckResult;
  checkedAt: string;
  seen: Fingerprint | null;
  accepted: Fingerprint | null;
  acceptedAt: string | null;
  /** Set while a change waits for a technician. Only a named confirmation clears it. */
  changedAt: string | null;
  confirmedAt: string | null;
  confirmedBy: string | null;
  outcome: Outcome | null;
  note: string | null;
};
