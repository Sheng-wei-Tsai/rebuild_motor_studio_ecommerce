import { createHash } from "node:crypto";
import { adminJson, forAdmin } from "@/lib/journal/admin-http";
import { readPack } from "@/lib/parts-search/file";
import type { Pack } from "@/lib/parts-search/pack";

export type QuoteCatalog = { ok: true; catalog: Pack };

// The file only changes with a deploy, so the answer is made once.
let made: Promise<{ body: string; etag: string }> | null = null;
function answer() {
  made ??= readPack().then((catalog) => {
    const body = JSON.stringify({ ok: true, catalog } satisfies QuoteCatalog);
    return { body, etag: `"${createHash("sha256").update(body).digest("base64url").slice(0, 22)}"` };
  });
  made.catch(() => { made = null; });
  return made;
}

/**
 * The whole factory catalogue for the quote page. The page keeps it under its content hash and asks
 * here every time: signed in and unchanged is an empty 304, signed out is a 401. See parts-search/kept.ts.
 * There is no way to send a quote here: it stays in the shop's own browser.
 */
export async function GET(request: Request) {
  return forAdmin(request, async () => {
    try {
      const { body, etag } = await answer();
      const headers = { "cache-control": "private, no-store", etag };
      // A proxy that compresses the answer may mark the hash as weak (W/).
      const known = (request.headers.get("if-none-match") ?? "").split(",").some((tag) => tag.trim().replace(/^W\//, "") === etag);
      return known ? new Response(null, { status: 304, headers }) : new Response(body, { headers: { ...headers, "content-type": "application/json" } });
    } catch {
      console.error("quote catalogue unavailable");
      return adminJson({ ok: false, error: "unavailable" }, 502);
    }
  });
}
