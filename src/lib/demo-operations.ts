import { changeOrder, type OrderBook, type OrderCommand } from "./orders";
import { changeStock, type Inventory, type Change } from "./demo-stock";
import { labelCode, minutes, required } from "./picking";
import { materialParts, materialMovements } from "./materials-data";
import { minute, snapshot, type Shop } from "./workshop";
import type { MaterialPart } from "@/types/materials";

export function inventory(): Inventory {
  function demo(
    id: string,
    name: string,
    sku: string,
    category: "brake" | "filter",
  ): MaterialPart {
    return {
      id,
      nameCn: name,
      nameEn: "Demo",
      sku,
      category,
      brand: "UNIVERSAL",
      stockOnHand: 5,
      location: "D-01",
      reorderPoint: 2,
      reorderQuantity: 5,
      sourceStatus: "needs-verification",
      oemPartNumber: "模擬專用",
      sourceUrl: "",
      image: category === "brake" ? "brake-pad" : "air-filter",
      unit: "set",
      costTwd: 0,
      retailTwd: 0,
      supplierName: "示範供應商",
      supplierLeadDays: 1,
      fitments: [],
    };
  }
  return {
    materials: [
      ...structuredClone(materialParts),
      demo("demo-filter", "示範空氣濾芯", "DEMO-AIR", "filter"),
      demo("demo-pads", "示範煞車皮", "DEMO-BRK", "brake"),
    ],
    movements: structuredClone(materialMovements),
  };
}
export type OperationState = {
  book: OrderBook;
  store: Inventory;
  demoId: string;
  expires: number;
};
export type StockRequest = {
  id: string;
  type: Change;
  qty: number;
  order: string;
  version: number;
};
export function manualStock(
  state: OperationState,
  input: StockRequest,
  now: number,
) {
  if (!input || input.version !== state.store.movements.length)
    return "庫存已變更，請確認後再試";
  if (typeof input.order !== "string" || /^HFD-/i.test(input.order))
    return "系統工單請從數位工單領料，避免重複扣庫";
  const result = changeStock(
    state.store,
    input.id,
    input.type,
    input.qty,
    input.order,
    new Date(now),
  );
  if (typeof result === "string") return result;
  state.store = result;
  return "";
}
export function clearBays(shop: Shop, session: string, now: number) {
  shop.leases.forEach((lease, i) => {
    if (lease?.session === session) {
      shop.leases[i] = null;
      shop.ends[i] = now;
      shop.revision++;
    }
  });
  snapshot(shop, now);
}
// All mutations are synchronous. Publish the new order, inventory and bay only after every check passes.
export function operate(
  state: OperationState,
  shop: Shop,
  mileage: number[],
  cmd: OrderCommand,
  now: number,
) {
  const book = structuredClone(state.book);
  const next = structuredClone(shop);
  snapshot(next, now);
  const order = book.orders.find((o) => o.id === cmd.id);
  const before = order?.stage;
  const scanned = cmd.op === "pick" || cmd.op === "return";
  if (scanned) {
    if (
      !order ||
      order.stage !== "approved" ||
      order.log.length !== cmd.version ||
      order.log.length >= 60
    )
      return "工單已更新，請重新確認";
  } else {
    const issue = changeOrder(book, mileage, cmd);
    if (issue) return issue;
  }
  let store = state.store;
  if (order && cmd.op !== "create") {
    const starting = cmd.op === "begin";
    const extra = before === "extra" && cmd.op === "approve";
    const reverse = cmd.op === "return" || cmd.op === "cancel";
    if (scanned || starting || extra || reverse) {
      const all = required(order, store.materials);
      const targets = scanned
        ? all.filter((row) => labelCode(row.material.sku) === cmd.code)
        : all;
      if (scanned && !targets.length) return "這個標籤不屬於本張工單的核准材料";
      for (const { material, qty, picked } of targets) {
        const amount = reverse ? picked : qty - picked;
        if (!amount) {
          if (scanned)
            return reverse ? "尚未領用此材料" : "已領足，不會重複扣庫";
          continue;
        }
        const result = changeStock(
          store,
          material.id,
          reverse ? "purchase" : "use",
          amount,
          order.id,
          new Date(now),
        );
        if (typeof result === "string")
          return (
            material.nameCn +
            " 庫存不足，需要 " +
            amount +
            "，現有 " +
            material.stockOnHand +
            "。本次未扣庫。"
          );
        store = result;
        const move = store.movements[store.movements.length - 1];
        if (reverse) {
          move.type = "adjustment";
          move.note = "工單退料";
        } else move.note = scanned ? "QR 領料" : "工單自動領料";
        (order.picked ??= {})[material.id] = reverse ? 0 : qty;
        order.log.push({
          at: now,
          note: move.note + " · " + material.nameCn + " × " + amount,
        });
      }
    }
    if (starting) {
      const i = next.ends.findIndex((end, i) => end <= now && !next.leases[i]);
      if (i === -1) return "目前沒有空工位，請等待空位後再開工。本次未扣庫。";
      order.bay = i;
      next.leases[i] = {
        session: state.demoId,
        order: order.id,
        expires: state.expires,
        waiting: false,
      };
      next.ends[i] = now + minutes(order.approved) * minute;
      next.revision++;
    } else if (before === "working" || before === "extra") {
      const i = order.bay;
      if (
        i === undefined ||
        next.leases[i]?.session !== state.demoId ||
        next.leases[i]?.order !== order.id
      )
        return "工位狀態已變更，請重新確認";
      if (cmd.op === "finish") {
        next.ends[i] = now;
        next.leases[i] = null;
        delete order.bay;
        snapshot(next, now);
      } else {
        next.leases[i]!.waiting = order.stage === "extra";
        if (extra) {
          const original = state.book.orders.find((o) => o.id === order.id)!;
          next.ends[i] = Math.min(
            now + 1440 * minute,
            next.ends[i] + minutes(original.pending) * minute,
          );
        }
      }
      next.revision++;
    }
  }
  state.store = store;
  state.book = book;
  Object.assign(shop, next);
  return "";
}
