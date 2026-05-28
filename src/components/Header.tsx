import { shopInfo } from "@/lib/data";
import { Logo } from "@/components/Logo";
import { NavClient } from "@/components/NavClient";

export function Header() {
  return (
    <>
      <div className="site-top-strip">
        <div className="container">
          <span style={{ color: "var(--line)" }}>Open now · {shopInfo.hoursWeekday}</span>
          <span>Est. {shopInfo.established} · Tianmu · Snap-on · Würth</span>
          <span>{shopInfo.phone}</span>
        </div>
      </div>
      <header className="site-header">
        <div className="container site-header-inner">
          <Logo />
          <NavClient />
        </div>
      </header>
    </>
  );
}
