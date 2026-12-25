import Link from "next/link";
import { notFound } from "next/navigation";
import { paired } from "@/lib/languages";
import { guides } from "../entries";
import "../../english.css";

const advice: Record<string, string[]> = {
  "tianmu-exhaust-inspection": [
    "Bring the registration and check the plate details against the notice. Let the shop know if the scooter has been parked for months.",
    "Ask for the result slip and any retest instructions. Selling? A transfer inspection is a separate visit to the motor vehicles office.",
  ],
  "cygnus-maintenance-tianmu": [
    "Check the model code on the registration. Mention any aftermarket clutch or transmission parts.",
    "Describe when you feel vibration, such as pulling away or cruising. Ask for findings on the belt and rollers before approving parts.",
  ],
  "duke-jetsl-commuter-care": [
    "Bring the mileage at the last oil and belt service. Tell us if you carry a passenger or make frequent short trips.",
    "Ask which items are due by the manual and which recommendations come from wear found today.",
  ],
  "kymco-gp-many-care": [
    "Photograph the model label without personal details. Mention starting problems and whether the scooter sits outside.",
    "Have the shop confirm the exact engine version before ordering filters. Ask for the next mileage and date on your receipt.",
  ],
  "suzuki-sui-saluto-care": [
    "Bring the registration model code and tyre sizes from the sidewalls. Similar names can refer to different parts.",
    "Ask about stock and lead time before leaving your scooter. Request an itemised estimate for parts and labour.",
  ],
  "vespa-classic-repair-taipei": [
    "Tell us how long it has been stored and which components are original. Bring photos of the frame, paint and any earlier repairs.",
    "Agree on what to preserve before disassembly. Ask for separate estimates for mechanical work, bodywork and paint.",
  ],
  "tianmu-scooter-wont-start": [
    "Tell us whether the starter clicks, turns or stays silent and whether this followed rain or a long period parked.",
    "Share a nearby landmark when calling. Ask whether collection is available and confirm the transport fee before arranging it.",
  ],
  "10000km-major-service-guide": [
    "Collect receipts for the belt, filters and spark plug. A 10,000 km reading alone does not tell us which parts are worn.",
    "Ask to compare the manual with the inspection findings. Separate immediate work from items that can wait for your next visit.",
  ],
};
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const guide = guides.find((g) => g[0] === slug);
  return guide
    ? {
        title: { absolute: guide[1] + " | Haofada Tianmu" },
        description: guide[2],
        alternates: paired("/guide/" + slug, true),
      }
    : {};
}
export default async function Page({ params }: Props) {
  const { slug } = await params;
  const guide = guides.find((g) => g[0] === slug);
  if (!guide) notFound();
  return (
    <article lang="en" className="english enamel en-details">
      <div className="container">
        <Link className="text-link" href="/en/guide">
          ← Rider guides
        </Link>
        <h1>{guide[1]}</h1>
        <ol className="en-guide-steps">
          {[guide[2], ...advice[slug]].map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p lang="zh-Hant">請先幫我檢查，列出需要更換的零件、工資和總價，等我確認再施工。謝謝！</p>
        <p>Show this to ask for a parts and labour quote before work begins.</p>
        <div className="button-row">
          <Link className="button button-call" href="/en/booking">
            Plan a visit
          </Link>
          <Link className="text-link" href={"/guide/" + slug}>
            Original guide in Chinese →
          </Link>
        </div>
      </div>
    </article>
  );
}
