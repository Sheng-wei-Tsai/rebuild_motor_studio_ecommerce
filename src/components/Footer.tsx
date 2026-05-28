import Link from "next/link";
import { contentDecisions, shopInfo } from "@/lib/data";
import { Logo } from "@/components/Logo";

export function Footer() {
  const unresolvedCount = contentDecisions.filter((item) => item.status === "needs-confirmation").length;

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
          <div className="eyebrow" style={{ color: "var(--brass)" }}>Launch Decisions</div>
          <p style={{ lineHeight: 1.8 }}>
            {unresolvedCount} content items still need confirmation before launch.
          </p>
          <Link href="/about#content-decisions" style={{ color: "var(--brass)" }}>
            Review decisions
          </Link>
        </div>
      </div>
    </footer>
  );
}
