import type { Metadata } from "next";
import { siteUrl } from "@/lib/line/client";
import { MarketingAdmin } from "./MarketingAdmin";

export const metadata: Metadata = {
  title: "評論與免費流量",
  robots: { index: false, follow: false },
};

export default function MarketingAdminPage() {
  return <MarketingAdmin baseUrl={siteUrl()} />;
}
