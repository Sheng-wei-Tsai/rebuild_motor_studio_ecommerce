import { recordMaterialSale } from "./materials";
import type { MaterialPart, MaterialMovement } from "@/types/materials";
export type Inventory = {
  materials: MaterialPart[];
  movements: MaterialMovement[];
};
export type Change = "sale" | "purchase" | "adjustment" | "use";
export function changeStock(
  store: Inventory,
  id: string,
  type: Change,
  amount: number,
  order: string,
  now: Date,
) {
  const part = store.materials.find((m) => m.id === id);
  if (!part || !["sale", "purchase", "adjustment", "use"].includes(type))
    return "請選擇材料與操作";
  if (
    !Number.isInteger(amount) ||
    amount < (type === "adjustment" ? 0 : 1) ||
    amount > 9999
  )
    return "請確認數量，最多四位整數";
  if (!/^[a-zA-Z0-9-]{0,30}$/.test(order)) return "工單號僅限英數或連字號";
  if (type === "sale") {
    const sale = recordMaterialSale(
      store.materials,
      store.movements,
      { materialId: id, quantity: amount, serviceOrderId: order },
      now,
    );
    if (!sale.ok) return "庫存不足，請確認數量";
    return { materials: sale.materials, movements: sale.movements };
  }
  const delta =
    type === "adjustment"
      ? amount - part.stockOnHand
      : type === "use"
        ? -amount
        : amount;
  if (delta === 0) return "盤點與帳面相同，不需調整";
  if (part.stockOnHand + delta < 0) return "庫存不足，請確認數量";
  const movement: MaterialMovement = {
    id: crypto.randomUUID(),
    materialId: id,
    type: type === "use" ? "adjustment" : type,
    quantity: delta,
    happenedAt: now.toISOString(),
    unitPriceTwd: part.costTwd,
    serviceOrderId: order,
    note: type === "use" ? "維修領料" : undefined,
  };
  return {
    materials: store.materials.map((m) =>
      m === part ? { ...m, stockOnHand: m.stockOnHand + delta } : m,
    ),
    movements: [...store.movements, movement],
  };
}
