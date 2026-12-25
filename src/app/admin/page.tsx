import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import Image from "next/image";
import { SiteLink } from "@/components/SiteLink";
import { WorkshopBoard } from "@/components/WorkshopBoard";
import { demoEnabled } from "@/lib/demo-gate";
import { DeskStatus } from "./DeskStatus";
import "./owner-home.css";

export const metadata: Metadata = { title: "店主工作台", robots: { index: false } };

const tools = [
  ["bookings", "預約與客戶", "M7 3v4m10-4v4M3 10h18M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3M9 15l2 2 4-4"],
  ["quote", "現場估價", "M5 21V3h14v18l-3.5-2-3.5 2-3.5-2L5 21M9 8h6m-6 4h4"],
  ["stock", "料號與本機庫存", "M12 2 2.8 7v10l9.2 5 9.2-5V7L12 2ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5v4"],
  ["manuals", "原廠手冊查詢", "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M6 9h2m8 0h2M6 13h2m8 0h2"],
  ["journal", "維修日誌後台", "M9 5l1-2h4l2 3h4q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2h4l1-1ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"],
  ["vehicles", "二手車、新車、手機登入", "M8 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm14 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM5 17h8l4-8M4 10h6m-2 0-3 7m8-13h3l3 13M8 10l5 7"],
  ["marketing", "評論與免費流量", "M4 4h16a1 1 0 0 1 1 1v12H9l-6 4V5q0-1 1-1Zm4 9v-2m4 2V8m4 5V6"],
] as const;

function Icon({ path }: { path: string }) {
  return <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}

function Scooter() {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 120" className="owner-scooter">
      <ellipse cx="102" cy="108" rx="92" ry="4" fill="#192332" opacity=".1" />
      <g stroke="#23262c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        {[44,154].map(x => <g key={x}>
          <circle cx={x} cy="90" r="18" fill="#272930"/>
          <circle cx={x} cy="90" r="11" fill="#f9f6ef" />
          <circle cx={x} cy="90" r="6" fill="#a9b1b7"/>
        </g>)}
        <path d="M44 90 61 37M51 77l-7 13" strokeWidth="6"/>
        <path d="M44 90 61 37" stroke="#c1c6cb" strokeWidth="2"/>
        <path d="M156 93h-46l-5-8h46q10 0 5 8Z" fill="#a4a9b1"/>
        <path d="M117 90h26m-40-2-6 15h-6M65 30l8-17 8-2" fill="none"/>
        <ellipse cx="81" cy="10" rx="6" ry="4" fill="#eee"/>
        <path d="M16 84Q21 63 48 65q15 1 17 14l-20-1Z" fill="#e52b38"/>
        <path d="M27 75q8-7 21-6" fill="none" stroke="#ffb9ac"/>
        <path d="M57 31Q41 46 49 60l24 30h41q19-12 65-9l3-14q-7-15-32-18l-34 2-14 30H79Q53 53 69 34Z" fill="#cb152b"/>
        <path d="M60 37q-15 17 2 30l12 17" fill="none" stroke="#ff8f8a"/>
        <path d="M75 85h30m-8 5h16" fill="none"/>
        <path d="m179 67 8 2-2 10h-7" fill="#ffb248"/>
        <path d="M101 44q1-6 14-5l41 2q11 0 10 9l-47 3q-16 2-18-9Z" fill="#292a30"/>
        <path d="M109 44h48" stroke="#707179"/>
        <path d="M112 82q1-25 32-25 31 1 36 24-30-5-68 1Z" fill="#ec303c"/>
        <path d="M121 68q12-12 37-5" fill="none" stroke="#ffaea5"/>
        <path d="M133 71h16m-18 4h16M160 49h22m-14 0 5 8" />
        <path d="M48 22q20-4 23 11l-14 3-10-2Z" fill="#e52938"/>
        <ellipse cx="47" cy="28" rx="4" ry="7" fill="#fff3ba"/>
        <path d="m61 28 18 3" strokeWidth="5"/>
      </g>
    </svg>
  );
}

function Shortcuts({ items }: { items: readonly (typeof tools)[number][] }) {
  return items.map(([slug, label, path]) => (
    <Link key={slug} href={`/admin/${slug}`} aria-label={`${label} →`}>
      <span><Icon path={path} /></span>{label}
      <Icon path="m9 6 6 6-6 6" />
    </Link>
  ));
}

export default async function Owner() {
  await connection();
  const demo = demoEnabled();
  return (
    <div className="hub owner-home">
      <div className="owner-bar">
        <Image src="/assets/sign.svg" alt="" width={42} height={36} loading="eager" />
        好發達車業
        <SiteLink href="/">回官網 <Icon path="M6 18 18 6M6 6h12v12" /></SiteLink>
      </div>
      <div className="owner-panel">
        <div className="owner-title">
          <div><span>SHOP DESK</span><h1>店主工作台</h1></div>
          <Scooter />
        </div>
        <DeskStatus />
      </div>
      <nav aria-label="店主工具" className="owner-tools">
        <section><h2>常用工具</h2><div className="owner-grid"><Shortcuts items={tools.slice(0, 4)} /></div></section>
        <section><h2>門市管理</h2><div className="owner-list"><Shortcuts items={tools.slice(4)} /></div></section>
      </nav>
      {demo && (
        <>
          <h2>店主模擬版</h2>
          <div className="pills">
            <Link className="action" href="/admin/insights">顧客行為分析 →</Link>
            <Link className="action" href="/admin/orders">數位工單 →</Link>
            <Link className="action" href="/admin/materials">材料庫存 →</Link>
          </div>
          <p>工位由此伺服器的示範訪客共用，每 5 秒同步。請勿用於正式營運。</p>
          <WorkshopBoard owner />
        </>
      )}
    </div>
  );
}
