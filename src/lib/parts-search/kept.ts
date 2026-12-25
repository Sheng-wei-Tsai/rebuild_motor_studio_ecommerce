import type { QuoteCatalog } from "@/app/api/admin/quote/route";

// The catalogue is kept in the browser under its content hash, so a second visit downloads nothing.
// It is only used after the server has said, now, that the person is signed in and the hash is
// current. Signed out, it is deleted. The browser's own HTTP cache is not used: a page cannot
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

export type Answer = { status: number; tag: string | null; read: () => Promise<QuoteCatalog> };

export async function askCatalog(): Promise<Answer> {
  const own = await shelf();
  const old = await own?.match(ADDRESS).catch(() => undefined);
  const known = old?.headers.get("etag");
  const res = await fetch(ADDRESS, { cache: "no-store", headers: known ? { "if-none-match": known } : {} });
  if (res.status === 304 && old) return { status: 200, tag: known!, read: () => old.json() };
  if (res.ok) await own?.put(ADDRESS, res.clone()).catch(() => {}); // replaces the old one
  else if (res.status === 401 || res.status === 503) await forgetCatalog();
  return { status: res.status, tag: res.headers.get("etag"), read: () => res.json() };
}
