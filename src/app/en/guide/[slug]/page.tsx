import Link from "next/link";
import { notFound } from "next/navigation";
import { paired } from "@/lib/languages";
import { shopInfo } from "@/lib/data";
import { getGuide } from "@/lib/guides";
import { directionsUrl } from "@/lib/hours";
import { shopPhotos } from "@/lib/photos";
import { ShopPhoto } from "@/components/Photos";
import { HoursTable } from "@/components/HoursTable";
import { TrackView, TrackedLink } from "@/components/marketing/TrackedLink";
import { guides, visits } from "../entries";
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
  const visit = visits[slug];
  if (!guides.some(([key]) => key === slug) || !visit) notFound();
  const title = visit.title + " | Haofada";
  const alternates = paired("/guide/" + slug, true);
  return {
    title: { absolute: title },
    description: visit.intro,
    alternates,
    openGraph: {
      title,
      description: visit.intro,
      url: alternates.canonical,
      locale: "en_US",
      images: [shopPhotos[visit.photo].src],
    },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const guide = guides.find(([key]) => key === slug);
  const visit = visits[slug];
  const original = getGuide(slug);
  if (!guide || !visit || !original) notFound();
  const phoneFirst = original.serviceId === "roadside";
  return (
    <article lang="en" className="english en-guide enamel">
      <TrackView event="guide_view" />
      <div className="container">
        <nav aria-label="Breadcrumb">
          <Link href="/en">Haofada</Link> / <Link href="/en/guide">Rider guides</Link>
        </nav>
        <div className="guide-lead">
          <div>
            <h1>{visit.title}</h1>
            <p>{visit.intro}</p>
            <div className="button-row">
              <TrackedLink event="booking_click" className="button button-call" href={shopInfo.telHref}>
                Call {shopInfo.phone}
              </TrackedLink>
              <a className="button" href="#phrase">
                Show in Chinese ↓
              </a>
            </div>
          </div>
          <ShopPhoto
            photo={{ ...shopPhotos[visit.photo], alt: "Inside Haofada scooter workshop in Tianmu" }}
            sizes="(max-width:800px) 95vw, 40vw"
            loading="eager"
          />
        </div>
        <div className="guide-body">
          <div>
            <h2>{phoneFirst ? "Before you call" : "Before you visit"}</h2>
            <ol className="en-guide-steps">
              {[guide[2], ...advice[slug]].map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <section id="phrase">
              <h2>Ask the mechanic</h2>
              <p>{visit.translation}</p>
              <p lang="zh-Hant">{visit.question}</p>
              <TrackedLink
                event="booking_click"
                className="text-link"
                href={"/en/booking?service=" + original.serviceId}
              >
                Prepare a visit request →
              </TrackedLink>
            </section>
            <Link className="text-link" href={"/guide/" + slug}>
              Original guide in Chinese →
            </Link>
          </div>
          <aside>
            <h2>Haofada Motor Studio</h2>
            <p>{shopInfo.addressEn}</p>
            <p lang="zh-Hant">{shopInfo.addressCn}</p>
            <a className="text-link" href={directionsUrl} target="_blank" rel="noreferrer">
              Get directions ↗
            </a>
            <HoursTable en />
            <p>Call before visiting on Saturday. Preparing a note does not book a visit.</p>
            <Link className="text-link" href="/en/contact">
              Visiting from Shilin →
            </Link>
          </aside>
        </div>
      </div>
    </article>
  );
}
