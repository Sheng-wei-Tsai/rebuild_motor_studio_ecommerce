"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { isEnglish } from "@/lib/languages";
import { Logo } from "@/components/Logo";
import { NavClient } from "@/components/NavClient";
import { shopInfo } from "@/lib/data";
import { hours } from "@/lib/hours";

export function Header() {
  const en = isEnglish(usePathname());
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-Hant";
  }, [en]);
  return (
    <>
      <section lang={en ? "en" : "zh-Hant"} className="shop-band steel" aria-label={en ? "Hours and phone" : "營業時間與電話"}>
        <div className="container">
          <ul>
            <li>{en ? "Mon–Fri" : "平日"} {hours(shopInfo.hoursWeekday)}</li>
            <li>{en ? "Sat" : "週六"} {hours(shopInfo.hoursSaturday)}{en ? " · Sun closed" : "，週日公休"}</li>
          </ul>
          <a href={shopInfo.telHref} aria-label={`${en ? "Call" : "致電門市"} ${shopInfo.phone}`}>{shopInfo.phone}</a>
        </div>
      </section>
      <header lang={en ? "en" : "zh-Hant"} className="site-header">
        <div className="container site-header-inner">
          <Logo en={en} />
          <NavClient />
        </div>
      </header>
    </>
  );
}
