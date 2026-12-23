import type { Metadata } from "next";
import { siteUrl } from "@/lib/line/client";
import { JournalAdmin } from "./JournalAdmin";

export const metadata: Metadata = {
  title: "維修日誌後台",
  robots: { index: false, follow: false },
};

export default async function JournalAdminPage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft } = await searchParams;
  return (
    <JournalAdmin focus={typeof draft === "string" ? draft : undefined} bookingUrl={`${siteUrl()}/booking`} />
  );
}
