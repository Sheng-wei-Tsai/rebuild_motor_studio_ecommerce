"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import type { Case } from "@/lib/cases-data";
import { useReducedMotionFallback } from "./useReducedMotionFallback";

type EvidenceGridProps = {
  cases: Case[];
};

const dateFmt = new Intl.DateTimeFormat("zh-TW", {
  year: "numeric",
  month: "long",
});

export function EvidenceGrid({ cases }: EvidenceGridProps) {
  const reduce = useReducedMotionFallback();

  if (cases.length === 0) return null;

  const [feature, ...rest] = cases;

  return (
    <section
      className="section"
      aria-labelledby="evidence-heading"
      style={{ background: "var(--paper-warm)" }}
    >
      <div className="container">
        <header style={{ marginBottom: "clamp(1.5rem, 3vw, 2.4rem)" }}>
          <div className="eyebrow">Dossier · Recent work</div>
          <h2
            id="evidence-heading"
            className="display"
            style={{ fontSize: "clamp(2.2rem, 4.4vw, 3.6rem)", margin: "0.4rem 0 0.6rem" }}
          >
            紀錄留下，責任也留下。
          </h2>
          <div
            className="display-en"
            style={{ color: "var(--ink-soft)", fontSize: "clamp(1.1rem, 2.2vw, 1.6rem)" }}
          >
            The work we put our name on.
          </div>
        </header>

        <div
          style={{
            display: "grid",
            gap: "1rem",
            gridTemplateColumns: "minmax(0, 1fr)",
          }}
        >
          <EvidenceCard caseItem={feature} feature reduce={reduce} index={0} />
          <div
            style={{
              display: "grid",
              gap: "1rem",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))",
            }}
          >
            {rest.map((c, i) => (
              <EvidenceCard key={c.id} caseItem={c} reduce={reduce} index={i + 1} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function EvidenceCard({
  caseItem,
  feature = false,
  reduce,
  index,
}: {
  caseItem: Case;
  feature?: boolean;
  reduce: boolean;
  index: number;
}) {
  const motionProps = reduce
    ? {}
    : ({
        initial: { opacity: 0, y: 28 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.4 },
        transition: { duration: 0.55, delay: index * 0.08, ease: "easeOut" as const },
      } as const);

  const hero = caseItem.images[0];

  return (
    <motion.article
      className="card"
      {...motionProps}
      style={{
        display: feature ? "grid" : "flex",
        flexDirection: feature ? undefined : "column",
        gridTemplateColumns: feature ? "minmax(0, 1.15fr) minmax(0, 1fr)" : undefined,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          aspectRatio: feature ? "16/10" : "4/3",
          background: caseItem.accent + "20",
          overflow: "hidden",
          position: "relative",
        }}
      >
        {hero ? (
          <Image
            src={hero}
            alt={caseItem.title}
            fill
            sizes={feature ? "(max-width: 768px) 100vw, 60vw" : "(max-width: 768px) 100vw, 33vw"}
            style={{ objectFit: "cover" }}
            loading="lazy"
          />
        ) : null}
        <div
          aria-hidden
          style={{
            background:
              "linear-gradient(180deg, transparent 55%, rgba(20,17,14,0.55) 100%)",
            inset: 0,
            position: "absolute",
          }}
        />
        <div
          style={{
            color: "var(--cream)",
            fontFamily: "var(--f-mono)",
            fontSize: "0.7rem",
            letterSpacing: "0.18em",
            left: "0.85rem",
            position: "absolute",
            textTransform: "uppercase",
            top: "0.85rem",
          }}
        >
          FIG · {String(index + 1).padStart(2, "0")}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.55rem",
          padding: feature ? "clamp(1.2rem, 3vw, 2rem)" : "1rem",
        }}
      >
        <div
          className="eyebrow"
          style={{ color: caseItem.accent }}
        >
          {dateFmt.format(new Date(caseItem.date))}
        </div>
        <h3
          style={{
            fontFamily: "var(--f-serif)",
            fontSize: feature ? "clamp(1.4rem, 2.4vw, 2rem)" : "1.1rem",
            fontWeight: 700,
            lineHeight: 1.25,
            margin: 0,
          }}
        >
          {caseItem.title}
        </h3>
        <p
          style={{
            color: "var(--ink-soft)",
            fontSize: feature ? "1rem" : "0.9rem",
            lineHeight: 1.7,
            margin: 0,
          }}
        >
          {caseItem.excerpt}
        </p>
        <Link
          href={`/cases#${caseItem.id}`}
          style={{
            alignSelf: "flex-start",
            borderBottom: `1.5px solid ${caseItem.accent}`,
            color: caseItem.accent,
            fontFamily: "var(--f-condensed)",
            fontWeight: 700,
            letterSpacing: "0.1em",
            marginTop: "0.4rem",
            paddingBottom: "0.15rem",
            textDecoration: "none",
            textTransform: "uppercase",
          }}
        >
          Read case →
        </Link>
      </div>
    </motion.article>
  );
}
