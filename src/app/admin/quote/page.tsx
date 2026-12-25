import type { Metadata } from "next";
import { QuoteAdmin } from "./QuoteAdmin";

export const metadata: Metadata = {
  title: "現場估價",
  robots: { index: false, follow: false },
};

export default function QuotePage() {
  return <QuoteAdmin />;
}
