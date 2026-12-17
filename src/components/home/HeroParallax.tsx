"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

const slides = [
  ["/assets/workshop.jpg", "騎得順心，", "安心隨行", "從日常保養到老車修復，把每一台車當成自己的。", "探索服務", "#services", "機車維修保養"],
  ["/cases/carburetor-maintenance/03.jpg", "拆開細看，", "找出原因", "一具閒置五年的化油器，從拆解到重新調校。", "看維修紀錄", "/cases?work=carburetor-maintenance", "化油器保養"],
  ["/cases/gsr-frame-restoration/01.jpg", "留下回憶，", "重拾手感", "跟著師傅走進工位，看一台 GSR 的車架修復過程。", "看修復紀錄", "/cases?work=gsr-frame-restoration", "車架修復"],
];

export function HeroParallax() {
  const [index, setIndex] = useState(0);
  const [image, title, end, copy, label, href, caption] = slides[index];
  return (
    <section className="workshop" aria-label="好發達車業服務精選">
      <Image key={image} src={image} alt="" fill sizes="(max-width: 700px) 1300px, 100vw" priority />
      <div className="container">
        <div className="story" aria-live="polite">
          <div className="stamp">TIANMU, TAIPEI　/　EST. 2017</div>
          <h1>{title}<br/>{end}<em>。</em></h1>
          <p>{copy}</p>
          <div className="actions">
            <Link className="action" href="/booking">立即預約 <span>→</span></Link>
            <Link className="action outline" href={href}>{label} <span>{index ? "↗" : "↓"}</span></Link>
          </div>
        </div>
        <div className="slidebar">
          {[-1, 1].map(step => (
            <button key={step} type="button" aria-label={step === 1 ? "下一張" : "上一張"}
              onClick={() => setIndex((index + step + slides.length) % slides.length)}>
              <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                <path d={step === 1 ? "M7 3l7 7-7 7" : "M13 3l-7 7 7 7"}/>
              </svg>
            </button>
          ))}
          <b>0{index + 1}</b><div><i style={{width: (index + 1) * 100 / slides.length + "%"}}/></div>03
          <small>HFD　/　{caption}</small>
        </div>
      </div>
    </section>
  );
}
