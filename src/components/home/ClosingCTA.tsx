"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useReducedMotionFallback } from "./useReducedMotionFallback";

export function ClosingCTA() {
  const reduce = useReducedMotionFallback();

  const motionProps = reduce
    ? {}
    : ({
        initial: { opacity: 0, y: 32 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.35 },
        transition: { duration: 0.6, ease: "easeOut" as const },
      } as const);

  return (
    <section
      aria-labelledby="closing-heading"
      style={{
        background: "var(--ink)",
        color: "var(--cream)",
        padding: "clamp(3rem, 8vw, 6rem) 0",
      }}
    >
      <div className="container">
        <motion.div
          {...motionProps}
          style={{
            border: "1.5px solid var(--brass)",
            padding: "clamp(2rem, 5vw, 4rem) clamp(1.4rem, 4vw, 3rem)",
            textAlign: "center",
          }}
        >
          <div
            className="eyebrow"
            style={{ color: "var(--brass)", marginBottom: "0.8rem" }}
          >
            Next step
          </div>
          <h2
            id="closing-heading"
            className="display"
            style={{
              color: "var(--cream)",
              fontSize: "clamp(2.2rem, 5vw, 4rem)",
              margin: "0 0 0.6rem",
            }}
          >
            把鑰匙交給我們。
          </h2>
          <div
            className="display-en"
            style={{
              color: "var(--brass)",
              fontSize: "clamp(1.3rem, 2.6vw, 2rem)",
            }}
          >
            Hand us the keys.
          </div>
          <p
            style={{
              color: "rgba(244,239,230,0.82)",
              fontFamily: "var(--f-serif)",
              fontSize: "1.05rem",
              lineHeight: 1.85,
              margin: "1.4rem auto 0",
              maxWidth: "46ch",
            }}
          >
            走進店裡聊聊，或先傳 LINE 給我們。
            <br />
            我在天母，等你的車。
            <br />
            <span style={{ color: "rgba(244,239,230,0.66)" }}>
              Walk in and chat, or LINE us first. I&apos;m in Tianmu, waiting for your bike.
            </span>
          </p>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.75rem",
              justifyContent: "center",
              marginTop: "2rem",
            }}
          >
            <Link className="button button-red" href="/booking">
              立即預約 · Book service
            </Link>
            <Link className="button button-line" href="/contact">
              LINE 聯絡 · Message us
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
