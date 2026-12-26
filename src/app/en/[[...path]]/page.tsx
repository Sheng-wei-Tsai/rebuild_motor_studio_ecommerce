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
import { onlineDays } from "@/lib/booking/places";
import { Visit } from "../Visit";
import WorkshopPreview from "../WorkshopPreview";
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
  const days = name === "booking" ? await onlineDays() : null;
  const visit = name === "booking" || name === "check";
  return (
    <article lang="en" className="english">
      <section className="wall lit">
        <div className={visit ? "container en-hero en-visit" : "container en-hero"}>
          <div>
            <p className="workshop-tag">HAOFADA　/　TAIPEI</p>
            <h1>{englishSections[name]}</h1>
            <p>{days?.some((day) => day.times.length)
              ? "Request a time below and wait for the shop to confirm. For urgent help, call us."
              : intros[name]}</p>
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
              days={days}
              key={name + (choices.service ?? "") + (choices.concern === "brakes" ? "-brakes" : "")}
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
          <div className="en-intro">
            <span className="en-location">Shilin · Taipei</span>
            <h1>
              Scooter repair <br />
              in Tianmu
            </h1>
            <p>Choose a symptom. Get a Chinese note for the mechanic.</p>
            <div className="button-row">
              <Link className="button button-call" href="/en/check">
                Explain a problem →
              </Link>
              <Link className="en-find" href="/en/contact">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
                  <circle cx="12" cy="10" r="2.5" />
                </svg>
                Find the shop
              </Link>
            </div>
            <Link className="en-routine" href="/en/booking?service=maintenance">
              Plan a maintenance visit <span aria-hidden="true">→</span>
            </Link>
          </div>
          <figure className="en-workshop">
            <WorkshopPreview />
          </figure>
        </div>
      </header>
      <ScooterShopping />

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

const shoppingPaths = [
  {
    art: "classic",
    title: "Buy used",
    copy: "View listings and call to confirm availability.",
    action: "Check inventory",
    href: "/en/used-bikes",
  },
  {
    art: "keys",
    title: "Sell my scooter",
    copy: "Check what to bring and how to transfer ownership.",
    action: "See selling steps",
    href: "/en/trade?intent=sell",
  },
  {
    art: "modern",
    title: "Buy new",
    copy: "Compare SYM, KYMCO and Yamaha scooters by style.",
    action: "Browse models",
    href: "/en/new",
  },
] as const;

function ScooterShopping() {
  return (
    <nav className="en-paths" aria-label="Scooter shopping">
      <div className="container">
        {shoppingPaths.map(({ art, title, copy, action, href }) => (
          <Link key={href} href={href}>
            <ShoppingArt variant={art} />
            <h2>{title}</h2>
            <p>{copy}</p>
            <span className="en-path-action">
              {action}
              <svg width="23" height="16" viewBox="0 0 23 16" fill="none" aria-hidden="true">
                <path d="M0 8h21m-7-7 7 7-7 7" stroke="currentColor" strokeWidth="2" />
              </svg>
            </span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

function ShoppingArt({ variant }: { variant: (typeof shoppingPaths)[number]["art"] }) {
  return (
    <svg
      className="en-path-art"
      viewBox="0 0 200 124"
      fill="var(--ink)"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="100" cy="59" r="54" fill="var(--sign)" stroke="none" />
      <path d="M13 114h155m7 0h10" strokeWidth="1.5" />
      {variant === "keys" ? (
        <>
          <g transform="rotate(-28 100 47)">
            <path d="M98 35h22l13 15v55H85V50Z" fill="currentColor" stroke="var(--ink)" strokeWidth="6" />
            <path d="M98 35h22l13 15v55H85V50Z" fill="currentColor" />
            <circle cx="109" cy="46" r="5" />
            <path d="M94 85h30m-30 6h18m-18 6h22" stroke="var(--ink)" />
            <path d="m96 66 7 8 18-17" fill="none" stroke="var(--sign)" strokeWidth="5" />
          </g>
          <g transform="rotate(43 87 48)">
            <path d="M79 60v17l4 4-4 4v6l4 4-4 4v7l8 8 7-7V60Z" fill="currentColor" />
            <path d="M89 70v35" stroke="var(--ink)" />
            <path d="M67 35q20-10 40 0v25l-9 9H76l-9-9Z" />
            <rect x="76" y="37" width="22" height="7" rx="3" />
            <path d="M76 53h22m-22 5h22m-18 5h14" strokeWidth="1.5" />
          </g>
          <path d="M92 42a18 18 0 1 1 20 1" fill="none" stroke="var(--ink)" strokeWidth="7" />
          <path d="M92 42a18 18 0 1 1 20 1" fill="none" strokeWidth="3" />
        </>
      ) : (
        <>
          {[49, 152].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="94" r="20" />
              <circle cx={cx} cy="94" r="12" />
              <circle cx={cx} cy="94" r="5" fill="currentColor" />
            </g>
          ))}
          <path d="m134 53 18 41" strokeWidth="6" />
          <path d="m134 53 18 41" stroke="var(--ink)" strokeWidth="2" />
          <path d="M139 33 132 15h-8" fill="none" />
          <ellipse cx="121" cy="14" rx="7" ry="4" />
          {variant === "classic" ? (
            <>
              <path d="M21 85q4-28 27-31h34l-7 21q0 7 10 7h26q19-8 18-26l-2-19h11q13 38-20 53H74Z" fill="currentColor" />
              <path d="M32 55v-8H17v4h14m-4 12h-7v9h4" />
              <path d="M35 55q-5-9 5-11l43 2q8 0 5 9Z" />
              <path d="M26 81q6-20 28-20 24 1 18 21H26Z" />
              <path d="M39 71h17m-19 5h17M86 86h25" strokeWidth="1.5" />
              <path d="M126 83q17-24 42-5l6 6Z" fill="currentColor" />
              <path d="M122 35q1-10 23-10v14h-21Zm-9 0h15" />
              <path d="M144 27v10" strokeWidth="5" />
            </>
          ) : (
            <>
              <path d="m14 47 65 10 8 20h23l20-32-7-15h16l18 13-29 47H71L40 67Z" fill="currentColor" />
              <path d="m22 48 1-7 31 3 10 5h23q8 0 4 9H68Z" />
              <path d="m25 52 58 11-15 15-28-14Zm60 29h29l23-31 10 1-22 35H85Z" />
              <path d="m38 58 21 4" stroke="var(--sign)" strokeWidth="4" />
              <path d="m25 93 39-9 13 10-9 6H33Z" />
              <path d="m35 94 26-5m68-9 15-10 25 6 7 8-23-6Zm-14-49h17m5 0-3-12 15 17Z" />
              <path d="m143 39 10 5-7 4Z" stroke="var(--ink)" />
              <path d="M166 12q0 11 10 11-10 0-10 11 0-11-10-11 10 0 10-11Z" fill="currentColor" />
            </>
          )}
        </>
      )}
    </svg>
  );
}
