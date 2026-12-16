"use client";
import { useState } from "react";
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { cases, caseCategories, type CaseCategory } from "@/lib/cases-data";
import { CaseCard } from "./CaseCard";
import { CaseDetail } from "./CaseDetail";

type Filter = CaseCategory | "all";

export function CasesGallery({ initial }: { initial?: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [expanded, setExpanded] = useState<string | null>(cases.find(c => c.id === initial)?.id ?? null);
  const reduced = useReducedMotion();

  const filtered = filter === "all" ? cases : cases.filter((c) => c.category === filter);
  const expandedCase = cases.find((c) => c.id === expanded) ?? null;

  return (
    <LayoutGroup>
      {/* Filter bar */}
      <section
        className="section"
        style={{ paddingTop: "1.25rem", paddingBottom: "1.25rem" }}
      >
        <div className="container">
          <div className="filter-bar" role="group" aria-label="案例分類篩選">
            {caseCategories.map((cat) => (
              <button
                key={cat.id}
                className={"chip filter-chip" + (filter === cat.id ? " filter-chip-active" : "")}
                onClick={() => setFilter(cat.id as Filter)}
                aria-pressed={filter === cat.id}
                style={{ position: "relative", overflow: "hidden" }}
              >
                {filter === cat.id && !reduced && (
                  <motion.span
                    className="filter-pill-bg"
                    layoutId="filter-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                <span style={{ position: "relative", zIndex: 1 }}>{cat.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Cases grid */}
      <section className="section">
        <div className="container">
          <div className="grid grid-3 cases-grid">
            <AnimatePresence mode="popLayout">
              {filtered.map((c) => (
                <CaseCard
                  key={c.id}
                  c={c}
                  onExpand={() => setExpanded(c.id)}
                />
              ))}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Detail sheet */}
      <AnimatePresence>
        {expandedCase && (
          <CaseDetail
            key={expandedCase.id}
            c={expandedCase}
            onClose={() => setExpanded(null)}
          />
        )}
      </AnimatePresence>

      {/* CTA */}
      <motion.section
        className="section"
        style={{ background: "var(--paper-warm)", textAlign: "center" }}
        initial={reduced ? undefined : { opacity: 0, y: 16 }}
        whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.4 }}
      >
        <div className="container">
          <div className="eyebrow" style={{ marginBottom: "0.5rem" }}>有類似需求？</div>
          <h2
            className="display"
            style={{ fontSize: "clamp(1.8rem, 3vw, 2.8rem)", margin: "0 0 1rem" }}
          >
            讓我們直接談
          </h2>
          <p className="lead" style={{ marginBottom: "1.5rem" }}>
            找不到類似案例？直接聯絡我們說明狀況。
          </p>
          <Link className="button button-red" href="/contact">
            聯絡店家
          </Link>{" "}
          <Link className="button" href="/booking">
            立即預約
          </Link>
        </div>
      </motion.section>
    </LayoutGroup>
  );
}
