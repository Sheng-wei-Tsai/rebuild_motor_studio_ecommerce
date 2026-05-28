"use client";
import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import type { Case } from "@/lib/cases-data";

type Props = {
  c: Case;
  onClose: () => void;
};

export function CaseDetail({ c, onClose }: Props) {
  const reduced = useReducedMotion();

  return (
    <>
      <motion.div
        className="case-detail-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        aria-hidden="true"
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={c.title}
        className="case-detail-panel"
        initial={reduced ? { opacity: 0 } : { y: "100%", opacity: 0 }}
        animate={reduced ? { opacity: 1 } : { y: "0%", opacity: 1 }}
        exit={reduced ? { opacity: 0 } : { y: "100%", opacity: 0 }}
        transition={{ type: "spring", stiffness: 280, damping: 30 }}
      >
        <button
          className="case-detail-close"
          onClick={onClose}
          aria-label="關閉案例詳情"
        >
          ✕
        </button>

        <div
          className="case-detail-hero"
          style={{ background: `linear-gradient(135deg, ${c.accent}22, ${c.accent}08)` }}
        >
          <span
            aria-hidden="true"
            style={{
              fontFamily: "var(--f-display)",
              fontSize: "clamp(5rem, 12vw, 9rem)",
              color: c.accent,
              opacity: 0.18,
              userSelect: "none",
              lineHeight: 1,
            }}
          >
            {c.title[0]}
          </span>
          <div
            style={{
              position: "absolute",
              bottom: "1rem",
              left: "1.5rem",
            }}
          >
            <div className="eyebrow" style={{ color: "var(--gray-oil)" }}>{c.date}</div>
            <h2
              className="display"
              style={{ fontSize: "clamp(1.4rem, 3vw, 2.2rem)", margin: "0.25rem 0 0" }}
            >
              {c.title}
            </h2>
          </div>
        </div>

        <div className="case-detail-content">
          <p
            style={{
              fontFamily: "var(--f-serif)",
              lineHeight: 1.9,
              color: "var(--ink-soft)",
              marginBottom: "1.5rem",
              maxWidth: "58ch",
              fontSize: "1rem",
            }}
          >
            {c.description}
          </p>

          {c.images.length > 0 && (
            <>
              <div className="eyebrow" style={{ marginBottom: "0.75rem" }}>
                工序紀錄 · {c.images.length} 張
              </div>
              <div className="case-detail-images">
                {c.images.map((src, i) => (
                  <motion.div
                    key={i}
                    className="case-img-slot"
                    initial={reduced ? undefined : { opacity: 0, scale: 0.97 }}
                    animate={reduced ? undefined : { opacity: 1, scale: 1 }}
                    transition={{
                      delay: 0.15 + i * 0.06,
                      type: "spring",
                      stiffness: 280,
                      damping: 22,
                    }}
                  >
                    <Image
                      src={src}
                      alt={`${c.title} — 工序 ${i + 1}`}
                      fill
                      sizes="(max-width: 860px) 50vw, 300px"
                      style={{ objectFit: "cover" }}
                    />
                  </motion.div>
                ))}
              </div>
            </>
          )}

          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "1.5rem" }}>
            {c.relatedServiceId && (
              <Link
                className="button button-red"
                href={`/booking?service=${c.relatedServiceId}`}
                onClick={onClose}
              >
                預約類似服務
              </Link>
            )}
            <button className="button button-ghost" onClick={onClose}>
              ← 返回案例
            </button>
          </div>
        </div>
      </motion.div>
    </>
  );
}
