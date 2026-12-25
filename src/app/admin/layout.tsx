import { FreshCheck } from "@/components/admin/FreshCheck";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<FreshCheck /></>;
}
