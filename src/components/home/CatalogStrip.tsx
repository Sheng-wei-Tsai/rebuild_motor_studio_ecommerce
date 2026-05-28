"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { BikeCard } from "@/components/BikeCard";
import type { Brand, UsedBike } from "@/types/content";
import { useReducedMotionFallback } from "./useReducedMotionFallback";

type CatalogStripProps = {
  brands: Brand[];
  usedBikes: UsedBike[];
};

export function CatalogStrip({ brands, usedBikes }: CatalogStripProps) {
  const reduce = useReducedMotionFallback();

  const itemMotion = reduce
    ? {}
    : ({
        initial: { opacity: 0, y: 24 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.3 },
        transition: { duration: 0.45, ease: "easeOut" as const },
      } as const);

  return (
    <section aria-labelledby="catalog-heading">
      <div className="brand-marquee" aria-hidden="true">
        <div className="marquee-track">
          {[...brands, ...brands].map((b, i) => (
            <span key={`${b.id}-${i}`}>
              ★ {b.name} · {b.nameCn}
            </span>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="container">
          <header style={{ marginBottom: "clamp(1.3rem, 3vw, 2.2rem)" }}>
            <div className="eyebrow">The Garage</div>
            <h2
              id="catalog-heading"
              className="display"
              style={{ fontSize: "clamp(2rem, 4.2vw, 3.4rem)", margin: "0.3rem 0 0.4rem" }}
            >
              全品牌維修 · 二手好車
            </h2>
            <div
              className="display-en"
              style={{ color: "var(--ink-soft)", fontSize: "clamp(1.05rem, 2.1vw, 1.5rem)" }}
            >
              Every brand. Every era.
            </div>
          </header>

          <motion.div
            className="grid grid-3"
            {...(reduce
              ? {}
              : {
                  initial: "hidden",
                  whileInView: "visible",
                  viewport: { once: true, amount: 0.2 },
                  variants: {
                    hidden: {},
                    visible: { transition: { staggerChildren: 0.05 } },
                  },
                })}
            style={{ marginBottom: "clamp(2rem, 4vw, 3rem)" }}
          >
            {brands.map((brand) => (
              <motion.article
                key={brand.id}
                className="card"
                variants={
                  reduce
                    ? undefined
                    : {
                        hidden: { opacity: 0, y: 18 },
                        visible: { opacity: 1, y: 0 },
                      }
                }
                style={{ padding: "1rem", textAlign: "center" }}
              >
                <div
                  className="display-en"
                  style={{ color: brand.color, fontSize: "1.3rem" }}
                >
                  {brand.name}
                </div>
                <h3
                  style={{
                    fontFamily: "var(--f-serif)",
                    fontSize: "1.4rem",
                    margin: "0.25rem 0",
                  }}
                >
                  {brand.nameCn}
                </h3>
                <span className="eyebrow" style={{ color: "var(--gray-oil)" }}>
                  Est. {brand.established}
                </span>
              </motion.article>
            ))}
          </motion.div>

          <div
            style={{
              alignItems: "end",
              display: "flex",
              justifyContent: "space-between",
              gap: "1rem",
              marginBottom: "1rem",
            }}
          >
            <div>
              <div className="eyebrow">For Sale</div>
              <h3
                className="display"
                style={{ fontSize: "clamp(1.6rem, 3vw, 2.4rem)", margin: 0 }}
              >
                二手好車
              </h3>
            </div>
            <Link href="/used-bikes">All {usedBikes.length > 3 ? "" : ""}→</Link>
          </div>

          <div className="grid grid-3">
            {usedBikes.slice(0, 3).map((bike) => (
              <motion.div key={bike.id} {...itemMotion}>
                <BikeCard bike={bike} />
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
