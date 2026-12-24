import { Logo } from "@/components/Logo";
import { NavClient } from "@/components/NavClient";
import { shopInfo } from "@/lib/data";
import { hours } from "@/lib/hours";

export function Header() {
  return (
    <>
      <section className="shop-band steel" aria-label="營業時間與電話">
        <div className="container">
          <ul>
            <li>平日 {hours(shopInfo.hoursWeekday)}</li>
            <li>週六 {hours(shopInfo.hoursSaturday)}，週日{shopInfo.hoursSunday}</li>
          </ul>
          <a href={shopInfo.telHref} aria-label={`致電門市 ${shopInfo.phone}`}>{shopInfo.phone}</a>
        </div>
      </section>
      <header className="site-header">
        <div className="container site-header-inner">
          <Logo />
          <NavClient />
        </div>
      </header>
    </>
  );
}
