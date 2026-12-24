"use client";

import { useSyncExternalStore } from "react";

const part = (day: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", ...options }).format(day);
/** The date in Taipei as text, so that it only changes at midnight there. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
/** Someone who comes back to an open page tomorrow finds tomorrow's sheet. */
function whenSeenAgain(changed: () => void) {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
}

function Sheet({ date, className }: { date: Date; className: string }) {
  const weekday = part(date, { weekday: "long" });
  return (
    <span className={`leaf ${className}`} data-sunday={weekday === "星期日" || undefined}>
      <span><b>{part(date, { month: "numeric" }).replace("月", "")}</b>月</span>
      <b className="leaf-day">{part(date, { day: "numeric" }).replace("日", "")}</b>
      <span>{weekday}</span>
    </span>
  );
}

/** The top sheet of the calendar, and tomorrow's underneath. The server cannot know the visitor's day, so it leaves a question on the sheet. */
export function Leaf() {
  const day = useSyncExternalStore(whenSeenAgain, today, () => "");
  if (!day) return <span className="leaves" aria-hidden="true"><span className="leaf leaf-blank"><span>哪天</span><span>方便？</span></span></span>;
  const noon = new Date(`${day}T12:00:00+08:00`);
  return (
    <span className="leaves" aria-hidden="true">
      <Sheet className="leaf-next" date={new Date(noon.getTime() + 864e5)} />
      <Sheet className="leaf-top" date={noon} />
    </span>
  );
}
