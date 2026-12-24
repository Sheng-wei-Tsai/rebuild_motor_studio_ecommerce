import type { Metadata } from "next";
import { VehicleAdmin } from "./VehicleAdmin";

export const metadata: Metadata = { title: "二手車、新車與手機發文", robots: { index: false, follow: false } };

export default async function VehicleAdminPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return <VehicleAdmin focus={typeof id === "string" ? id : undefined} />;
}
