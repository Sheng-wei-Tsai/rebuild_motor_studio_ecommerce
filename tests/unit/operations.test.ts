import { it, expect } from "vitest";
import {
  inventory,
  operate,
  manualStock,
  clearBays,
} from "@/lib/demo-operations";
import { newBook, type OrderCommand } from "@/lib/orders";
import { required, labelCode } from "@/lib/picking";
import { startShop, snapshot, minute, updateShop } from "@/lib/workshop";

function fixture() {
  const km = [12860, 8230];
  const state = {
    book: newBook(km),
    store: inventory(),
    demoId: "demo",
    expires: 60 * minute,
  };
  const shop = startShop(0);
  shop.ends = [0, 0, 0];
  shop.queue = [];
  const order = () => state.book.orders[0];
  const row = () => required(order(), state.store.materials)[0];
  const run = (op: OrderCommand["op"], args: Partial<OrderCommand> = {}) =>
    operate(
      state,
      shop,
      km,
      { op, id: order().id, version: order().log.length, ...args },
      0,
    );
  run("approve");
  return { state, shop, order, row, run, code: labelCode(row().material.sku) };
}
it("validates scanned material, prevents replay and deducts only the remainder", () => {
  const { state, run, row, code, order } = fixture();
  const count = state.store.movements.length;
  const version = order().log.length;
  expect(run("pick", { code: "other" })).toBeTruthy();
  expect(run("pick", { code })).toBe("");
  expect(run("pick", { code, version })).toBeTruthy();
  expect(run("pick", { code })).toMatch(/已領足/);
  expect(run("begin")).toBe("");
  expect(run("return", { code })).toBeTruthy();
  expect(state.store.movements.length).toBe(count + 1);
  expect(row().material.stockOnHand).toBe(15);
  expect(run("finish")).toBe("");
  expect(run("deliver")).toBe("");
  expect(row().material.stockOnHand).toBe(15);
});
it("returns stock on undo and pre-start cancellation only once", () => {
  const { run, code, row } = fixture();
  run("pick", { code });
  run("return", { code });
  expect(row().material.stockOnHand).toBe(16);
  expect(run("return", { code })).toBeTruthy();
  run("pick", { code });
  run("cancel");
  expect(row().material.stockOnHand).toBe(16);
  expect(run("cancel")).toBeTruthy();
});
it("rolls back all parts, notifications and bay when any material is short", () => {
  const { state, shop, order, run } = fixture();
  order().approved.push({ part: 3, qty: 7 });
  state.book.orderAlerts = true;
  const old = structuredClone({ state, shop });
  expect(run("begin")).toMatch(/庫存不足/);
  expect({ state, shop }).toEqual(old);
});
it("does not consume stock without a free bay", () => {
  const { shop, run, row } = fixture();
  shop.ends = [minute, minute, minute];
  expect(run("begin")).toMatch(/沒有空工位/);
  expect(row().material.stockOnHand).toBe(16);
});
it("syncs approval, pauses for extras, keeps busy past estimate and releases to the queue", () => {
  const { shop, run, row } = fixture();
  run("begin");
  expect(snapshot(shop, 0).bays[0]).toBe(45);
  expect(updateShop(shop, 0, "finish", 0, shop.revision)).toBe(false);
  expect(run("cancel")).toBeTruthy();
  expect(updateShop(shop, 0, "extend", 0, shop.revision)).toBe(false);
  expect(updateShop(shop, 0, "reset", 0, shop.revision)).toBe(false);
  const extra = { items: [{ part: 0, qty: 1 }] };
  run("extra", extra);
  expect(snapshot(shop, 0).states[0]).toBe("pending");
  run("reject");
  expect(row().material.stockOnHand).toBe(15);
  run("extra", extra);
  run("approve");
  expect(row().material.stockOnHand).toBe(14);
  expect(snapshot(shop, 0).bays[0]).toBe(60);
  shop.ends[0] = 0;
  expect(snapshot(shop, 0).states[0]).toBe("working");
  shop.ends[1] = shop.ends[2] = 20 * minute;
  shop.queue = [12];
  run("finish");
  expect(snapshot(shop, 0)).toMatchObject({
    waiting: 0,
    bays: [12, 20, 20],
    states: ["demo", "demo", "demo"],
  });
});
it("protects stock against stale writes and frees expired or logged-out bays", () => {
  const { shop, run, state } = fixture();
  const input = {
    id: "universal-wurth-10w40",
    type: "purchase" as const,
    qty: 1,
    order: "",
    version: state.store.movements.length,
  };
  expect(manualStock(state, input, 0)).toBe("");
  expect(manualStock(state, input, 0)).toBeTruthy();
  run("begin");
  expect(snapshot(structuredClone(shop), state.expires).states[0]).toBe("free");
  clearBays(shop, state.demoId, 0);
  expect(snapshot(shop, 0).states[0]).toBe("free");
});
