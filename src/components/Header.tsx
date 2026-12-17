import { Logo } from "@/components/Logo";
import { NavClient } from "@/components/NavClient";

export function Header() {
  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Logo />
        <NavClient />
      </div>
    </header>
  );
}
