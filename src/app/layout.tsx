import type { Metadata } from "next";
import { Barlow_Condensed, WDXL_Lubrifont_TC } from "next/font/google";
import "./globals.css";
import "./workspace.css";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { HelpWidget } from "@/components/HelpWidget";
import { CaptureChannel } from "@/components/marketing/TrackedLink";
import { shopInfo } from "@/lib/data";
import { buildLocalBusinessSchema } from "@/lib/seo";

// 滑油字, a Taiwanese signwriter's hand: close to the letters on the shop's own sign.
// Headings, labels and figures only: body text uses the reader's own Chinese font.
// Its many small files load on demand.
const heading = WDXL_Lubrifont_TC({ weight: "400", subsets: ["latin"], preload: false, adjustFontFallback: false, variable: "--font-heading" });
// Its 7 reads as a 1, which would send callers to the wrong number. Figures and Latin letters come from here instead.
const figures = Barlow_Condensed({ weight: "600", subsets: ["latin"], variable: "--font-figures" });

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
    <html lang="zh-Hant" className={`${heading.variable} ${figures.variable}`} data-scroll-behavior="smooth">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
        />
        <Header />
        <main className="site-main">{children}</main>
        <HelpWidget />
        <Footer />
        <CaptureChannel />
      </body>
    </html>
  );
}
