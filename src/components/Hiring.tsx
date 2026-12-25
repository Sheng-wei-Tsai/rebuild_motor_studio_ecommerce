import Link from "next/link";
import { shopInfo } from "@/lib/data";
import { shopPhotos } from "@/lib/photos";
import { directionsUrl } from "@/lib/hours";
import { ShopPhoto } from "./Photos";
import "./hiring.css";

export function HiringStrip({ en = false }: { en?: boolean }) {
  return <aside className="steel hiring-strip">
    <div className="container">
      <h2>{en ? "We’re hiring motorcycle technicians" : "好發達招募專業機車技師"}</h2>
      <Link className="button" href={en ? "/en/careers" : "/careers"}>{en ? "Explore the role" : "了解工作與應徵方式"}　→</Link>
    </div>
  </aside>;
}

export function Careers({ en = false }: { en?: boolean }) {
  return <article className="wall lit jobs-page" lang={en ? "en" : "zh-Hant"}>
    <div className="container hiring-layout">
      <div>
        <p className="workshop-tag">HAOFADA　/　TIANMU</p>
        <h1>{en ? "We’re hiring motorcycle technicians" : <>招募專業<br/>機車技師</>}</h1>
        <p>{en ? "Join our workshop in Tianmu, Taipei. We work on everyday scooters and classic Vespas, from routine servicing to full rebuilds." : "在台北天母，我們照顧每天通勤的速克達，也接手老偉士的整修。好發達正在找有機車維修實務經驗的技師加入。"}</p>
        <div className="job-sheet enamel">
          <h2>{en ? "How to apply" : "怎麼應徵？"}</h2>
          <p>{en ? "Call during opening hours and ask about the technician opening. Tell us which models you know best and about a repair you handled. Ask about pay, shifts and the interview before visiting." : "營業時間來電，說明想應徵機車技師。聊聊你熟悉的車種、擅長的工項，還有一個你親手解決的維修案例。薪資、班別和面談時間請直接向店裡確認。"}</p>
          {en && <p lang="zh-Hant">您好，我想應徵機車技師，請問方便約時間聊聊嗎？</p>}
          <a className="button button-call" href={shopInfo.telHref}>{en ? "Call " : "應徵專線 "}{shopInfo.phone}</a>
          <p><a href={directionsUrl} target="_blank" rel="noreferrer">{en ? shopInfo.addressEn : shopInfo.addressCn} ↗</a></p>
        </div>
        <Link className="text-link" href={en ? "/en/cases" : "/cases"}>{en ? "See our workshop projects" : "先看看我們做過的車"}　→</Link>
      </div>
      <figure><ShopPhoto photo={{...shopPhotos.bench, alt:en ? "A technician at the Haofada workbench in Tianmu" : shopPhotos.bench.alt}} sizes="(max-width:800px) 95vw, 46vw" loading="eager" />
      <figcaption>{en ? "The workbench at our Tianmu shop" : "天母店內，師傅正在工作台整理零件。"}</figcaption></figure>
    </div>
  </article>;
}
