import Link from "next/link";
import { shopInfo } from "@/lib/data";
import { Logo } from "@/components/Logo";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container grid grid-3">
        <div>
          <Logo />
          <p style={{ color: "var(--brass)", fontFamily: "var(--f-display)", marginBottom: 0 }}>
            {shopInfo.taglineEn}
          </p>
        </div>
        <div>
          <div className="eyebrow" style={{ color: "var(--brass)" }}>Visit</div>
          <p style={{ lineHeight: 1.8 }}>
            {shopInfo.addressCn}
            <br />
            {shopInfo.addressEn}
          </p>
        </div>
        <div>
          <div className="eyebrow" style={{ color: "var(--brass)" }}>門市電話</div>
          <p><a href={shopInfo.telHref}>{shopInfo.phone}</a></p>
          平日 {shopInfo.hoursWeekday} · 週六 {shopInfo.hoursSaturday}
          <p><Link href="/guide">保養指南</Link></p>
          <p><Link href="/check">車款規格與症狀快篩</Link></p>
          <p><Link href="/admin">店主工作台（模擬）</Link></p>
        </div>
      </div>
    </footer>
  );
}
