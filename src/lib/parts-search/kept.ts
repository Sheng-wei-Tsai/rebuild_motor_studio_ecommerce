import type { QuoteCatalog } from "@/app/api/admin/quote/route";

// The catalogue is kept in the browser under its content hash, so a second visit downloads nothing.
// It is only used after the server has said, now, that the person is signed in and the hash is
// current. A 401 deletes it, and so does any owner page that shows the sign-in. The browser's own HTTP cache is not used: a page cannot
// empty that, and Chrome keeps the old copy even after a 401.

const SHELF = "hfd-parts";
const ADDRESS = "/api/admin/quote";

/** Cache Storage is missing in some private windows: then everything still works, without the copy. */
const shelf = async () => {
  try {
    return await caches.open(SHELF);
  } catch {
    return null;
  }
};
export const forgetCatalog = () => (typeof caches === "undefined" ? Promise.resolve(false) : caches.delete(SHELF).catch(() => false));

/** `closed`: nobody is signed in here, or the desk is switched off. Not when its database gives no answer. */
export type Answer = { state: "ok" | "closed" | "failed"; tag: string | null; read: () => Promise<QuoteCatalog> };

export async function askCatalog(): Promise<Answer> {
  const own = await shelf();
  const old = await own?.match(ADDRESS).catch(() => undefined);
  const known = old?.headers.get("etag");
  const res = await fetch(ADDRESS, { cache: "no-store", headers: known ? { "if-none-match": known } : {} });
  if (res.status === 304 && old) return { state: "ok", tag: known!, read: () => old.json() };
  const tag = res.headers.get("etag"), read = () => res.json();
  if (res.ok) {
    await own?.put(ADDRESS, res.clone()).catch(() => {}); // replaces the old one
    return { state: "ok", tag, read };
  }
  const closed = res.status === 401 || (res.status === 503 && (await res.json().catch(() => null))?.error !== "storage");
  if (closed) await forgetCatalog();
  return { state: closed ? "closed" : "failed", tag, read };
}
