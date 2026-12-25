import { readdirSync } from "node:fs";
import { deskAddress } from "./src/lib/admin/address.mjs";
import { headersForAll, photoOrigin, publicPolicy } from "./src/lib/csp.mjs";

// The shop's own photos (journal and bikes) come from its Supabase storage.
const storage = URL.parse(process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {},
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: headersForAll },
      // src/proxy.ts gives the owner's pages and /post a stricter one.
      { source: "/((?!admin(?:/|$)|post(?:/|$)).*)", headers: [{ key: "Content-Security-Policy", value: publicPolicy(photoOrigin(process.env)) }] },
    ];
  },
  // The desk's host shows the desk and nothing else: public pages allow inline scripts, and
  // must not run beside it. Here and not in src/proxy.ts, so public pages stay in the cache.
  // /api stays: Vercel's schedule may call it on any host, and does not follow a redirect.
  async redirects() {
    const desk = deskAddress(process.env);
    if (!desk?.site) return [];
    const has = [{ type: "host", value: desk.rpId.replaceAll(".", "\\.") }];
    // Pictures and other files, by folder: /cases is a page, /cases/x.webp is a file.
    const files = readdirSync("public", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `${d.name}/`);
    return [
      { source: "/", has, destination: `${desk.site}/`, permanent: false },
      { source: `/:path((?!(?:admin|post|api|_next)(?:/|$)|${files.join("|")}).*)`, has, destination: `${desk.site}/:path`, permanent: false },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "webike-tw.azureedge.net",
      },
      ...(storage ? [{ protocol: storage.protocol.slice(0, -1), hostname: storage.hostname, port: storage.port, pathname: "/storage/v1/object/public/journal-photos/**" }] : []),
    ],
  },
};

export default nextConfig;
