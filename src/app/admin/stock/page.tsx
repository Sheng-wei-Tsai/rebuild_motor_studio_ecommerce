import { readPack } from "@/lib/parts-search/file";
import StockDesk from "./StockDesk";

export default async function StockPage() {
  return <StockDesk pack={await readPack()} />;
}
