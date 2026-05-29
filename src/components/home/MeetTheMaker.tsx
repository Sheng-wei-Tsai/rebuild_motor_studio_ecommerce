"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useReducedMotionFallback } from "./useReducedMotionFallback";

const PHOTO_PRIMARY = "/assets/owner/191031-0001_orig.jpg";
const PHOTO_FAMILY = "/assets/owner/191031-0003_orig.jpg";
const PHOTO_VESPA = "/assets/owner/191031-0002_orig.jpg";

const VALUES = [
  {
    label: "工具",
    en: "Tools",
    tc: "用 Snap-on，因為車也值得好工具。",
    enLine: "Snap-on, because your bike deserves good tools.",
  },
  {
    label: "機油",
    en: "Oil",
    tc: "用 Würth 德國機油，跟自己的車一樣。",
    enLine: "Würth German oil — same as I use on mine.",
  },
  {
    label: "全程",
    en: "Every step",
    tc: "從進到出，我自己看著。",
    enLine: "Check-in to road test. I watch every step.",
  },
] as const;

export function MeetTheMaker() {
  const reduce = useReducedMotionFallback();

  const reveal = reduce
    ? {}
    : ({
        initial: { opacity: 0, y: 30 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.25 },
        transition: { duration: 0.65, ease: "easeOut" as const },
      } as const);

  return (
    <section
      aria-labelledby="maker-heading"
      style={{
        background: "var(--paper)",
        padding: "clamp(3rem, 8vw, 6rem) 0",
      }}
    >
      <div className="container">
        <motion.header
          {...reveal}
          style={{ marginBottom: "clamp(2rem, 4vw, 3rem)", maxWidth: "44ch" }}
        >
          <div className="eyebrow">The Maker · 認識師傅</div>
          <h2
            id="maker-heading"
            className="display"
            style={{
              fontSize: "clamp(2rem, 4.4vw, 3.6rem)",
              lineHeight: 1.1,
              margin: "0.5rem 0 0.6rem",
            }}
          >
            十六歲開始修車。
            <br />
            到現在，還是想把每一台修好。
          </h2>
          <div
            className="display-en"
            style={{
              color: "var(--ink-soft)",
              fontSize: "clamp(1.1rem, 2.2vw, 1.55rem)",
            }}
          >
            Started at sixteen. Still want to fix every one.
          </div>
        </motion.header>

        <div
          style={{
            display: "grid",
            gap: "clamp(1rem, 2vw, 1.5rem)",
            gridTemplateColumns: "minmax(0, 1.15fr) minmax(0, 0.85fr)",
          }}
        >
          <motion.figure
            {...reveal}
            style={{
              margin: 0,
              position: "relative",
            }}
          >
            <div
              style={{
                aspectRatio: "4/5",
                overflow: "hidden",
                position: "relative",
                border: "1.5px solid var(--ink)",
              }}
            >
              <Image
                src={PHOTO_PRIMARY}
                alt="師傅在工作台前用 Snap-on 工具整理零件 — the maker at the bench"
                fill
                sizes="(max-width: 768px) 100vw, 55vw"
                style={{ objectFit: "cover", objectPosition: "center" }}
              />
            </div>
            <figcaption
              className="eyebrow"
              style={{
                background: "var(--ink)",
                bottom: "0.9rem",
                color: "var(--cream)",
                fontSize: "0.7rem",
                left: "0.9rem",
                letterSpacing: "0.18em",
                padding: "0.4rem 0.7rem",
                position: "absolute",
                pointerEvents: "none",
              }}
            >
              Bench work · 2017 →
            </figcaption>
          </motion.figure>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "clamp(1rem, 2vw, 1.5rem)",
            }}
          >
            <motion.figure
              {...(reduce
                ? {}
                : ({
                    initial: { opacity: 0, y: 30 },
                    whileInView: { opacity: 1, y: 0 },
                    viewport: { once: true, amount: 0.3 },
                    transition: {
                      duration: 0.6,
                      delay: 0.1,
                      ease: "easeOut" as const,
                    },
                  } as const))}
              style={{
                margin: 0,
                position: "relative",
              }}
            >
              <div
                style={{
                  aspectRatio: "4/3",
                  overflow: "hidden",
                  position: "relative",
                  border: "1.5px solid var(--ink)",
                }}
              >
                <Image
                  src={PHOTO_FAMILY}
                  alt="師傅與孩子在店門口 — a quiet moment at the shop entrance"
                  fill
                  sizes="(max-width: 768px) 100vw, 35vw"
                  style={{ objectFit: "cover", objectPosition: "center 35%" }}
                />
              </div>
              <figcaption
                className="eyebrow"
                style={{
                  background: "var(--ink)",
                  bottom: "0.7rem",
                  color: "var(--cream)",
                  fontSize: "0.7rem",
                  left: "0.7rem",
                  letterSpacing: "0.18em",
                  padding: "0.35rem 0.6rem",
                  position: "absolute",
                }}
              >
                Family · 家
              </figcaption>
            </motion.figure>

            <motion.figure
              {...(reduce
                ? {}
                : ({
                    initial: { opacity: 0, y: 30 },
                    whileInView: { opacity: 1, y: 0 },
                    viewport: { once: true, amount: 0.3 },
                    transition: {
                      duration: 0.6,
                      delay: 0.18,
                      ease: "easeOut" as const,
                    },
                  } as const))}
              style={{
                margin: 0,
                position: "relative",
              }}
            >
              <div
                style={{
                  aspectRatio: "4/3",
                  overflow: "hidden",
                  position: "relative",
                  border: "1.5px solid var(--ink)",
                }}
              >
                <Image
                  src={PHOTO_VESPA}
                  alt="師傅蹲下檢查偉士牌排氣管 — checking a Vespa exhaust"
                  fill
                  sizes="(max-width: 768px) 100vw, 35vw"
                  style={{ objectFit: "cover", objectPosition: "center" }}
                />
              </div>
              <figcaption
                className="eyebrow"
                style={{
                  background: "var(--ink)",
                  bottom: "0.7rem",
                  color: "var(--cream)",
                  fontSize: "0.7rem",
                  left: "0.7rem",
                  letterSpacing: "0.18em",
                  padding: "0.35rem 0.6rem",
                  position: "absolute",
                }}
              >
                Old Vespa · 老偉士
              </figcaption>
            </motion.figure>
          </div>
        </div>

        <motion.blockquote
          {...reveal}
          style={{
            borderLeft: "3px solid var(--red)",
            color: "var(--ink-soft)",
            fontFamily: "var(--f-serif)",
            fontSize: "clamp(1.2rem, 2.4vw, 1.65rem)",
            lineHeight: 1.7,
            margin: "clamp(2rem, 4vw, 3rem) 0 0",
            maxWidth: "52ch",
            padding: "0.4rem 0 0.4rem 1.4rem",
          }}
        >
          「我從十六歲開始學修車。三十年了，拆引擎還是像拆禮物。」
          <footer
            style={{
              color: "var(--gray-oil)",
              fontFamily: "var(--f-mono)",
              fontSize: "0.78rem",
              letterSpacing: "0.16em",
              marginTop: "0.9rem",
              textTransform: "uppercase",
            }}
          >
            — Owner, Haofada Motor Studio · 好發達 師傅
          </footer>
        </motion.blockquote>

        <motion.ul
          {...reveal}
          style={{
            display: "grid",
            gap: "1rem",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
            listStyle: "none",
            margin: "clamp(2rem, 4vw, 3rem) 0 0",
            padding: 0,
          }}
        >
          {VALUES.map((v) => (
            <li
              key={v.label}
              className="card"
              style={{
                background: "var(--cream)",
                padding: "1rem",
              }}
            >
              <div
                className="display-en"
                style={{
                  color: "var(--red)",
                  fontSize: "1.1rem",
                  letterSpacing: "0.1em",
                  marginBottom: "0.5rem",
                }}
              >
                {v.en}
              </div>
              <h3
                style={{
                  fontFamily: "var(--f-serif)",
                  fontSize: "1.05rem",
                  fontWeight: 700,
                  lineHeight: 1.55,
                  margin: "0 0 0.4rem",
                }}
              >
                {v.tc}
              </h3>
              <p
                style={{
                  color: "var(--ink-soft)",
                  fontSize: "0.88rem",
                  lineHeight: 1.6,
                  margin: 0,
                }}
              >
                {v.enLine}
              </p>
            </li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}
