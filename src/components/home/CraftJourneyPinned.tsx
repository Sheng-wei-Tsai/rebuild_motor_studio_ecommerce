"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  motion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import {
  useIsMobile,
  useReducedMotionFallback,
} from "./useReducedMotionFallback";

type CraftJourneyPinnedProps = {
  frames: string[];
};

const CAPTIONS: Array<{ tc: string; en: string }> = [
  { tc: "冷卻液排放", en: "Coolant drain" },
  { tc: "冷卻液補充", en: "Coolant refill" },
  { tc: "機油排放", en: "Oil drain" },
  { tc: "機油濾芯更換", en: "Oil filter swap" },
  { tc: "機油補注", en: "Oil refill" },
  { tc: "空氣濾清器", en: "Air filter" },
  { tc: "火星塞檢查", en: "Spark plug check" },
  { tc: "普利珠檢查", en: "Variator weights" },
  { tc: "傳動皮帶", en: "Drive belt" },
  { tc: "滾輪組", en: "Roller set" },
  { tc: "傳動箱蓋", en: "Drive cover" },
  { tc: "前煞車油", en: "Front brake fluid" },
  { tc: "後煞車油", en: "Rear brake fluid" },
  { tc: "制動排氣", en: "Brake bleed" },
  { tc: "螺絲扭力", en: "Torque check" },
  { tc: "路試準備", en: "Pre-test" },
  { tc: "路試完成", en: "Road test complete" },
];

export function CraftJourneyPinned({ frames }: CraftJourneyPinnedProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionFallback();
  const isMobile = useIsMobile();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });

  if (reduce || frames.length === 0) {
    return <CraftJourneyStatic frames={frames} />;
  }

  const total = frames.length;
  const vhPerFrame = isMobile ? 40 : 60;
  const wrapperHeight = `${total * vhPerFrame}vh`;

  return (
    <section
      ref={ref}
      aria-labelledby="craft-heading"
      style={{
        background: "var(--ink)",
        color: "var(--cream)",
        height: wrapperHeight,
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
        <motion.div
          aria-hidden
          style={{
            background: "var(--brass)",
            height: 2,
            left: 0,
            position: "absolute",
            scaleX: scrollYProgress,
            top: 0,
            transformOrigin: "0 0",
            width: "100%",
            zIndex: 5,
          }}
        />

        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(ellipse at 50% 60%, rgba(184,145,92,0.10), transparent 70%)",
          }}
        />

        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {frames.map((src, i) => (
            <FrameLayer
              key={src}
              src={src}
              alt={`Vespa GTS300 大保養 步驟 ${i + 1}`}
              priority={i < 2}
              progress={scrollYProgress}
              index={i}
              total={total}
            />
          ))}
        </div>

        <div
          className="container"
          style={{
            alignItems: "flex-end",
            display: "flex",
            flexWrap: "wrap",
            gap: "1.5rem",
            height: "100%",
            justifyContent: "space-between",
            paddingBottom: "clamp(2rem, 6vh, 4rem)",
            paddingTop: "clamp(2rem, 6vh, 4rem)",
            pointerEvents: "none",
            position: "relative",
            zIndex: 3,
          }}
        >
          <div style={{ maxWidth: "32ch" }}>
            <div className="eyebrow" style={{ color: "var(--brass)" }}>
              Fig.II · A major service
            </div>
            <h2
              id="craft-heading"
              className="display"
              style={{
                color: "var(--cream)",
                fontSize: "clamp(2rem, 4vw, 3.4rem)",
                lineHeight: 1.05,
                margin: "0.4rem 0 0.4rem",
              }}
            >
              一台 Vespa，
              <br />
              十七道工序。
            </h2>
            <div
              className="display-en"
              style={{
                color: "var(--brass)",
                fontSize: "clamp(1.05rem, 2.2vw, 1.5rem)",
              }}
            >
              One scooter. Seventeen steps. No shortcuts.
            </div>
          </div>

          <CaptionDisplay progress={scrollYProgress} total={total} />
        </div>
      </div>
    </section>
  );
}

function FrameLayer({
  src,
  alt,
  priority,
  progress,
  index,
  total,
}: {
  src: string;
  alt: string;
  priority: boolean;
  progress: MotionValue<number>;
  index: number;
  total: number;
}) {
  const step = 1 / total;
  const peak = (index + 0.5) * step;
  const fadeIn = Math.max(0, peak - step * 0.7);
  const fadeOut = Math.min(1, peak + step * 0.7);
  const isLast = index === total - 1;

  const opacity = useTransform(
    progress,
    isLast
      ? [fadeIn, peak, 1]
      : [fadeIn, peak, fadeOut],
    isLast ? [0, 1, 1] : [0, 1, 0],
  );

  return (
    <motion.div
      aria-hidden={!priority}
      style={{
        inset: 0,
        opacity,
        position: "absolute",
      }}
    >
      <Image
        src={src}
        alt={alt}
        fill
        priority={priority}
        sizes="(max-width: 768px) 100vw, 90vw"
        style={{
          objectFit: "contain",
          objectPosition: "center",
        }}
      />
    </motion.div>
  );
}

function CaptionDisplay({
  progress,
  total,
}: {
  progress: MotionValue<number>;
  total: number;
}) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const unsub = progress.on("change", (v) => {
      const next = Math.min(
        CAPTIONS.length - 1,
        Math.max(0, Math.round(v * (total - 1))),
      );
      setStepIndex((prev) => (prev === next ? prev : next));
    });
    return unsub;
  }, [progress, total]);

  const cap = CAPTIONS[stepIndex] ?? CAPTIONS[0];

  return (
    <div
      style={{
        background: "rgba(20,17,14,0.65)",
        backdropFilter: "blur(6px)",
        border: "1px solid rgba(184,145,92,0.4)",
        minWidth: "min(280px, 100%)",
        padding: "0.9rem 1.1rem",
        pointerEvents: "auto",
      }}
    >
      <div
        className="eyebrow"
        style={{ color: "var(--brass)", marginBottom: "0.4rem" }}
      >
        Step · {String(stepIndex + 1).padStart(2, "0")} /{" "}
        {String(CAPTIONS.length).padStart(2, "0")}
      </div>
      <div
        style={{
          color: "var(--cream)",
          fontFamily: "var(--f-serif)",
          fontSize: "clamp(1.4rem, 3vw, 2rem)",
          fontWeight: 700,
          lineHeight: 1.2,
        }}
      >
        {cap.tc}
      </div>
      <div
        className="display-en"
        style={{
          color: "rgba(244,239,230,0.7)",
          fontSize: "clamp(0.9rem, 1.6vw, 1.15rem)",
          marginTop: "0.25rem",
        }}
      >
        {cap.en}
      </div>
    </div>
  );
}

function CraftJourneyStatic({ frames }: { frames: string[] }) {
  if (frames.length === 0) return null;
  const picks = Array.from(
    new Set([0, Math.floor(frames.length / 2), frames.length - 1]),
  );

  return (
    <section
      aria-labelledby="craft-heading-static"
      style={{
        background: "var(--ink)",
        color: "var(--cream)",
        padding: "clamp(2rem, 6vw, 4rem) 0",
      }}
    >
      <div className="container">
        <div className="eyebrow" style={{ color: "var(--brass)" }}>
          Fig.II · A major service
        </div>
        <h2
          id="craft-heading-static"
          className="display"
          style={{
            color: "var(--cream)",
            fontSize: "clamp(2rem, 4vw, 3.2rem)",
            margin: "0.4rem 0 1.5rem",
          }}
        >
          一台 Vespa，十七道工序。
        </h2>
        <div className="grid grid-3" style={{ gap: "1rem" }}>
          {picks.map((i) => {
            const cap = CAPTIONS[i] ?? CAPTIONS[0];
            return (
              <article
                key={i}
                style={{
                  background: "rgba(244,239,230,0.06)",
                  padding: "0.85rem",
                }}
              >
                <div
                  style={{
                    aspectRatio: "4/3",
                    marginBottom: "0.75rem",
                    position: "relative",
                  }}
                >
                  <Image
                    src={frames[i]}
                    alt={`Step ${i + 1}`}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    style={{ objectFit: "cover" }}
                  />
                </div>
                <div className="eyebrow" style={{ color: "var(--brass)" }}>
                  Step {String(i + 1).padStart(2, "0")}
                </div>
                <div
                  style={{
                    fontFamily: "var(--f-serif)",
                    fontSize: "1.1rem",
                    marginTop: "0.25rem",
                  }}
                >
                  {cap.tc}
                </div>
                <div
                  style={{
                    color: "rgba(244,239,230,0.7)",
                    fontSize: "0.9rem",
                  }}
                >
                  {cap.en}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
