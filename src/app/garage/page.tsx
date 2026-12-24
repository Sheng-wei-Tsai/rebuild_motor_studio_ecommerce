import { requireDemo } from "@/lib/demo-gate";
import Garage from "./Garage";

export default async function Page() {
  await requireDemo();
  return <Garage />;
}
