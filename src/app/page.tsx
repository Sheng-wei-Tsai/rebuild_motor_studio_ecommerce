import { cases } from "@/lib/cases-data";
import { brands, testimonials, usedBikes } from "@/lib/data";
import { HeroParallax } from "@/components/home/HeroParallax";
import { MeetTheMaker } from "@/components/home/MeetTheMaker";
import {
  CraftJourneyPinned,
  type CraftCaption,
} from "@/components/home/CraftJourneyPinned";
import { EvidenceGrid } from "@/components/home/EvidenceGrid";
import { TrustWall } from "@/components/home/TrustWall";
import { CatalogStrip } from "@/components/home/CatalogStrip";
import { ClosingCTA } from "@/components/home/ClosingCTA";

const FEATURED_CASE_IDS = [
  "carburetor-maintenance",
  "valve-replacement",
  "gsr-frame-restoration",
  "honda-ct125-brake-fluid",
] as const;

const CARBURETOR_CAPTIONS: CraftCaption[] = [
  { tc: "拆解", en: "Take it apart" },
  { tc: "油道清查", en: "Trace the fuel lines" },
  { tc: "浮筒室", en: "Float chamber" },
  { tc: "積碳清除", en: "Clear the carbon" },
  { tc: "超音波清洗", en: "Ultrasonic bath" },
  { tc: "油嘴更換", en: "New jets" },
  { tc: "浮筒針更換", en: "New float needle" },
  { tc: "混合比調整", en: "Tune the mixture" },
  { tc: "怠速測試", en: "Listen for idle" },
];

export default function HomePage() {
  const carburetorCase = cases.find((c) => c.id === "carburetor-maintenance");
  const featuredCases = FEATURED_CASE_IDS.map((id) =>
    cases.find((c) => c.id === id),
  ).filter((c): c is NonNullable<typeof c> => c !== undefined);

  return (
    <>
      <HeroParallax />
      <MeetTheMaker />
      {carburetorCase ? (
        <CraftJourneyPinned
          frames={carburetorCase.images}
          captions={CARBURETOR_CAPTIONS}
          eyebrow="Fig.II · A carburetor brought back"
          titleTc={"一具閒置五年的化油器，\n我一個一個零件來。"}
          titleEn="A carburetor that sat for five years. One part at a time."
          intro="客人說車庫裡的老車五年沒動，發不起來。我把化油器全拆下來，每個油道、每顆零件，都過手一次。"
        />
      ) : null}
      <EvidenceGrid cases={featuredCases} />
      <TrustWall testimonials={testimonials} />
      <CatalogStrip brands={brands} usedBikes={usedBikes} />
      <ClosingCTA />
    </>
  );
}
