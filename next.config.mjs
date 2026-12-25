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
