import Image from "next/image";
import Link from "next/link";
import type { Case } from "@/lib/cases-data";

export function EvidenceGrid({ cases }: { cases: Case[] }) {
  return (
    <section className="section projects">
      <div className="container">
        <div className="stamp">WORKSHOP STORIES</div>
        <div className="section-title">
          <h2>職人案例</h2>
          <Link href="/cases">全部案例　↗</Link>
        </div>
        <div className="grid grid-4">
          {cases.map(item => (
            <Link key={item.id} href={"/cases?work=" + item.id}>
              <div><Image src={item.images[0]} alt="" fill sizes="(max-width:860px) 90vw, 25vw" /></div>
              <h3>{item.title}　↗</h3>
              {item.images.length} 張工序照片
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
