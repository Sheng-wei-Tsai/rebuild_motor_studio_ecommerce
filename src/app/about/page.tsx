import type { Metadata } from "next";
import Link from "next/link";
import { ShopPhoto } from "@/components/Photos";
import { shopInfo } from "@/lib/data";
import { shopPhotos } from "@/lib/photos";
import "./about.css";

export const metadata: Metadata = {
  title: "關於我們",
  description: "好發達車業的創店經過、使用的工具與機油，以及天母店內的樣子。",
};

export default function AboutPage() {
  return (
    <div className="container about">
      <figure className="photo about-door">
        <ShopPhoto photo={shopPhotos.door} sizes="(max-width:899px) 100vw, 640px" loading="eager" />
      </figure>
      <div className="about-text">
        <h1>關於好發達</h1>
        <p className="about-story">{shopInfo.founderHistory}</p>
        <p>店裡修車的原則是{shopInfo.mottoCn}。</p>
        <p><Link className="text-link" href="/cases">看店裡修過的車</Link></p>
      </div>
      <figure className="photo about-bench">
        <ShopPhoto photo={shopPhotos.bench} sizes="(max-width:899px) 100vw, 480px" />
      </figure>
      <div className="about-tools">
        <h2>工具和機油</h2>
        <p>{shopInfo.tools}</p>
        <figure className="photo">
          <ShopPhoto photo={shopPhotos.shelves} sizes="(max-width:899px) 100vw, 640px" />
          <figcaption>店裡的零件架。</figcaption>
        </figure>
      </div>
    </div>
  );
}
