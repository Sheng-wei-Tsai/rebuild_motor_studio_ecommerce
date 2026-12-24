import { requireDemo } from "@/lib/demo-gate";
import Insights from "./Insights";

export default async function Page() {
  await requireDemo();
  return <Insights />;
}
