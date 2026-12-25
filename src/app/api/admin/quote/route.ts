import { createHash } from "node:crypto";
import { forAdmin } from "@/lib/journal/admin-http";
import { readPack } from "@/lib/parts-search/file";
import type { Pack } from "@/lib/parts-search/pack";

export type QuoteCatalog = { ok: true; mode: string; catalog: Pack };

// The file only changes with a deploy, so each sign-in mode's answer is made once.
const answers = new Map<string, Promise<{ body: string; etag: string }>>();
function answer(mode: string) {
  let made = answers.get(mode);
  if (!made) {
    made = readPack().then((catalog) => {
      const body = JSON.stringify({ ok: true, mode, catalog } satisfies QuoteCatalog);
      return { body, etag: `"${createHash("sha256").update(body).digest("base64url").slice(0, 22)}"` };
    });
    made.catch(() => answers.delete(mode));
    answers.set(mode, made);
  }
  return made;
}

/**
 * The whole factory catalogue for the quote page. The browser keeps it under its content hash, but
 * has to ask here every time (no-cache): signed in and unchanged is an empty 304, signed out is a 401.
 * There is no way to send a quote here: it stays in the shop's own browser.
 */
export async function GET(request: Request) {
  try {
    let found = { body: "", etag: "" };
    const guard = await forAdmin(request, async (mode) => {
      found = await answer(mode);
      return null;
    });
    if (!guard.ok) return guard;
    const headers = new Headers(guard.headers);
    headers.delete("content-length");
    headers.set("cache-control", "private, no-cache");
    headers.set("etag", found.etag);
    // A proxy that compresses the answer may mark the hash as weak (W/).
    const known = (request.headers.get("if-none-match") ?? "").split(",").some((tag) => tag.trim().replace(/^W\//, "") === found.etag);
    if (known) headers.delete("content-type");
    return known ? new Response(null, { status: 304, headers }) : new Response(found.body, { headers });
  } catch {
    console.error("quote catalogue unavailable");
    return Response.json({ ok: false, error: "unavailable" }, { status: 502, headers: { "cache-control": "private, no-store" } });
  }
}
