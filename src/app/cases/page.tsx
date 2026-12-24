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
        <h1>店裡修過的車</h1>
        <p>照片是施工時用手機拍的，照順序放。點照片可以看整台車的過程。</p>
      </section>
      <CasesGallery key={work} initial={work} />
    </>
  );
}
