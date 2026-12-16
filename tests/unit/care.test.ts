import { it, expect } from "vitest";
import { applyEvent, newMember } from "@/lib/demo-line";
import { forecast, appointmentSlots, reserve, resetAfterOil } from "@/lib/care";
import { newBook } from "@/lib/orders";

const now = Date.parse("2026-12-18T16:00:00Z");
const slot = appointmentSlots(now)[0];
const input = { action: "reserve", index: 0, slot, version: 0 };
it("uses Taipei tomorrow, skips Sunday and rejects stale, duplicate and conflicting slots", () => {
  expect(slot).toBe("2026-12-21 10:00");
  const m = newMember();
  expect(reserve(m, input, now)).toBeTruthy();
  applyEvent(m, "bind", 0);
  expect(reserve(m, { ...input, slot: "2026-12-20 10:00" }, now)).toBeTruthy();
  expect(reserve(m, input, now)).toBe("");
  expect(reserve(m, input, now)).toBeTruthy();
  expect(reserve(m, { ...input, index: 1 }, now)).toBeTruthy();
  expect(m.care[0].booked).toBe(1);
  expect(reserve(m, { ...input, action: "cancelSlot", version: 1 }, now)).toBe(
    "",
  );
  expect(reserve(m, input, now)).toBeTruthy();
  expect(reserve(m, { ...input, index: 1 }, now)).toBe("");
});
it("distinguishes days and distance and updates without a second push", () => {
  const m = newMember();
  expect(forecast(m, 0)).toEqual({ remaining: 140, days: 9, soon: true });
  expect(forecast(m, 1).soon).toBe(false);
  m.care[1].daily = 110;
  expect(forecast(m, 1).soon).toBe(true);
  applyEvent(m, "bind", 0);
  applyEvent(m, "subscribe", 0);
  applyEvent(m, "mileage", 0, 13001);
  expect(m.inbox).toHaveLength(2);
  expect(m.inbox.find((x) => x.bike === 0)?.text).toContain("已到期");
  expect(m.care[0].sent).toBe(1);
});
it("rolls only a delivered oil order to a new cycle", () => {
  const m = newMember();
  applyEvent(m, "bind", 0);
  applyEvent(m, "subscribe", 0);
  reserve(m, input, now);
  const order = newBook(m.mileage).orders[0];
  order.stage = "done";
  order.approved = [{ part: 1, qty: 1 }];
  resetAfterOil(m, order);
  expect(m.care[0].slot).toBe(slot);
  order.approved = [{ part: 0, qty: 1 }];
  resetAfterOil(m, order);
  expect(m.care[0]).toMatchObject({ slot: null, completed: 1, due: 13860 });
  expect(m.inbox).toHaveLength(0);
  applyEvent(m, "mileage", 0, 13710);
  expect(m.care[0].sent).toBe(2);
});

it("restores the card on rebind without counting a second notification", () => {
  const m = newMember();
  for (const op of [
    "bind",
    "subscribe",
    "unbind",
    "bind",
    "subscribe",
  ] as const)
    applyEvent(m, op, 0);
  expect(m.care[0].sent).toBe(1);
  expect(m.inbox).toHaveLength(1);
});
