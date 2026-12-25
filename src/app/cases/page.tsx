import { paired } from "@/lib/languages";
import type { Metadata } from "next";
import { CasesGallery } from "@/components/CasesGallery";
import { JobRatchet } from "@/components/JobRatchet";
import { LetteredHeading } from "@/components/Lettering";
import { cases } from "@/lib/cases-data";
import "./cases.css";

export const metadata: Metadata = {
  alternates: paired("/cases"),
  title: "服務案例",
  description:
    "好發達車業真實維修案例紀錄：煞車油更換、車架修復、偉士牌大保養、化油器清洗、汽門更換等，以工序照片呈現每一次用心的作業。",
};

const lead = cases.find((c) => c.id === "vespa-gts300-major-service")!;

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ work?: string }> }) {
  const { work } = await searchParams;
  return (
    <>
      <section className="lacquer cases-lead">
        <div className="container">
          <div className="cases-head">
            <LetteredHeading id="cases" text="施工案例" />
            <div>
              <h2>{lead.title}</h2>
              <p>{lead.description}</p>
            </div>
          </div>
          <JobRatchet c={lead} />
        </div>
      </section>
      <CasesGallery key={work} initial={work} lead={lead.id} />
    </>
  );
}
