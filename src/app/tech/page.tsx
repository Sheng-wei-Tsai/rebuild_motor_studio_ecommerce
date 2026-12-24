import { Orders } from "@/components/Orders";
import { requireDemo } from "@/lib/demo-gate";
export const metadata = { title: "技師工作單", robots: { index: false } };
export default async function Page() {
  await requireDemo();
  return <Orders role="tech" />;
}
