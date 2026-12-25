// The desk has a host of its own: /admin, /post and their APIs answer only there, and
// the public pages only on the public site. A script smuggled into a public page is then
// on another origin: it cannot read the desk, press its buttons or use its cookies.
//
//   ADMIN_ORIGIN  the desk's address, e.g. https://desk.shop.example
//   ADMIN_RP_ID   the same host, without https://. Passkeys belong to it. Written down
//                 twice on purpose: a typing mistake in one closes the desk.
//
// Read by next.config.mjs (public pages on the desk's host), src/proxy.ts (the desk's
// pages on another host) and src/lib/admin/config.ts (the APIs).

const isLocal = (/** @type {string} */ hostname) => hostname === "localhost" || hostname.endsWith(".localhost");

/**
 * Null when the settings are missing or wrong, and in production also when the public
 * site has no address or shares the desk's host: the desk then stays closed.
 * @param {Record<string, string | undefined>} env
 */
export function deskAddress(env) {
  const typed = env.ADMIN_ORIGIN?.trim() ?? "";
  const desk = URL.parse(typed);
  if (!desk || desk.origin !== typed || desk.hostname !== env.ADMIN_RP_ID?.trim()) return null;
  if (desk.protocol !== "https:" && !isLocal(desk.hostname)) return null;
  const site = URL.parse(env.NEXT_PUBLIC_SITE_URL?.trim() ?? "");
  // By name, not port: browsers send a cookie to every port of a host.
  const apart = site !== null && site.hostname !== desk.hostname;
  if (process.env.NODE_ENV === "production" && !apart) return null;
  return { rpId: desk.hostname, origin: desk.origin, host: desk.host, site: apart ? site.origin : null };
}
