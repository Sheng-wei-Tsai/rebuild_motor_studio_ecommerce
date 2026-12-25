"use client";

import { togglePin } from "@/lib/parts-search/habits";
import { changeHabits } from "@/lib/parts-search/useHabits";

/** A shorter list would end above the screen; bring its start back under the search box. */
export function toListStart(id: string) {
  const start = document.getElementById(id);
  if (start && start.getBoundingClientRect().top < 0) start.scrollIntoView({ behavior: "instant" });
}

/** `id` is a brand and part number, see partRef. */
export function Star({ id, name, on }: { id: string; name: string; on: boolean }) {
  return <button type="button" className="qx-star" aria-pressed={on} aria-label={`釘在常用：${name}`} onClick={() => changeHabits((h) => togglePin(h, id))}>{on ? "★" : "☆"}</button>;
}
