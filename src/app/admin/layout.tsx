import { connection } from "next/server";
import { FreshCheck } from "@/components/admin/FreshCheck";
import { OwnDocument } from "@/components/admin/OwnDocument";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Rendered per visit: its scripts carry this visit's nonce (src/proxy.ts).
  await connection();
  return <>{children}<FreshCheck /><OwnDocument /></>;
}
