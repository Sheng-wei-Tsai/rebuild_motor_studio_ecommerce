import type { Metadata } from "next";
import { CasesGallery } from "@/components/CasesGallery";

export const metadata: Metadata = {
  title: "服務案例",
  description:
    "好發達車業真實維修案例紀錄：煞車油更換、車架修復、偉士牌大保養、化油器清洗、汽門更換等，以工序照片呈現每一次用心的作業。",
};

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ work?: string }> }) {
  const { work } = await searchParams;
  return (
    <>
      <section
        className="section"
        style={{ background: "var(--ink)", color: "var(--cream)" }}
      >
        <div className="container">
          <div className="eyebrow" style={{ color: "var(--brass)" }}>
            Service Cases · 服務案例
          </div>
          <h1
            className="display"
            style={{
              fontSize: "clamp(3rem, 7vw, 5rem)",
              margin: "0.5rem 0 1rem",
              color: "var(--cream)",
            }}
          >
            每一台車的故事
          </h1>
          <p
            className="lead"
            style={{ color: "var(--gray-line)", maxWidth: "52ch" }}
          >
            用工序照片記錄每次修繕。不只是保養，是對每一台車的責任。
          </p>
        </div>
      </section>
      <CasesGallery key={work} initial={work} />
    </>
  );
}
