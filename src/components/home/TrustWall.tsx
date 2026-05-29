"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useScroll } from "framer-motion";
import { useIsMobile, useReducedMotionFallback } from "./useReducedMotionFallback";

type Testimonial = {
  name: string;
  bike: string;
  quote: string;
  years: string;
};

type TrustWallProps = {
  testimonials: Testimonial[];
  backdrops?: string[];
};

const DEFAULT_BACKDROPS = [
  "/assets/owner/191031-0001_orig.jpg",
  "/assets/owner/191031-0002_orig.jpg",
  "/assets/owner/191104-0005_orig.jpg",
];

export function TrustWall({
  testimonials,
  backdrops = DEFAULT_BACKDROPS,
}: TrustWallProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionFallback();
  const isMobile = useIsMobile();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });

  if (reduce || testimonials.length === 0) {
    return <TrustWallStatic testimonials={testimonials} backdrops={backdrops} />;
  }

  return (
    <TrustWallActive
      sectionRef={ref}
      progress={scrollYProgress}
      testimonials={testimonials}
      backdrops={backdrops}
      isMobile={isMobile}
    />
  );
}

function TrustWallActive({
  sectionRef,
  progress,
  testimonials,
  backdrops,
  isMobile,
}: {
  sectionRef: React.RefObject<HTMLDivElement | null>;
  progress: ReturnType<typeof useScroll>["scrollYProgress"];
  testimonials: Testimonial[];
  backdrops: string[];
  isMobile: boolean;
}) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const unsub = progress.on("change", (v) => {
      const next = Math.min(
        testimonials.length - 1,
        Math.max(0, Math.floor(v * testimonials.length)),
      );
      setActive((prev) => (prev === next ? prev : next));
    });
    return unsub;
  }, [progress, testimonials.length]);

  const wrapperVh = testimonials.length * 100;
  const current = testimonials[active] ?? testimonials[0];
  const backdrop = backdrops[active % backdrops.length];

  return (
    <section
      ref={sectionRef}
      aria-labelledby="trust-heading"
      style={{
        background: "var(--ink)",
        color: "var(--cream)",
        height: `${wrapperVh}vh`,
        position: "relative",
      }}
    >
      <div
        style={{
          height: "100vh",
          position: "sticky",
          top: 0,
          overflow: "hidden",
        }}
      >
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={`bg-${active}`}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: isMobile ? 0.35 : 0.55, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: "easeInOut" }}
            style={{
              inset: 0,
              position: "absolute",
            }}
          >
            <Image
              src={backdrop}
              alt=""
              fill
              sizes="100vw"
              style={{ objectFit: "cover", objectPosition: "center" }}
            />
          </motion.div>
        </AnimatePresence>

        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 0,
            background: isMobile
              ? "linear-gradient(180deg, rgba(20,17,14,0.75) 0%, rgba(20,17,14,0.92) 100%)"
              : "linear-gradient(90deg, rgba(20,17,14,0.92) 0%, rgba(20,17,14,0.55) 55%, rgba(20,17,14,0.2) 100%)",
          }}
        />

        <div
          className="container"
          style={{
            alignItems: "center",
            display: "grid",
            gap: "2rem",
            gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "minmax(0, 1.05fr) minmax(0, 0.95fr)",
            height: "100%",
            position: "relative",
            zIndex: 2,
          }}
        >
          <div>
            <div className="eyebrow" style={{ color: "var(--brass)", marginBottom: "1rem" }}>
              Rider voices · 客戶心聲
            </div>
            <h2
              id="trust-heading"
              className="display"
              style={{
                color: "var(--cream)",
                fontSize: "clamp(2rem, 4vw, 3.4rem)",
                margin: "0 0 1.4rem",
                lineHeight: 1.05,
              }}
            >
              他們把車交給我，
              <br />
              我把心交給車。
            </h2>

            <AnimatePresence mode="wait">
              <motion.blockquote
                key={`q-${active}`}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                style={{
                  color: "var(--cream)",
                  fontFamily: "var(--f-serif)",
                  fontSize: "clamp(1.4rem, 3vw, 2.4rem)",
                  fontStyle: "normal",
                  fontWeight: 500,
                  lineHeight: 1.55,
                  margin: 0,
                  maxWidth: "26ch",
                }}
              >
                「{current.quote}」
              </motion.blockquote>
            </AnimatePresence>

            <AnimatePresence mode="wait">
              <motion.div
                key={`m-${active}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
                style={{ marginTop: "1.5rem" }}
              >
                <div
                  style={{
                    color: "var(--brass)",
                    fontFamily: "var(--f-condensed)",
                    fontSize: "1.1rem",
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                  }}
                >
                  {current.name}
                </div>
                <div
                  className="eyebrow"
                  style={{ color: "rgba(244,239,230,0.7)", marginTop: "0.25rem" }}
                >
                  {current.bike} · {current.years}
                </div>
              </motion.div>
            </AnimatePresence>

            <div style={{ display: "flex", gap: "0.5rem", marginTop: "2rem" }}>
              {testimonials.map((_, i) => (
                <span
                  key={i}
                  aria-hidden
                  style={{
                    background:
                      i === active ? "var(--brass)" : "rgba(184,145,92,0.3)",
                    height: 2,
                    transition: "background 0.3s",
                    width: 40,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TrustWallStatic({
  testimonials,
  backdrops,
}: {
  testimonials: Testimonial[];
  backdrops: string[];
}) {
  return (
    <section
      aria-labelledby="trust-heading-static"
      style={{
        background: "var(--ink)",
        color: "var(--cream)",
        padding: "clamp(2rem, 6vw, 4rem) 0",
      }}
    >
      <div className="container">
        <div className="eyebrow" style={{ color: "var(--brass)" }}>
          Rider voices · 客戶心聲
        </div>
        <h2
          id="trust-heading-static"
          className="display"
          style={{
            color: "var(--cream)",
            fontSize: "clamp(2rem, 4vw, 3.2rem)",
            margin: "0.4rem 0 1.5rem",
          }}
        >
          他們把車交給我，我把心交給車。
        </h2>
        <div className="grid grid-3" style={{ gap: "1rem" }}>
          {testimonials.map((t, i) => (
            <article
              key={t.name}
              style={{
                background: "rgba(244,239,230,0.06)",
                padding: "1rem",
                position: "relative",
                overflow: "hidden",
              }}
            >
              <div
                aria-hidden
                style={{
                  inset: 0,
                  position: "absolute",
                  opacity: 0.18,
                }}
              >
                <Image
                  src={backdrops[i % backdrops.length]}
                  alt=""
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  style={{ objectFit: "cover" }}
                />
              </div>
              <div style={{ position: "relative" }}>
                <p
                  style={{
                    color: "var(--cream)",
                    fontFamily: "var(--f-serif)",
                    lineHeight: 1.8,
                  }}
                >
                  「{t.quote}」
                </p>
                <strong style={{ color: "var(--brass)" }}>{t.name}</strong>
                <div className="eyebrow">
                  {t.bike} · {t.years}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
