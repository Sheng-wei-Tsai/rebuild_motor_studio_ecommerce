import { describe, it, expect } from "vitest";
import { applyEvent, newMember } from "@/lib/demo-line";
import { estimateWait, quietSlots } from "@/lib/queue";
import { minute, snapshot, startShop, updateShop } from "@/lib/workshop";
import { changeStock } from "@/lib/demo-stock";
import { materialParts } from "@/lib/materials-data";
import { acceptsDemo } from "@/lib/demo-request";

describe("garage demo", () => {
  it("requires opt-in, stops on unsubscribe, sends only once per cycle", () => {
    const m = newMember();
    applyEvent(m, "subscribe", 0);
    expect(m.reminder).toBe(false);
    applyEvent(m, "bind", 0);
    applyEvent(m, "mileage", 0, 13000);
    expect(m.inbox).toHaveLength(0);
    applyEvent(m, "subscribe", 0);
    applyEvent(m, "check", 0);
    expect(m.inbox).toHaveLength(1);
    applyEvent(m, "stop", 0);
    applyEvent(m, "mileage", 1, 9000);
    expect(m.inbox).toHaveLength(1);
    applyEvent(m, "unbind", 0);
    expect(m).toMatchObject({ linked: false, reminder: false, inbox: [] });
    applyEvent(m, "bind", 0);
    applyEvent(m, "subscribe", 0);
    expect(m.inbox).toHaveLength(2);
  });
  it("rejects mileage rollback and invalid bikes", () => {
    const m = newMember();
    applyEvent(m, "mileage", 0, 12);
    applyEvent(m, "mileage", 0, Infinity);
    applyEvent(m, "mileage", -1, 99999);
    expect(m).toEqual(newMember());
  });
  it("checks origin even for same-site requests", () => {
    const request = (origin: string) =>
      new Request("https://garage.example/", {
        headers: {
          host: "garage.example",
          origin,
          "Content-Type": "application/json; charset=utf-8",
        },
      });
    expect(acceptsDemo(request("https://garage.example"))).toBe(true);
    expect(acceptsDemo(request("https://other.example"))).toBe(false);
  });
  it("allocates a FIFO queue across bays without mutating inputs", () => {
    const bays = [12, 28, 45];
    expect(estimateWait(bays, [25, 30])).toBe(37);
    expect(estimateWait(bays, [])).toBe(12);
    expect(bays).toEqual([12, 28, 45]);
    expect(() => estimateWait([], [])).toThrow();
    expect(() => estimateWait([Infinity], [])).toThrow();
    expect(
      quietSlots([
        { hour: 13, wait: 3 },
        { hour: 11, wait: 3 },
        { hour: 10, wait: 8 },
        { hour: 30, wait: 0 },
      ]),
    ).toEqual([11, 13]);
  });
  it("updates on completion and simulation time, rejects stale commands", () => {
    const s = startShop(0);
    expect(updateShop(s, 0, "finish", 0, 0)).toBe(true);
    expect(snapshot(s, 0)).toMatchObject({ waiting: 1, bays: [25, 28, 45] });
    expect(updateShop(s, 0, "finish", 0, 0)).toBe(false);
    expect(snapshot(s, 60 * minute)).toMatchObject({
      wait: 0,
      bays: [0, 0, 0],
    });
  });
  it("records incoming parts, consumption and counts without phantom revenue", () => {
    const id = materialParts[0].id;
    const stock = { materials: materialParts, movements: [] };
    const now = new Date();
    expect(changeStock(stock, id, "use", 9999, "", now)).toMatch(/不足/);
    expect(changeStock(stock, id, "purchase", 1.5, "", now)).toMatch(/整數/);
    const a = changeStock(stock, id, "purchase", 2, "", now);
    if (typeof a === "string") throw Error(a);
    const b = changeStock(a, id, "use", 1, "", now);
    if (typeof b === "string") throw Error(b);
    expect(b.materials[0].stockOnHand).toBe(materialParts[0].stockOnHand + 1);
    const c = changeStock(b, id, "adjustment", 0, "", now);
    if (typeof c === "string") throw Error(c);
    expect(c.materials[0].stockOnHand).toBe(0);
    expect(c.movements.some((m) => m.type === "sale")).toBe(false);
  });
});
