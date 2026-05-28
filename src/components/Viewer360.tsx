"use client";

import { useEffect, useRef, useState } from "react";

const PX_PER_FRAME = 28;

export function Viewer360({ frames, alt }: { frames: string[]; alt: string }) {
  const n = frames.length;
  const [idx, setIdx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const dragRef = useRef<{ startX: number; startIdx: number } | null>(null);

  // Preload all frames
  useEffect(() => {
    frames.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, [frames]);

  // Mouse drag
  const onMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startIdx: idx };
    setDragging(true);
    setInteracted(true);
  };

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const delta = dragRef.current.startX - e.clientX;
      const offset = Math.round(delta / PX_PER_FRAME);
      setIdx(((dragRef.current.startIdx + offset) % n + n) % n);
    };
    const onUp = () => {
      setDragging(false);
      dragRef.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [dragging, n]);

  // Touch drag
  const onTouchStart = (e: React.TouchEvent) => {
    dragRef.current = { startX: e.touches[0].clientX, startIdx: idx };
    setInteracted(true);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    e.preventDefault();
    if (!dragRef.current) return;
    const delta = dragRef.current.startX - e.touches[0].clientX;
    const offset = Math.round(delta / PX_PER_FRAME);
    setIdx(((dragRef.current.startIdx + offset) % n + n) % n);
  };

  const onTouchEnd = () => {
    dragRef.current = null;
  };

  return (
    <div
      onMouseDown={onMouseDown}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        cursor: dragging ? "grabbing" : "grab",
        userSelect: "none",
        touchAction: "none",
        background: "transparent",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={frames[idx]}
        alt={alt}
        draggable={false}
        style={{
          display: "block",
          filter: "drop-shadow(0 6px 18px rgba(0,0,0,0.16))",
          height: "100%",
          objectFit: "contain",
          pointerEvents: "none",
          position: "relative",
          width: "100%",
          zIndex: 1,
        }}
      />

      {!interacted && (
        <div
          style={{
            position: "absolute",
            bottom: 8,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <span
            style={{
              background: "rgba(20,17,14,0.55)",
              color: "#f0e9da",
              borderRadius: 999,
              padding: "3px 12px",
              fontSize: "0.62rem",
              fontFamily: "var(--f-mono)",
              letterSpacing: "0.08em",
            }}
          >
            ↔ 360°
          </span>
        </div>
      )}

      <div
        style={{
          position: "absolute",
          top: 6,
          right: 8,
          fontSize: "0.55rem",
          fontFamily: "var(--f-mono)",
          color: "rgba(20,17,14,0.35)",
          pointerEvents: "none",
        }}
      >
        {idx + 1} / {n}
      </div>
    </div>
  );
}
