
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
        </div>
      </div>
    </footer>
  );
}
