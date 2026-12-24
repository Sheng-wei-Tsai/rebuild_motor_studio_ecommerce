import type { Metadata } from "next";
import { BikePage, bikeMetadata } from "@/lib/vehicles/page";

// 已售出 and 下架 must show on the next visit.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return bikeMetadata("used", (await params).id);
}

export default async function Page({ params }: Props) {
  return <BikePage kind="used" id={(await params).id} />;
}
