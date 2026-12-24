import type { Metadata } from "next";
import Link from "next/link";
import { shopInfo } from "@/lib/data";

export const metadata: Metadata = { title: "找不到這一頁" };

export default function NotFound() {
  return (
    <section className="container page-head">
      <h1>找不到這一頁</h1>
      <p>網址可能打錯，或這一頁已經拿掉了。要修車的話，直接打電話最快。</p>
      <div className="button-row">
        <a className="button button-call" href={shopInfo.telHref}>打電話 {shopInfo.phone}</a>
        <Link className="button button-plain" href="/">回首頁</Link>
      </div>
    </section>
  );
}
