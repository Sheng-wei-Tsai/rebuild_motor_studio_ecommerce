"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { YearCounter } from "./YearCounter";
import { useReducedMotionFallback } from "./useReducedMotionFallback";

const HERO_IMAGE = "/assets/owner/191104-0005_orig.jpg";

export function HeroParallax() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionFallback();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "20%"]);
  const bgOpacity = useTransform(scrollYProgress, [0, 1], [1, 0.55]);
  const copyY = useTransform(scrollYProgress, [0, 1], [0, -40]);

  return (
    <section
      ref={ref}
      aria-labelledby="hero-heading"
      style={{
        position: "relative",
        minHeight: "min(100svh, 820px)",
        overflow: "hidden",
        color: "var(--cream)",
        isolation: "isolate",
      }}
    >
      <motion.div
        style={{
          position: "absolute",
          inset: 0,
          y: reduce ? 0 : bgY,
          opacity: reduce ? 1 : bgOpacity,
          willChange: "transform, opacity",
          zIndex: 0,
        }}
        aria-hidden
      >
        <Image
          src={HERO_IMAGE}
          alt=""
          fill
          priority
          fetchPriority="high"
          sizes="100vw"
          style={{ objectFit: "cover", objectPosition: "center 35%" }}
        />
      </motion.div>

      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(20,17,14,0.7) 0%, rgba(20,17,14,0.55) 38%, rgba(20,17,14,0.85) 100%)",
          zIndex: 1,
        }}
      />

      <motion.div
        className="container"
        style={{
          position: "relative",
          zIndex: 2,
          padding: "clamp(4rem, 12vh, 9rem) 0 clamp(3rem, 8vh, 6rem)",
          y: reduce ? 0 : copyY,
        }}
      >
        <div
          className="eyebrow"
          style={{ color: "var(--brass)", marginBottom: "1.1rem" }}
        >
          Tianmu · 天母 · Since 2002
        </div>

        <h1
          id="hero-heading"
          className="display"
          style={{
            color: "var(--cream)",
            fontSize: "clamp(2.8rem, 7.5vw, 6rem)",
            margin: 0,
            maxWidth: "20ch",
          }}
        >
          你的車，
          <br />
          我親手照顧。
        </h1>

        <div
          className="display-en"
          style={{
            color: "var(--brass)",
            fontSize: "clamp(1.3rem, 3vw, 2.3rem)",
            marginTop: "0.9rem",
          }}
        >
          Your bike. My hands. Always.
        </div>

        <p
          style={{
            color: "rgba(244,239,230,0.9)",
            fontFamily: "var(--f-serif)",
            fontSize: "clamp(1rem, 1.7vw, 1.2rem)",
            lineHeight: 1.85,
            margin: "1.2rem 0 0",
            maxWidth: "44ch",
          }}
        >
          2002 年，我在坤鴻學徒。2017 年，自己開了好發達。
          <br />
          車經過我這裡，我就把它當自己的。
          <br />
          <span style={{ color: "rgba(244,239,230,0.72)" }}>
            I started as an apprentice in 2002 and opened Haofada in 2017. Every bike that comes through, I treat like my own.
          </span>
        </p>

        <div
          style={{
            alignItems: "baseline",
            display: "flex",
            flexWrap: "wrap",
            gap: "clamp(1.5rem, 4vw, 3rem)",
            marginTop: "clamp(1.6rem, 4vh, 2.6rem)",
          }}
        >
          <Stat label="Years of craft" suffix="年+">
            <YearCounter to={24} suffix="" />
          </Stat>
          <Stat label="Bikes serviced" suffix="台+">
            <YearCounter to={8000} durationSec={2.2} />
          </Stat>
          <Stat label="Brands covered" suffix="">
            <YearCounter to={6} durationSec={1.4} />
          </Stat>
        </div>

        <div className="hero-actions" style={{ marginTop: "2rem" }}>
          <Link className="button button-red" href="/booking">
            立即預約 · Book
          </Link>
          <Link
            className="button button-ghost"
            href="/used-bikes"
            style={{ borderColor: "var(--cream)", color: "var(--cream)" }}
          >
            瀏覽二手車 · Used bikes
          </Link>
          <Link className="button button-line" href="/contact">
            聯絡店家 · LINE
          </Link>
        </div>
      </motion.div>

      <div
        aria-hidden
        style={{
          position: "absolute",
          bottom: "1.2rem",
          left: 0,
          right: 0,
          textAlign: "center",
          color: "rgba(244,239,230,0.55)",
          fontFamily: "var(--f-mono)",
          fontSize: "0.7rem",
          letterSpacing: "0.22em",
          textTransform: "uppercase",
          zIndex: 2,
        }}
      >
        ↓ Scroll · 向下滾動
      </div>
    </section>
  );
}

function Stat({
  children,
  label,
  suffix,
}: {
  children: React.ReactNode;
  label: string;
  suffix: string;
}) {
  return (
    <div>
      <div
        className="display-en"
        style={{
          alignItems: "baseline",
          color: "var(--cream)",
          display: "inline-flex",
          fontSize: "clamp(2.4rem, 5.4vw, 3.8rem)",
          gap: "0.15rem",
          lineHeight: 1,
        }}
      >
        {children}
        <span style={{ color: "var(--brass)", fontSize: "0.55em" }}>{suffix}</span>
      </div>
      <div
        className="eyebrow"
        style={{
          color: "rgba(244,239,230,0.7)",
          marginTop: "0.35rem",
        }}
      >
        {label}
      </div>
    </div>
  );
}
