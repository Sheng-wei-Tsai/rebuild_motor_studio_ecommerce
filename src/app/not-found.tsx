import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Lettering } from "@/components/Lettering";
import { shopInfo } from "@/lib/data";
import "./not-found.css";

export const metadata: Metadata = { title: "找不到這一頁" };

export default function NotFound() {
  return (
    <section className="lacquer missing">
      <Image src="/chest/empty.webp" alt="" width={1462} height={1125} sizes="(max-width:899px) 100vw, 56vw" loading="eager" />
      <div>
        <h1 className="vh">找不到這一頁</h1>
        <div className="missing-title"><Lettering id="missing" first /></div>
        <p>網址可能打錯，或這一頁已經移除。要修車的話，直接來電最快。</p>
        <div className="button-row">
          <a className="button button-call" href={shopInfo.telHref}>打電話 {shopInfo.phone}</a>
          <Link className="button button-plain" href="/">回首頁</Link>
        </div>
      </div>
    </section>
  );
}
