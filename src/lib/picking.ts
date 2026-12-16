import type { Order } from "./orders";
import type { MaterialPart } from "@/types/materials";
// Demonstration consumption only. Generic parts deliberately carry no OEM fitment.
export const supplyIds = [
  "universal-wurth-10w40",
  null,
  "demo-filter",
  "demo-pads",
  "universal-ngk-cr7hsa",
  "universal-maxxis-9090-10",
];
export const duration = [15, 30, 10, 25, 15, 30];
export function minutes(items: Order["approved"]) {
  return items.reduce((sum, line) => sum + duration[line.part] * line.qty, 0);
}
export function required(order: Order, materials: MaterialPart[]) {
  return order.approved.flatMap((line) => {
    const id = supplyIds[line.part];
    if (!id) return [];
    const material = materials.find((m) => m.id === id);
    if (!material) throw Error("Missing demo material");
    return [{ material, qty: line.qty, picked: order.picked?.[id] ?? 0 }];
  });
}
export const labelCode = (sku: string) => "HFD-PART:1:" + sku;
