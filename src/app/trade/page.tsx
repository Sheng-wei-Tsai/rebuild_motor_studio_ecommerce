import { Trade, type Search } from "./Trade";
export const metadata = {
  title: "在台灣買賣機車｜過戶與看車清單",
  alternates: { canonical: "/trade", languages: { en: "/en/trade", "zh-Hant": "/trade" } },
};
export default function Page({ searchParams }: { searchParams: Search }) {
  return <Trade en={false} searchParams={searchParams} />;
}
