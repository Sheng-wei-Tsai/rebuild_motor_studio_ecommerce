import { Trade, type Search } from "../../trade/Trade";
export const metadata = {
  title: { absolute: "Buying or selling a scooter in Taiwan | Haofada Tianmu" },
  description:
    "Check ARC paperwork, transfer inspections and costs. Show a Chinese enquiry to a scooter mechanic in Taipei.",
  alternates: { canonical: "/en/trade", languages: { en: "/en/trade", "zh-Hant": "/trade" } },
};
export default function Page({ searchParams }: { searchParams: Search }) {
  return <Trade en searchParams={searchParams} />;
}
