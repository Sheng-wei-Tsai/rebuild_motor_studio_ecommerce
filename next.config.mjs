/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {},
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "webike-tw.azureedge.net",
      },
    ],
  },
};

export default nextConfig;
