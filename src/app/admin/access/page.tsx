import type { Metadata } from "next";
import { Access } from "./Access";

export const metadata: Metadata = { title: "誰能登入", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function AccessPage() {
  return <Access />;
}
