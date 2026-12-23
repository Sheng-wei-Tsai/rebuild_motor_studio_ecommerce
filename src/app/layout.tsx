import type { Metadata } from "next";
import "./globals.css";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { LineWidget } from "@/components/LineWidget";
import { CaptureChannel } from "@/components/marketing/TrackedLink";
import { shopInfo } from "@/lib/data";
import { buildLocalBusinessSchema } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "好發達車業 | 天母機車行 | 機車維修 · 保養 · 驗排氣",
    template: "%s | 好發達車業",
  },
  description: "天母在地機車維修、保養、排氣定檢、二手車與老偉士專修。",
  openGraph: {
    title: "好發達車業 | Haofada Motor Studio",
    description: shopInfo.taglineCn,
    images: ["/assets/original-logo.png"],
    locale: "zh_TW",
    type: "website",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const schema = buildLocalBusinessSchema();

  return (
    <html lang="zh-Hant" data-scroll-behavior="smooth">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
        <Header />
        <main className="site-main">{children}</main>
        <Footer />
        <LineWidget />
        <CaptureChannel />
      </body>
    </html>
  );
}
