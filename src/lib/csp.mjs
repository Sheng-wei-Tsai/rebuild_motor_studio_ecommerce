// What a page may load and run. Used by next.config.mjs for the public pages and
// by src/proxy.ts for the owner's pages. Reasons and limits: docs/security.md.

const dev = process.env.NODE_ENV === "development";

/** @param {string} script what `script-src` allows @param {string} style @param {string} photos where pictures may come from besides this site */
const policy = (script, style, photos) =>
  [
    "default-src 'self'",
    // wasm: the decoder for the 3D models. eval: React's development build only.
    `script-src ${script} 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    `style-src ${style}`,
    // React writes style="" attributes. They cannot run anything.
    "style-src-attr 'unsafe-inline'",
    // Named hosts only: with a wildcard, the name itself can carry data out.
    `img-src 'self' data: blob:${photos ? ` ${photos}` : ""}`,
    "font-src 'self'",
    `connect-src 'self' blob:${dev ? " ws:" : ""}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
  ].join("; ");

/** The pictures of people who wrote a Google review, on the public pages only. */
export const REVIEW_PICTURES = "https://lh3.googleusercontent.com";

/**
 * Public pages are built once and served from the cache, so their inline scripts
 * (Next's own page data) cannot carry a value that changes per visit.
 * @param {string} [photos] the storage address of the shop's own photos
 */
export const publicPolicy = (photos = "") => policy("'self' 'unsafe-inline'", "'self' 'unsafe-inline'", `${REVIEW_PICTURES} ${photos}`.trim());

/**
 * The owner's pages: inline scripts need this visit's nonce, script files must be
 * our own. Without 'strict-dynamic' on purpose: it would also run any script
 * element that running code is tricked into making, and nothing here needs it.
 * @param {string} nonce @param {string} [photos]
 */
export const ownerPolicy = (nonce, photos = "") => policy(`'self' 'nonce-${nonce}'`, dev ? "'self' 'unsafe-inline'" : `'self' 'nonce-${nonce}'`, photos);

/**
 * What is left on the desk's host beside its pages: files, and "not found" for an unknown
 * /api, /_next or picture address. No inline scripts, since nobody can give them a nonce.
 * @param {string} [photos]
 */
export const deskPolicy = (photos = "") => policy("'self'", "'self' 'unsafe-inline'", photos);

/** A window another site opened, or that opened another site, gets no hold on the desk's. */
export const OWN_WINDOW = { key: "Cross-Origin-Opener-Policy", value: "same-origin" };

/** @param {Record<string, string | undefined>} env */
export const photoOrigin = (env) => URL.parse(env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? "")?.origin ?? "";

export const headersForAll = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The parts scanner needs the camera, sign-in needs passkeys, and only on our own pages.
  { key: "Permissions-Policy", value: "camera=(self), publickey-credentials-get=(self), publickey-credentials-create=(self), geolocation=(), microphone=(), payment=(), usb=(), display-capture=()" },
];
