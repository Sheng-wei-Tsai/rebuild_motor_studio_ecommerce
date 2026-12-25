import { TrackedLink } from "@/components/marketing/TrackedLink";
import { Neighbourhood } from "@/components/Neighbourhood";
import { guides, visits } from "../guide/entries";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Careers, HiringStrip } from "@/components/Hiring";
import { HoursTable } from "@/components/HoursTable";
import { ShopPhoto } from "@/components/Photos";
import { cases } from "@/lib/cases-data";
import { shopInfo } from "@/lib/data";
import { directionsUrl } from "@/lib/hours";
import { englishPath, englishSections, type Section } from "@/lib/languages";
import { casePhoto, shopPhotos } from "@/lib/photos";
import { Visit } from "../Visit";
import "../english.css";

type Props = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<{ work?: string; service?: string; concern?: string }>;
};
type Detail = [string, string];
function section(path: string[] = []): Section {
  const key = path.join("/");
  if (!Object.hasOwn(englishSections, key)) notFound();
  return key as Section;
}

const intros: Record<Section, string> = {
  "": "Scooter repair, maintenance and emissions tests in Tianmu, Shilin, Taipei. Choose a problem in English and show our mechanic a Chinese note at the shop.",
  trade: "Check documents and compare quotes when buying or selling a scooter in Taipei.",
  services:
    "From your first oil change to a classic Vespa rebuild. Tell us what you ride and we’ll discuss the work and cost with you.",
  cases: "A closer look at five jobs from our shop in Tianmu. These photos follow the work from the bench to the bike.",
  journal: "Read the latest notes from the workshop in the original Chinese.",
  guide: "Find scooter repair, emissions testing and maintenance in Tianmu, Taipei. Each guide includes a Chinese phrase to show the mechanic.",
  booking:
    "Call to agree on a time before coming in. If you prefer to write, prepare a Chinese message below and send it to us yourself.",
  check: "Choose a symptom in English. Show the Chinese note at the shop or copy it into a private message.",
  care: "Choose your next service date and save a reminder. This won’t book an appointment.",
  shop: "Ask us about oils, brake pads, tyres and replacement parts. Please check availability before making the trip.",
  new: "Considering a new SYM, KYMCO or Yamaha scooter? Tell us how you ride and what you want to carry.",
  "used-bikes":
    "Ask about current inventory, selling a scooter or restoring a classic Vespa. Please call before visiting to see a specific bike.",
  about:
    "Our founder started learning the trade at Kun Hong Motorcycle Shop in 2002 and opened Haofada in Tianmu in 2017.",
  contact:
    "Find Haofada Motor Studio in Tianmu, Shilin, Taipei. Check shop hours, get directions from Zhishan or Tianmu Circle and prepare a repair note in English.",
  careers: "Apply for a motorcycle technician position at Haofada Motor Studio in Tianmu, Taipei.",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const key = section((await params).path);
  const title =
    (key === "contact" ? "Tianmu scooter workshop · Hours and directions" : englishSections[key]) +
    " | Haofada Motor Studio";
  const url = englishPath(key);
  return {
    title: { absolute: title },
    description: intros[key],
    alternates: { canonical: url, languages: { en: url, "zh-Hant": "/" + key } },
    openGraph: { title, description: intros[key], locale: "en_US", url, images: ["/assets/original-logo.png"] },
  };
}

const services: Detail[] = [
  ["Maintenance & oil changes", "Tell us your model and mileage. Bring your service record if you have it."],
  [
    "Repairs & diagnostics",
    "When did the noise or vibration start? Let us know if it happens after a cold start or once the engine warms up.",
  ],
  [
    "Emissions testing",
    "We test scooter emissions in the shop. Call first if you’d like to combine the inspection with a service.",
  ],
  [
    "Roadside assistance",
    "Call with a nearby landmark and the problem. We’ll check whether a technician or towing service is available in your area.",
  ],
  [
    "Classic Vespas & two-strokes",
    "We assess mechanical repairs, bodywork and paint. Tell us which original parts you want to keep.",
  ],
  [
    "Scooter transport",
    "Give us the pickup point, destination, model and preferred dates so we can check the route and cost.",
  ],
  ["Insurance paperwork", "Ask which documents to bring for compulsory insurance or renewal."],
  [
    "Scrapping a scooter",
    "Tell us where the scooter is, whether it runs and whether you still have the plate. We can help with the paperwork.",
  ],
  [
    "Replacement subsidies",
    "Ask us to check which programmes may apply to your old scooter and the model you’re considering.",
  ],
  [
    "Buying or selling",
    "Ask about new or used scooters, trade-ins and consignment terms. Bring a model name and service history for an appraisal.",
  ],
];
const work: Record<string, Detail> = {
  "honda-ct125-brake-fluid": ["Honda CT125", "Replacing the brake fluid at both wheels."],
  "gsr-frame-restoration": ["GSR frame restoration", "Treating rust and applying primer before reassembly."],
  "vespa-gts300-major-service": ["Vespa GTS 300", "A major service, from disassembly to the final torque checks."],
  "carburetor-maintenance": ["Carburettor service", "Cleaning a carburettor after five years in storage."],
  "valve-replacement": ["Valve replacement", "A close look at the engine with the cylinder head removed."],
};
function Rows({ items }: { items: Detail[] }) {
  return (
    <dl className="work-list">
      {items.map(([name, body]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{body}</dd>
        </div>
      ))}
    </dl>
  );
}

function Contact() {
  return (
    <div className="en-contact">
      <section>
        <h2>Visit the shop</h2>
        <p>{shopInfo.addressEn}</p>
        <p lang="zh-Hant">{shopInfo.addressCn}</p>
        <a className="text-link" href={directionsUrl} target="_blank" rel="noreferrer">
          Get directions ↗
        </a>
      </section>
      <section>
        <h2>Opening hours</h2>
        <HoursTable en />
        <p>Please call before a Saturday visit as the shop occasionally closes.</p>
      </section>
      <section id="feedback">
        <h2>Feedback</h2>
        <p>
          How did your scooter feel on the ride home? Call us or send the shop a private message. Please leave out
          personal details and licence plates.
        </p>
        <a
          className="text-link"
          href="https://www.facebook.com/profile.php?id=100063734023706"
          target="_blank"
          rel="noreferrer"
        >
          Message us on Facebook ↗
        </a>
      </section>
    </div>
  );
}

function Details({ name, selected }: { name: Section; selected?: string }) {
  switch (name) {
    case "":
      return (
        <>
          <h2 className="en-section-title">At the workshop</h2>
          <PopularGuides />
          <Link className="text-link" href="/en/services">
            All workshop services →
          </Link>
          <Contact />
        </>
      );
    case "services":
      return (
        <>
          <Link className="text-link" href="/en/trade">
            Buying or selling a scooter? Start here →
          </Link>
          <PopularGuides />
          <Rows items={services} />
        </>
      );
    case "contact":
      return <Contact />;
    case "cases":
      return (
        <div className="case-grid">
          {[...cases]
            .sort((a, b) => Number(b.id === selected) - Number(a.id === selected))
            .map((c) => (
              <figure key={c.id}>
                <ShopPhoto photo={casePhoto(c.featured[0], work[c.id][0])} sizes="(max-width:700px) 92vw, 40vw" />
                <figcaption>
                  <h2>{work[c.id][0]}</h2>
                  <p>{work[c.id][1]}</p>
                </figcaption>
              </figure>
            ))}
        </div>
      );
    case "guide":
      return (
        <div className="work-list">
          {guides.map(([slug, title, note]) => (
            <div key={slug}>
              <h2>{visits[slug].title}</h2>
              <div>
                <p>{note}</p>
                <Link href={"/en/guide/" + slug} aria-label={"Read the guide · " + title} className="text-link">
                  Read the guide →
                </Link>
              </div>
            </div>
          ))}
        </div>
      );
    case "about":
      return (
        <Rows
          items={[
            [
              "On the bench",
              "We use Snap-on tools and Würth oils. Take a look at our workshop projects to see how we service scooters and restore older bikes.",
            ],
            [
              "At the counter",
              "Bring your scooter model, year and a short description of the problem. We’ll discuss the next step with you.",
            ],
          ]}
        />
      );
    case "shop":
      return (
        <Rows
          items={[
            ["Oil & filters", "Bring the model and year so we can check the manual."],
            ["Tyres & brakes", "Tell us the tyre size or bring a photo of the markings on the sidewall."],
            ["Original parts", "If you have a part number, bring it along so we can check compatibility."],
          ]}
        />
      );
    default:
      return null;
  }
}

export default async function EnglishPage({ params, searchParams }: Props) {
  const name = section((await params).path);
  if (!name) return <EnglishHome />;
  if (name === "careers") return <Careers en />;
  const photo =
    name === "shop"
      ? shopPhotos.shelves
      : name === "contact"
        ? shopPhotos.door
        : name === "about"
          ? shopPhotos.bench
          : shopPhotos.lift;
  const choices = await searchParams;
  const visit = name === "booking" || name === "check";
  return (
    <article lang="en" className="english">
      <section className="wall lit">
        <div className={visit ? "container en-hero en-visit" : "container en-hero"}>
          <div>
            <p className="workshop-tag">HAOFADA　/　TAIPEI</p>
            <h1>{englishSections[name]}</h1>
            <p>{intros[name]}</p>
            <div className="button-row">
              <a href={shopInfo.telHref} className="button button-call">
                Call {shopInfo.phone}
              </a>
              {name === "contact" ? (
                <a className="button" href={directionsUrl} target="_blank" rel="noreferrer">
                  Get directions ↗
                </a>
              ) : (
                <Link className="button" href={visit ? "/en/contact" : "/en/booking"}>
                  {visit ? "Hours & directions" : "Plan a visit"} →
                </Link>
              )}
            </div>
          </div>
          {visit ? (
            <Visit
              key={name + (choices.concern === "brakes" ? "-brakes" : "")}
              service={choices.service}
              check={name === "check"}
              brakes={choices.concern === "brakes"}
            />
          ) : name === "care" ? (
            <form className="job-sheet enamel" action="/api/care/calendar">
              <input type="hidden" name="lang" value="en" />
              <h2>Save a calendar reminder</h2>
              <label>
                Service
                <select name="item">
                  <option value="maintenance">Maintenance</option>
                  <option value="emission-test">Emissions test</option>
                  <option value="rain">Brakes and tyres</option>
                  <option value="trip">Pre-trip check</option>
                </select>
              </label>
              <label>
                Date
                <input name="date" type="date" required />
              </label>
              <p>Choose a date from tomorrow up to two years ahead.</p>
              <button className="button">Download .ics file</button>
            </form>
          ) : (
            <ShopPhoto
              photo={{ ...photo, alt: "Inside Haofada Motor Studio in Tianmu" }}
              sizes="(max-width:800px) 95vw, 45vw"
              loading="eager"
            />
          )}
        </div>
      </section>
      {!visit && name !== "care" && (
        <section className="enamel en-details">
          <div className="container">
            <Details name={name} selected={choices.work} />
          </div>
        </section>
      )}
      {name === "contact" && <Neighbourhood en />}
      {(name === "about" || name === "cases") && <HiringStrip en />}
    </article>
  );
}

function PopularGuides() {
  return (
    <div className="guide-links">
      {["tianmu-scooter-wont-start", "tianmu-exhaust-inspection", "vespa-classic-repair-taipei"].map((slug) => (
        <Link key={slug} href={"/en/guide/" + slug}>
          {visits[slug].title} <span aria-hidden="true">→</span>
        </Link>
      ))}
    </div>
  );
}

function EnglishHome() {
  return (
    <article lang="en" className="english">
      <header className="en-welcome">
        <div className="container">
          <div>
            <p className="en-kicker">HAOFADA MOTOR STUDIO　/　TAIPEI</p>
            <h1>
              Scooter repair
              <br />
              in Tianmu
            </h1>
            <p>
              Choose a symptom in English. Show the mechanic a Chinese note that asks for a quote before work begins.
            </p>
            <div className="button-row">
              <Link className="button button-call" href="/en/check">
                Explain a problem →
              </Link>
              <Link className="button" href="/en/contact">
                Hours &amp; directions
              </Link>
            </div>
            <div className="en-quick">
              <TrackedLink event="booking_click" href={shopInfo.telHref}>Call {shopInfo.phone}</TrackedLink>
              <Link href="/en/trade">Buy or sell a scooter →</Link>
            </div>
          </div>
          <figure className="en-workshop">
            <ShopPhoto
              photo={{ ...shopPhotos.lift, alt: "A mechanic servicing a scooter at Haofada in Tianmu" }}
              sizes="(max-width:760px) 100vw, 45vw"
              loading="eager"
            />
            <figcaption>
              <span lang="zh-Hant">{shopInfo.nameCn}</span>
              <a href={directionsUrl} target="_blank" rel="noreferrer">
                Lane 8, Tianmu East Road ↗
              </a>
            </figcaption>
          </figure>
        </div>
      </header>
      <nav className="en-paths" aria-label="Scooter shopping">
        <div className="container">
          <Link href="/en/used-bikes">
            <small>01 / USED</small>Check used inventory →
          </Link>
          <Link href="/en/trade?intent=sell">
            <small>02 / SELL</small>Selling before a move? →
          </Link>
          <Link href="/en/new">
            <small>03 / NEW</small>Compare new models →
          </Link>
        </div>
      </nav>

      <section className="enamel en-details">
        <div className="container">
          <div className="en-local-links">
            <h2>New to Shilin?</h2>
            <Link href="/en/contact#tianmu">From Taipei American School →</Link>
            <Link href="/en/contact#zhishan">Emissions tests near Zhishan →</Link>
            <Link href="/en/contact#yangmingshan">Commuting from Yangmingshan →</Link>
          </div>
          <Details name="" />
          <Link className="text-link en-hiring" href="/en/careers">
            We’re hiring motorcycle technicians →
          </Link>
        </div>
      </section>
    </article>
  );
}
