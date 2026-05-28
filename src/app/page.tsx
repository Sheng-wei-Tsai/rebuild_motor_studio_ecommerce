import { cases } from "@/lib/cases-data";
import { brands, testimonials, usedBikes } from "@/lib/data";
import { HeroParallax } from "@/components/home/HeroParallax";
import { CraftJourneyPinned } from "@/components/home/CraftJourneyPinned";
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

export default function HomePage() {
  const vespaCase = cases.find((c) => c.id === "vespa-gts300-major-service");
  const featuredCases = FEATURED_CASE_IDS.map((id) =>
    cases.find((c) => c.id === id),
  ).filter((c): c is NonNullable<typeof c> => c !== undefined);

  return (
    <>
      <HeroParallax />
      {vespaCase ? <CraftJourneyPinned frames={vespaCase.images} /> : null}
      <EvidenceGrid cases={featuredCases} />
      <TrustWall testimonials={testimonials} />
      <CatalogStrip brands={brands} usedBikes={usedBikes} />
      <ClosingCTA />
    </>
  );
}
