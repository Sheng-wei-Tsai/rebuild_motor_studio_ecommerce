"use client";

import { useMemo, useSyncExternalStore } from "react";
import { HABITS_KEY, readHabits, type Habits } from "./habits";

// Read once and kept here, because the pages ask with every keystroke. localStorage can be missing
// or full (private browsing): then what is kept here lasts as long as the page.
let kept: string | null | undefined;
const listeners = new Set<() => void>();
const read = () => {
  if (kept === undefined) {
    try {
      kept = window.localStorage.getItem(HABITS_KEY);
    } catch {
      kept = null;
    }
  }
  return kept;
};
const otherTab = (e: StorageEvent) => {
  if (e.key !== HABITS_KEY && e.key !== null) return;
  kept = undefined;
  listeners.forEach((tell) => tell());
};
const listen = (tell: () => void) => {
  if (!listeners.size) window.addEventListener("storage", otherTab);
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
    if (!listeners.size) {
      window.removeEventListener("storage", otherTab);
      kept = undefined; // nobody hears about changes now
    }
  };
};

/** What is stored now, for an order that must not change while someone is looking at it. */
export const habitsNow = () => readHabits(read());

export function changeHabits(change: ((h: Habits) => Habits) | null) {
  kept = change ? JSON.stringify(change(habitsNow())) : null;
  try {
    if (kept === null) window.localStorage.removeItem(HABITS_KEY);
    else window.localStorage.setItem(HABITS_KEY, kept);
  } catch {
    // Kept above.
  }
  listeners.forEach((tell) => tell());
}

export function useHabits(): Habits {
  const text = useSyncExternalStore(listen, read, () => null);
  return useMemo(() => readHabits(text), [text]);
}

const still = () => () => {};
/** False on the server and for the first render in the browser, which have to be the same. */
export const useInBrowser = () => useSyncExternalStore(still, () => true, () => false);
