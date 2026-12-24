import { Orders } from "@/components/Orders";
import { requireDemo } from "@/lib/demo-gate";
export default async function Page() {
  await requireDemo();
  return <Orders role="rider" />;
}
