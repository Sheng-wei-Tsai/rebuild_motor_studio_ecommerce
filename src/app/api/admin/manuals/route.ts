import { fail, json } from "@/lib/booking/http";
import { checkAdmin, writeAllowed } from "@/lib/journal/admin-auth";
import { library } from "@/lib/manuals/library";
import { getManualStore, type ManualStore } from "@/lib/manuals/store";
import type { ShopManual, SourceState } from "@/lib/manuals/types";

const MAX_BODY = 4096;

// The scheduled check's fingerprints stay on the server; everything else is shown.
const shown = {
  ...library,
  sources: library.sources.map(({ id, brand, kind, title, publisher, url, edition, language, access, lastChecked, check }) => ({
    id, brand, kind, title, publisher, url, edition, language, access, lastChecked, check: { mode: check.mode, why: check.why },
  })),
};

function gate(request: Request) {
  const auth = checkAdmin(request);
  if (auth.ok) return auth;
  return fail(auth.status === 503 ? "admin_not_configured" : "unauthorized", auth.status, { mode: auth.mode });
}

/** The library must open even when the database is down: only the shop's own notes go missing. */
async function shopSide(store: ManualStore | null) {
  if (!store) return { storage: false, shop: [], states: [] };
  try {
    const [shop, states] = await Promise.all([store.shopManuals(), store.states()]);
    return {
      storage: true,
      shop,
      states: states.map(({ id, result, checkedAt, changedAt, confirmedAt, confirmedBy, outcome, note }) => ({ id, result, checkedAt, changedAt, confirmedAt, confirmedBy, outcome, note })),
    };
  } catch {
    console.error("manual library storage unavailable");
    return { storage: false, shop: [], states: [] };
  }
}

export type ManualsData = typeof shown & {
  mode: string;
  storage: boolean;
  shop: ShopManual[];
  states: Omit<SourceState, "seen" | "accepted" | "acceptedAt">[];
};

export async function GET(request: Request) {
  const auth = gate(request);
  if (auth instanceof Response) return auth;
  return json({ ok: true, mode: auth.mode, ...shown, ...(await shopSide(getManualStore())) } satisfies ManualsData & { ok: true });
}

export async function POST(request: Request) {
  const auth = gate(request);
  if (auth instanceof Response) return auth;
  if (!writeAllowed(request, auth)) return fail("forbidden", 403);
  const raw = await request.text().catch(() => "");
  if (!raw || raw.length > MAX_BODY) return fail("bad_request", 400);
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail("bad_request", 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return fail("bad_request", 400);
  }
  const store = getManualStore();
  if (!store) return fail("not_configured", 503);

  const str = (key: string, max: number) => {
    const value = body[key];
    if (value === undefined || value === "") return "";
    // One line only: control characters would break a copied reference.
    return typeof value === "string" && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value) ? value.trim() : null;
  };

  try {
    if (body.action === "add") {
      const brand = library.brands.find((b) => b.id === body.brand)?.id;
      const [model, title, edition, location, link, addedBy] = [str("model", 80), str("title", 120), str("edition", 60), str("location", 120), str("link", 500), str("by", 40)];
      if (!brand || model === null || !title || edition === null || location === null || link === null || !addedBy) return fail("invalid", 422);
      if (!location && !link) return fail("no_place", 422);
      if (link && !(link.startsWith("https://") && URL.canParse(link))) return fail("bad_link", 422);
      return json({ ok: true, manual: await store.addShopManual({ brand, model, title, edition, location, link, addedBy }) });
    }
    if (body.action === "remove") {
      if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/.test(body.id)) return fail("invalid", 422);
      return (await store.removeShopManual(body.id)) ? json({ ok: true }) : fail("not_found", 404);
    }
    if (body.action === "confirm") {
      const source = library.sources.find((s) => s.id === body.source);
      const [by, note] = [str("by", 40), str("note", 300)];
      const outcome = body.outcome === "still_valid" || body.outcome === "needs_update" ? body.outcome : null;
      const changedAt = typeof body.changedAt === "string" && !Number.isNaN(Date.parse(body.changedAt)) ? body.changedAt : null;
      if (!source || !by || note === null || !outcome || !changedAt) return fail("invalid", 422);
      const result = await store.confirm({ id: source.id, changedAt, by, outcome, note });
      return result === "ok" ? json({ ok: true }) : fail(result, result === "stale" ? 409 : 404);
    }
  } catch {
    console.error("manual library write failed");
    return fail("unavailable", 502);
  }
  return fail("bad_request", 400);
}
