import type { Metadata } from "next";
import { CasesGallery } from "@/components/CasesGallery";
import "./cases.css";

export const metadata: Metadata = {
  title: "服務案例",
  description:
    "好發達車業真實維修案例紀錄：煞車油更換、車架修復、偉士牌大保養、化油器清洗、汽門更換等，以工序照片呈現每一次用心的作業。",
};

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ work?: string }> }) {
  const { work } = await searchParams;
  return (
    <>
      <section className="container page-head">
        <h1>施工案例</h1>
        <p>依施工順序記錄的實際維修過程。點選照片可查看完整紀錄。</p>
      </section>
      <CasesGallery key={work} initial={work} />
    </>
  );
}
