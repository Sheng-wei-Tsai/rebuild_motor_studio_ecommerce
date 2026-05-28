"use client";
import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import type { Case } from "@/lib/cases-data";

type Props = {
  c: Case;
  onExpand: () => void;
};

export const caseCardVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring" as const, stiffness: 280, damping: 22 },
  },
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.15 } },
};

export function CaseCard({ c, onExpand }: Props) {
  const reduced = useReducedMotion();

  return (
    <motion.article
      className="card case-card"
      variants={reduced ? undefined : caseCardVariants}
      initial={reduced ? undefined : "hidden"}
      animate={reduced ? undefined : "visible"}
      exit={reduced ? undefined : "exit"}
      layout
      whileHover={reduced ? undefined : { y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
      onClick={onExpand}
      role="button"
      tabIndex={0}
      aria-label={`查看案例：${c.title}`}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onExpand();
      }}
      style={{ cursor: "pointer" }}
    >
      <div className="case-card-thumb" style={{ background: c.accent + "18" }}>
        {c.images[0] ? (
          <Image
            src={c.images[0]}
            alt={c.title}
            fill
            sizes="(max-width: 860px) 50vw, 380px"
            style={{ objectFit: "cover" }}
          />
        ) : (
          <CasePlaceholderSvg accent={c.accent} initial={c.title[0] ?? "案"} />
        )}
        <div className="case-card-thumb-overlay">
          <time className="eyebrow" dateTime={c.date} style={{ color: "var(--cream)" }}>
            {c.date}
          </time>
        </div>
      </div>
      <div className="case-card-body">
        <span
          className="chip"
          style={{ marginBottom: "0.5rem", borderColor: c.accent, color: c.accent }}
        >
          {c.category.replace(/-/g, " ")}
        </span>
        <h2
          style={{
            fontFamily: "var(--f-serif)",
            fontSize: "1.05rem",
            margin: "0.4rem 0 0.5rem",
            lineHeight: 1.3,
          }}
        >
          {c.title}
        </h2>
        <p
          style={{
            color: "var(--ink-soft)",
            fontSize: "0.875rem",
            lineHeight: 1.65,
            margin: "0 0 0.75rem",
            flex: 1,
          }}
        >
          {c.excerpt}
        </p>
        <span className="chip" style={{ color: "var(--gray-oil)", alignSelf: "flex-start" }}>
          查看詳情 →
        </span>
      </div>
    </motion.article>
  );
}

function CasePlaceholderSvg({ accent, initial }: { accent: string; initial: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 200"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <rect width="320" height="200" fill={accent + "12"} />
      <g opacity="0.14" fill={accent}>
        <rect
          x="130"
          y="60"
          width="60"
          height="16"
          rx="8"
          transform="rotate(45 160 100)"
        />
        <circle cx="108" cy="78" r="22" fill="none" stroke={accent} strokeWidth="12" />
        <circle cx="212" cy="122" r="14" fill="none" stroke={accent} strokeWidth="8" />
      </g>
      <text
        x="160"
        y="120"
        textAnchor="middle"
        fontFamily="Noto Serif TC, serif"
        fontSize="56"
        fontWeight="900"
        fill={accent}
        opacity="0.12"
      >
        {initial}
      </text>
      <text
        x="160"
        y="186"
        textAnchor="middle"
        fontFamily="DM Mono, monospace"
        fontSize="9"
        letterSpacing="3"
        fill={accent}
        opacity="0.45"
      >
        MOTOR STUDIO · 好發達
      </text>
    </svg>
  );
}
