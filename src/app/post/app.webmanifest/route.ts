/** Only the phone page installs as an app; the public site does not. */
export function GET() {
  const icon = (src: string, size: number, purpose: string) => ({ src: `/post/${src}`, sizes: `${size}x${size}`, type: "image/png", purpose });
  return Response.json(
    {
      id: "/post", name: "好發達發文", short_name: "發文", description: "維修日誌、二手車、新車，從手機發到官網。",
      start_url: "/post", scope: "/post", display: "standalone", background_color: "#f4f2ec", theme_color: "#0d0e10", lang: "zh-Hant",
      icons: [icon("icon-192.png", 192, "any"), icon("icon-512.png", 512, "any"), icon("icon-maskable.png", 512, "maskable")],
    },
    { headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" } },
  );
}
