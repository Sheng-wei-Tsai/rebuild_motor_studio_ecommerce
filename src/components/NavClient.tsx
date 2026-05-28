"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/", label: "首頁 / Home" },
  { href: "/new", label: "新車 / New", highlight: true },
  { href: "/services", label: "服務 / Services" },
  { href: "/cases", label: "案例 / Cases" },
  { href: "/shop", label: "商店 / Shop" },
  { href: "/used-bikes", label: "二手車 / Used" },
  { href: "/booking", label: "預約 / Book" },
  { href: "/about", label: "關於 / About" },
  { href: "/contact", label: "聯絡 / Contact" },
];

export function NavClient() {
  const pathname = usePathname();

  return (
    <nav className="primary-nav" aria-label="Primary">
      {navItems.map((item) => {
        const isActive =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={isActive ? "nav-link nav-link--active" : "nav-link"}
            style={
              item.highlight && !isActive
                ? { color: "var(--red)" }
                : undefined
            }
          >
            {item.label}
          </Link>
        );
      })}
      <Link className="button button-red" href="/booking">
        立即預約
      </Link>
    </nav>
  );
}
