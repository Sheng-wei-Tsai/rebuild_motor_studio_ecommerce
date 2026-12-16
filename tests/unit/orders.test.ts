import { it, expect } from "vitest";
import { changeOrder, newBook, total, type OrderCommand } from "@/lib/orders";
const km = [13500, 8800];
function demo() {
  const book = newBook(km);
  const order = book.orders[0];
  const run = (op: OrderCommand["op"], args: Partial<OrderCommand> = {}) =>
    changeOrder(book, km, {
      id: order.id,
      version: order.log.length,
      op,
      ...args,
    });
  return { order, book, run };
}
it("prevents skipped, stale, duplicate and post-delivery transitions", () => {
  const { order, run } = demo();
  expect(order.km).toBe(km[0]);
  expect(run("begin")).toBeTruthy();
  expect(run("approve")).toBe("");
  expect(run("begin", { version: 1 })).toBeTruthy();
  expect(run("begin")).toBe("");
  expect(run("photo", { photo: 0 })).toBe("");
  expect(run("photo", { photo: 0 })).toBeTruthy();
  expect(run("deliver")).toBeTruthy();
  expect(run("finish")).toBe("");
  expect(run("deliver")).toBe("");
  expect(run("cancel")).toBeTruthy();
  expect(order.stage).toBe("done");
});
it("calculates prices on the server and preserves the original after rejecting extras", () => {
  const { order, book, run } = demo();
  book.orderAlerts = true;
  run("approve");
  run("begin");
  expect(total(order.approved)).toBe(1050);
  expect(run("extra", { items: [{ part: 2, qty: 1 }] })).toBe("");
  expect(run("finish")).toBeTruthy();
  expect(run("reject")).toBe("");
  expect(order.stage).toBe("working");
  expect(total(order.approved)).toBe(1050);
  run("extra", { items: [{ part: 0, qty: 1 }] });
  run("approve");
  expect(order.approved).toHaveLength(2);
  expect(total(order.approved)).toBe(1500);
  book.orderAlerts = false;
  const count = book.alerts.length;
  run("finish");
  expect(book.alerts).toHaveLength(count);
  expect(book.alerts.map((a) => a.text).join("")).not.toMatch(/HFD|1500|13500/);
});
it("allows revision and rejects malformed or conflicting quotes", () => {
  const { order, run, book } = demo();
  run("reject");
  expect(order.stage).toBe("revise");
  expect(run("approve")).toBeTruthy();
  for (const items of [
    [],
    [{ part: 0, qty: 0 }],
    [{ part: 99, qty: 1 }],
    [{ part: 0, qty: 1.1 }],
    [
      { part: 0, qty: 1 },
      { part: 0, qty: 2 },
    ],
  ]) {
    expect(run("quote", { items })).toBeTruthy();
  }
  const items = [{ part: 1, qty: 2 }];
  expect(run("quote", { items })).toBe("");
  expect(run("create", { bike: 0, items })).toBeTruthy();
  expect(run("create", { bike: 1, items })).toBe("");
  expect(book.orders).toHaveLength(2);
  expect(run("cancel")).toBe("");
  expect(run("approve")).toBeTruthy();
});
