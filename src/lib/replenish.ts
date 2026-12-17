import { changeStock, type Inventory } from "./demo-stock";
import { day, type Visit } from "./ledger";
import type { Order } from "./orders";
import { closed } from "./orders";
import { required, supplyIds } from "./picking";
import type { MaterialPart } from "@/types/materials";

export type Purchase = {
  id: string;
  materialId: string;
  qty: number;
  status: "ordered" | "received";
  createdAt: number;
  eta: number;
};
export type Status = "shortage" | "belowSafety" | "reorder" | "ok";
export type ReplenishRow = ReturnType<typeof replenishment>["rows"][number];

const WINDOW = 28;
const z = 1.65; // about 95% service level

export function dailyUsage(
  materials: MaterialPart[],
  visits: Visit[],
  movements: Inventory["movements"],
  now: number,
) {
  const start = now - WINDOW * day;
  const usage = new Map<string, number[]>(
    materials.map((m) => [m.id, Array(WINDOW).fill(0)]),
  );
  const add = (id: string | null, at: number, qty: number) => {
    const row = id && usage.get(id);
    if (!row || at <= start || at > now) return;
    row[Math.min(WINDOW - 1, Math.floor((at - start) / day))] += qty;
  };
  visits.forEach((v) =>
    v.items.forEach((i) => add(supplyIds[i.part], v.at, i.qty)),
  );
  movements.forEach((m) => {
    const at = Date.parse(m.happenedAt);
    if (m.type === "sale") add(m.materialId, at, m.quantity);
    else if (m.type === "adjustment" && m.quantity < 0 && m.note !== undefined)
      add(m.materialId, at, -m.quantity);
  });
  return usage;
}

// Demand already promised: booked oil changes, approved but unpicked parts,
// and parts on quotes awaiting the rider.
export function reserved(
  materials: MaterialPart[],
  orders: Order[],
  bookedOil: number,
) {
  const out = new Map<string, number>();
  const add = (id: string | null, qty: number) =>
    id && out.set(id, (out.get(id) ?? 0) + qty);
  add(supplyIds[0], bookedOil);
  orders
    .filter((o) => !closed(o))
    .forEach((o) => {
      required(o, materials).forEach((r) => add(r.material.id, r.qty - r.picked));
      o.pending.forEach((i) => add(supplyIds[i.part], i.qty));
    });
  return out;
}

export function replenishment(
  store: Inventory,
  visits: Visit[],
  orders: Order[],
  bookedOil: number,
  purchases: Purchase[],
  now: number,
) {
  const usage = dailyUsage(store.materials, visits, store.movements, now);
  const held = reserved(store.materials, orders, bookedOil);
  const rows = store.materials.map((m) => {
    const series = usage.get(m.id)!;
    const mean = series.reduce((s, x) => s + x, 0) / WINDOW;
    const sd = Math.sqrt(
      series.reduce((s, x) => s + (x - mean) ** 2, 0) / WINDOW,
    );
    const lead = Math.max(1, m.supplierLeadDays);
    const safety = Math.ceil(z * sd * Math.sqrt(lead));
    const rop = Math.max(m.reorderPoint, Math.ceil(mean * lead) + safety);
    const hold = held.get(m.id) ?? 0;
    const onOrder = purchases
      .filter((p) => p.materialId === m.id && p.status === "ordered")
      .reduce((s, p) => s + p.qty, 0);
    const free = m.stockOnHand - hold;
    const position = free + onOrder;
    const suggest =
      position <= rop
        ? Math.max(m.reorderQuantity, Math.ceil(rop + mean * 14 - position))
        : 0;
    const status: Status =
      position <= 0
        ? "shortage"
        : free < safety
          ? "belowSafety"
          : position <= rop
            ? "reorder"
            : "ok";
    return {
      id: m.id,
      name: m.nameCn,
      sku: m.sku,
      unit: m.unit,
      supplier: m.supplierName,
      lead,
      onHand: m.stockOnHand,
      reserved: hold,
      onOrder,
      mean: Math.round(mean * 100) / 100,
      safety,
      rop,
      suggest,
      cost: suggest * m.costTwd,
      daysLeft: mean > 0 ? Math.max(0, Math.floor(free / mean)) : null,
      status,
    };
  });
  const rank = { shortage: 0, belowSafety: 1, reorder: 2, ok: 3 };
  rows.sort(
    (a, b) => rank[a.status] - rank[b.status] || b.mean - a.mean || a.onHand - b.onHand,
  );
  return {
    rows,
    flagged: rows.filter((r) => r.status !== "ok").length,
    budget: rows.reduce((s, r) => s + r.cost, 0),
  };
}

export const statusLabel = {
  shortage: "缺貨風險",
  belowSafety: "低於安全庫存",
  reorder: "建議補貨",
  ok: "充足",
} as const;

// Simulated purchase orders. Nothing is sent to a supplier.
export function purchase(
  store: Inventory,
  purchases: Purchase[],
  input: { op?: unknown; id?: unknown; qty?: unknown; version?: unknown },
  now: number,
) {
  if (input.version !== purchases.length + store.movements.length)
    return "補貨狀態已更新，請重新確認";
  if (input.op === "order") {
    const m = store.materials.find((x) => x.id === input.id);
    const qty = input.qty;
    if (!m || typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > 999)
      return "請確認材料與數量（1–999）";
    if (purchases.some((p) => p.materialId === m.id && p.status === "ordered"))
      return "此材料已有未到貨的採購單";
    if (purchases.length >= 40) return "示範採購單已達上限";
    purchases.push({
      id: "PO-" + String(101 + purchases.length),
      materialId: m.id,
      qty,
      status: "ordered",
      createdAt: now,
      eta: now + Math.max(1, m.supplierLeadDays) * day,
    });
    return "";
  }
  if (input.op === "receive") {
    const p = purchases.find((x) => x.id === input.id);
    if (!p || p.status !== "ordered") return "找不到未到貨的採購單";
    const result = changeStock(store, p.materialId, "purchase", p.qty, p.id, new Date(now));
    if (typeof result === "string") return result;
    store.materials = result.materials;
    store.movements = result.movements;
    p.status = "received";
    return "";
  }
  return "不支援此補貨操作";
}
