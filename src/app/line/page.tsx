import { requireDemo } from "@/lib/demo-gate";
import LineMenu from "./LineMenu";

export default async function Page() {
  await requireDemo();
  return <LineMenu />;
}
