"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { highlight } from "./fold";

/** Typed by hand, the fastest keys are about 60 ms apart. A scanner sends them within a few. */
const SCANNER_MS = 35;

/**
 * The search field of the parts pages. It reports every keystroke, except a syllable that is still
 * being composed (注音, 倉頡), and calls `onEnter` for Enter, a phone's search key or a scanner.
 */
export function SearchBox({ id, label, placeholder, hits, value, onText, onEnter }: {
  id: string; label: string; placeholder: string;
  /** Element id of the results, for the arrow keys. */
  hits: string;
  value: string;
  onText: (text: string) => void;
  /** Returns true when it took something, so the next scan or word replaces this one. */
  onEnter: (text: string) => boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null); // what the field shows while composing
  const composing = useRef("");
  const imeKey = useRef(false);
  const keys = useRef<number[]>([]);

  return (
    <form role="search" className="ps-search" onSubmit={(e) => {
      e.preventDefault();
      // The Enter that ends a composition chooses a character, not a result.
      if (imeKey.current || !input.current) return;
      const times = keys.current;
      const scanned = times.length >= 4 && (times.at(-1)! - times[0]) / (times.length - 1) < SCANNER_MS;
      keys.current = [];
      const took = onEnter(input.current.value);
      if (took || scanned) input.current.select();
      else input.current.blur(); // puts the phone keyboard away
    }}>
      <label className="vh" htmlFor={id}>{label}</label>
      <input ref={input} id={id} type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={60}
        placeholder={placeholder} value={draft ?? value}
        onCompositionStart={(e) => {
          composing.current = "";
          setDraft(e.currentTarget.value);
        }}
        onCompositionUpdate={(e) => { composing.current = e.data; }}
        onCompositionEnd={(e) => {
          setDraft(null);
          onText(e.currentTarget.value);
        }}
        onChange={(e) => {
          const text = e.target.value;
          // Android composes plain letters and digits too; those are searched at once.
          if ((e.nativeEvent as InputEvent).isComposing && !/^[\x20-\x7e]+$/.test(composing.current)) return setDraft(text);
          setDraft((d) => (d === null ? d : text));
          onText(text);
        }}
        onKeyDown={(e) => {
          const ime = e.nativeEvent.isComposing || e.keyCode === 229;
          imeKey.current = ime && e.key === "Enter";
          if (ime) return;
          if (e.key.length === 1) keys.current = [...(e.timeStamp - (keys.current.at(-1) ?? 0) > 200 ? [] : keys.current), e.timeStamp];
          if (e.key === "ArrowDown") {
            const first = document.getElementById(hits)?.querySelector<HTMLElement>("[data-hit]");
            if (first) {
              e.preventDefault();
              first.focus();
            }
          }
        }} />
      {value || draft ? <button type="button" onClick={() => { setDraft(null); onText(""); input.current?.focus(); }}>清除</button> : null}
    </form>
  );
}

/** For the element around the results: arrows move, Escape goes back to the field, Enter ticks. */
export function hitKeys(input: string) {
  return (e: KeyboardEvent<HTMLElement>) => {
    const at = (e.target as HTMLElement).closest<HTMLElement>("[data-hit]");
    if (!at) return;
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-hit]")];
    const i = all.indexOf(at);
    const field = document.getElementById(input);
    const to = e.key === "ArrowDown" ? all[i + 1] : e.key === "ArrowUp" ? all[i - 1] ?? field : e.key === "Escape" ? field : null;
    if (to) {
      e.preventDefault();
      to.focus();
    } else if (e.key === "Enter" && at instanceof HTMLInputElement) {
      e.preventDefault();
      at.click();
    }
  };
}

/** The printed text with what was found marked. */
export function Marked({ text, words }: { text: string; words: string[] }): ReactNode {
  if (!words.length) return text;
  return highlight(text, words).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text));
}

/** The first rows are drawn with the keystroke. The rest follow when the end of the list comes near. */
export const FIRST_ROWS = 7;
export const MORE_ROWS = 60;

export function More({ as: Tag = "li", onNear }: { as?: "li" | "div"; onNear: () => void }) {
  const end = useRef<HTMLDivElement>(null);
  const near = useRef(onNear);
  useEffect(() => { near.current = onNear; });
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) near.current(); }, { rootMargin: "1000px" });
    seen.observe(end.current!);
    return () => seen.disconnect();
  }, []);
  return <Tag ref={end as never} className="ps-more" aria-hidden="true" />;
}

/** The same function on every render, so rows that did not change are not drawn again. */
export function useSteady<A extends unknown[]>(work: (...args: A) => void): (...args: A) => void {
  const latest = useRef(work);
  useEffect(() => { latest.current = work; });
  return useCallback((...args: A) => latest.current(...args), []);
}
