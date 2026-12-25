import type { Metadata } from "next";
import { Join } from "./Join";

export const metadata: Metadata = { title: "加入這支手機", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function JoinPage() {
  return <Join />;
}
