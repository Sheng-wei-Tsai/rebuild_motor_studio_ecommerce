import { paired } from "@/lib/languages";
import { HiringStrip } from "@/components/Hiring";
import type { Metadata } from "next";
import Link from "next/link";
import { LetteredHeading, Lettering } from "@/components/Lettering";
import { ShopPhoto } from "@/components/Photos";
import { shopInfo } from "@/lib/data";
import { shopPhotos } from "@/lib/photos";
import "./about.css";

export const metadata: Metadata = {
  alternates: paired("/about"),
  title: "關於我們",
  description: "好發達車業的創店經過、使用的工具與機油，以及天母店內的樣子。",
};

export default function AboutPage() {
  return (
    <>
      <section className="wall lit about-top">
        <div className="container">
          <LetteredHeading id="about" text="關於好發達" />
          <p className="about-story">{shopInfo.founderHistory}</p>
          <ShopPhoto photo={shopPhotos.door} sizes="(max-width:899px) 100vw, 700px" loading="eager" />
          {/* the same sentence, as the two years it is about */}
          <p className="about-year" aria-hidden="true"><b>2002</b>學藝</p>
          <p className="about-year about-own" aria-hidden="true"><b>2017</b>開店</p>
        </div>
      </section>
      <section className="lacquer about-motto" aria-labelledby="motto">
        <div className="container">
          <h2 id="motto"><span className="vh">{shopInfo.mottoCn}</span><Lettering id="motto" /></h2>
          <ShopPhoto photo={shopPhotos.lift} sizes="(max-width:899px) 100vw, 620px" />
        </div>
      </section>
      <section className="steel about-tools" aria-labelledby="tools">
        <div className="container">
          <div>
            <h2 id="tools">工具和機油</h2>
            <p>{shopInfo.tools}</p>
            <div className="button-row">
              <Link className="button" href="/services">看服務項目</Link>
              <Link className="button button-plain" href="/cases">查看施工案例</Link>
            </div>
          </div>
          <figure className="photo">
            <ShopPhoto photo={shopPhotos.shelves} sizes="(max-width:899px) 100vw, 720px" />
            <figcaption>店裡的零件架。</figcaption>
          </figure>
        </div>
      </section>
      <HiringStrip />
    </>
  );
}
