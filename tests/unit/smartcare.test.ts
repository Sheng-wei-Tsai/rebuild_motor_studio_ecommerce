import { describe, it, expect } from "vitest";
import { appointmentSlots, careFlow, forecast } from "@/lib/care";
import { act, allowed, newSession, ownerView, riderView, techView, type Body, type Role } from "@/lib/desk";
import { customerAnalytics, day, maskName, maskPhone, syntheticLedger } from "@/lib/ledger";
import { purchase, replenishment } from "@/lib/replenish";
import { labelCode, supplyIds } from "@/lib/picking";
import { startShop } from "@/lib/workshop";

const now = Date.parse("2026-12-16T10:00:00+08:00");

function workspace() {
  const s = newSession(now, "rider");
  s.roles.push("owner", "tech");
  const shop = startShop(now);
  shop.ends = [0, 0, 0];
  shop.queue = [];
  const run = (role: Role, body: Body) =>
    act(s, role, { demoId: s.demoId, ...body }, shop, now);
  const order = (bike: number) => s.book.orders.find((o) => o.bike === bike)!;
  const cmd = (role: Role, op: string, bike: number, extra = {}) =>
    run(role, {
      action: "order",
      command: { op, id: order(bike)?.id, version: order(bike)?.log.length, bike, ...extra } as never,
    });
  return { s, shop, run, order, cmd };
}

describe("smart care operating loop", () => {
  it("runs reminder → booking → order → pick → delivery → new cycle", () => {
    const { s, run, order, cmd } = workspace();
    run("rider", { action: "bind", index: 1 });
    run("rider", { action: "subscribe", index: 1 });
    expect(run("rider", { action: "mileage", index: 1, km: 8900 }).message).toBe("已產生 LINE 模擬提醒");
    expect(s.member.care[1].sent).toBe(1);
    const slot = appointmentSlots(now)[0];
    expect(run("rider", { action: "reserve", index: 1, slot, version: 0 }).problem).toBe("");

    // Owner checks the booking in; the rider can no longer silently cancel it.
    expect(careFlow(s.member, s.book.orders, 1)).toBe(1);
    expect(cmd("owner", "checkin", 1).problem).toBe("");
    expect(careFlow(s.member, s.book.orders, 1)).toBe(2);
    const o = order(1);
    expect(o).toMatchObject({ id: "HFD-1002", stage: "quote" });
    expect(s.member.care[1].order).toBe(o.id);
    expect(run("rider", { action: "cancelSlot", index: 1, slot, version: s.member.care[1].version }).problem).toMatch(/已報到/);

    expect(cmd("rider", "approve", 1).problem).toBe("");
    const oil = s.store.materials.find((m) => m.id === supplyIds[0])!.stockOnHand;
    const sku = s.store.materials.find((m) => m.id === supplyIds[0])!.sku;
    expect(cmd("tech", "pick", 1, { code: labelCode(sku) }).problem).toBe("");
    expect(s.store.materials.find((m) => m.id === supplyIds[0])!.stockOnHand).toBe(oil - 1);
    expect(careFlow(s.member, s.book.orders, 1)).toBe(3);
    expect(cmd("tech", "begin", 1).problem).toBe("");
    expect(cmd("tech", "finish", 1).problem).toBe("");
    expect(careFlow(s.member, s.book.orders, 1)).toBe(4);
    expect(cmd("owner", "deliver", 1).problem).toBe("");

    const care = s.member.care[1];
    expect(care).toMatchObject({ slot: null, order: null, completed: 1, due: 9900 });
    expect(forecast(s.member, 1).soon).toBe(false);
    expect(careFlow(s.member, s.book.orders, 1)).toBe(5);
    const rider = riderView(s, now);
    expect(rider.history!.visits[0]).toMatchObject({ order: "HFD-1002", amount: 450 });
    const owner = ownerView(s, now + day, { insightDays: 30 });
    const me = owner.insights!.customers.top.concat(owner.insights!.customers.atRisk);
    expect(owner.insights!.customers.visits).toBeGreaterThan(0);
    expect(me.every((c) => !c.phone.includes("0900000158"))).toBe(true);
  });

  it("links a booking to an already open order instead of duplicating", () => {
    const { s, run, cmd } = workspace();
    run("rider", { action: "bind", index: 0 });
    run("rider", { action: "reserve", index: 0, slot: appointmentSlots(now)[1], version: 0 });
    expect(cmd("owner", "checkin", 0).problem).toBe("");
    expect(s.book.orders).toHaveLength(1);
    expect(s.member.care[0].order).toBe("HFD-1001");
    expect(cmd("owner", "checkin", 0).problem).toMatch(/已報到/);
    expect(cmd("owner", "cancel", 0).problem).toBe("");
    expect(s.member.care[0]).toMatchObject({ slot: null, order: null, cancelled: 1 });
  });
});

describe("role permissions and data isolation", () => {
  it("enforces the permission matrix on the server", () => {
    expect(allowed("rider", "order", "deliver")).toBe(false);
    expect(allowed("rider", "stock")).toBe(false);
    expect(allowed("tech", "order", "checkin")).toBe(false);
    expect(allowed("tech", "order", "quote")).toBe(false);
    expect(allowed("tech", "reserve")).toBe(false);
    expect(allowed("owner", "order", "approve")).toBe(false);
    expect(allowed("owner", "mileage")).toBe(false);
    expect(allowed("tech", "order", "pick")).toBe(true);
    const { s, cmd, run } = workspace();
    expect(run("rider", { action: "login" })).toEqual({ problem: "", message: "" });
    const before = JSON.stringify(s.book);
    expect(cmd("owner", "approve", 0)).toMatchObject({ denied: true });
    expect(cmd("rider", "cancel", 0)).toMatchObject({ denied: true });
    expect(run("tech", { action: "purchase", purchase: { op: "order", id: supplyIds[0], qty: 5, version: 0 } })).toMatchObject({ denied: true });
    expect(JSON.stringify(s.book)).toBe(before);
    expect(s.purchases).toHaveLength(0);
  });

  it("projects only what each role needs", () => {
    const { s, run, cmd } = workspace();
    run("rider", { action: "bind", index: 0 });
    run("rider", { action: "subscribe", index: 0 });
    run("rider", { action: "check", index: 0 });
    expect(s.member.inbox).toHaveLength(1);
    cmd("rider", "approve", 0);

    const rider = riderView(s, now);
    for (const key of ["store", "insights", "replenish", "purchases", "customer"])
      expect(rider).not.toHaveProperty(key);

    const tech = techView(s, { stockView: true });
    const text = JSON.stringify(tech);
    expect(tech).not.toHaveProperty("member");
    expect(tech).not.toHaveProperty("insights");
    expect(text).not.toMatch(/NT\$|0900|inbox|slot|linked/);
    expect(tech.store!.materials.every((m) => m.costTwd === 0 && !m.supplierName)).toBe(true);

    const owner = ownerView(s, now, { stockView: true, insightDays: 30 });
    expect(owner.member!.inbox).toEqual([]);
    expect(owner.customer!.phone).toBe("09**-***-158");
    expect(JSON.stringify(owner)).not.toContain("0900000158");
  });
});

describe("customer ledger analytics", () => {
  const ledger = syntheticLedger(now, 120);
  it("is deterministic, synthetic and masked", () => {
    expect(syntheticLedger(now, 120).visits).toEqual(ledger.visits);
    expect(maskName("陳志明")).toBe("陳○○");
    expect(maskPhone("0912345678")).toBe("09**-***-678");
    const a = customerAnalytics(ledger.customers, ledger.visits, now, 90);
    for (const c of [...a.top, ...a.atRisk]) {
      expect(c.name).toMatch(/^.○+$/);
      expect(c.phone).toMatch(/^09\*\*-\*\*\*-\d{3}$/);
    }
  });
  it("computes return rate from the previous window", () => {
    const customers = ["A", "B", "C"].map((id) => ({ id, name: id + "某", phone: "0911222333", bike: "x" }));
    const v = (customer: string, daysAgo: number, amount = 450) => ({
      customer, bike: "x", at: now - daysAgo * day, items: [{ part: 0, qty: 1 }], amount,
    });
    const visits = [v("A", 50), v("A", 10), v("B", 45), v("C", 20), v("C", 5), v("A", 400), v("B", 300)];
    const r = customerAnalytics(customers, visits, now, 30);
    expect(r).toMatchObject({ returnBase: 2, returned: 1, returnRate: 50, active: 2, visits: 3, repeatRate: 50, revenue: 1350 });
    // B came every ~255 days but has been away 45 days: not at risk; A interval 195, since 10: fine.
    const late = customerAnalytics(customers, [v("A", 200), v("A", 140), v("A", 100)], now, 30);
    expect(late.atRisk.map((c) => c.id)).toEqual(["A"]);
  });
});

describe("safety stock and replenishment", () => {
  it("raises reorder points from demand, counts reservations and simulated POs", () => {
    const s = newSession(now, "owner");
    const ledger = syntheticLedger(now, 120);
    const base = replenishment(s.store, ledger.visits, [], 0, [], now);
    const oil = base.rows.find((r) => r.id === supplyIds[0])!;
    expect(oil.mean).toBeGreaterThan(0);
    expect(oil.rop).toBeGreaterThanOrEqual(oil.safety);
    expect(base.flagged).toBeGreaterThan(0);
    expect(base.rows[0].status).not.toBe("ok");

    const booked = replenishment(s.store, ledger.visits, s.book.orders, 3, [], now);
    expect(booked.rows.find((r) => r.id === supplyIds[0])!.reserved).toBe(4); // 3 bookings + HFD-1001 quote

    const low = base.rows.find((r) => r.status !== "ok" && r.suggest > 0)!;
    const version = () => s.purchases.length + s.store.movements.length;
    expect(purchase(s.store, s.purchases, { op: "order", id: low.id, qty: low.suggest, version: version() }, now)).toBe("");
    expect(purchase(s.store, s.purchases, { op: "order", id: low.id, qty: 1, version: version() }, now)).toMatch(/未到貨/);
    expect(purchase(s.store, s.purchases, { op: "order", id: low.id, qty: 1, version: 0 }, now)).toMatch(/已更新/);
    const pending = replenishment(s.store, ledger.visits, [], 0, s.purchases, now).rows.find((r) => r.id === low.id)!;
    expect(pending.onOrder).toBe(low.suggest);
    const stock = s.store.materials.find((m) => m.id === low.id)!.stockOnHand;
    expect(purchase(s.store, s.purchases, { op: "receive", id: "PO-101", version: version() }, now)).toBe("");
    expect(s.store.materials.find((m) => m.id === low.id)!.stockOnHand).toBe(stock + low.suggest);
    expect(purchase(s.store, s.purchases, { op: "receive", id: "PO-101", version: version() }, now)).toMatch(/找不到/);
  });
});
