import { estimateWait, quietSlots } from "./queue";

export type Lease = {
  session: string;
  order: string;
  expires: number;
  waiting: boolean;
};
export type Shop = {
  leases: (Lease | null)[];
  ends: number[];
  queue: number[];
  revision: number;
};
export const minute = 60000;
export function startShop(now: number): Shop {
  return {
    leases: [null, null, null],
    ends: [12, 28, 45].map((t) => now + t * minute),
    queue: [25, 30],
    revision: 0,
  };
}
function assign(shop: Shop, now: number) {
  shop.leases.forEach((lease, i) => {
    if (!lease) return;
    if (lease.expires <= now) {
      shop.leases[i] = null;
      shop.ends[i] = now;
      shop.revision++;
    } else if (shop.ends[i] <= now) {
      // A time estimate is never proof that an order was completed.
      shop.ends[i] = now + 5 * minute;
      shop.revision++;
    }
  });
  while (shop.queue.length) {
    const soonest = Math.min(...shop.ends);
    if (soonest > now) break;
    shop.ends[shop.ends.indexOf(soonest)] =
      soonest + shop.queue.shift()! * minute;
    shop.revision++;
  }
}
export function snapshot(shop: Shop, now: number) {
  assign(shop, now);
  const bays = shop.ends.map((t) => Math.max(0, Math.ceil((t - now) / minute)));
  const history = [28, 12, 24, 17, 6, 10, 25, 45, 36, 21].map((wait, i) => ({
    hour: 10 + i,
    wait,
  }));
  return {
    bays,
    states: shop.leases.map((lease, i) =>
      lease
        ? lease.waiting
          ? "pending"
          : "working"
        : bays[i]
          ? "demo"
          : "free",
    ),
    waiting: shop.queue.length,
    wait: estimateWait(bays, shop.queue),
    revision: shop.revision,
    history,
    quiet: quietSlots(history),
  };
}
export type ShopAction = "finish" | "start" | "extend" | "join" | "reset";
export function updateShop(
  shop: Shop,
  now: number,
  action: ShopAction,
  bay: number,
  revision: number,
) {
  assign(shop, now);
  if (revision !== shop.revision) return false;
  if (action === "reset") {
    if (shop.leases.some(Boolean)) return false;
    const initial = startShop(now);
    shop.ends = initial.ends;
    shop.queue = initial.queue;
  } else if (action === "join") {
    if (shop.queue.length >= 20) return false;
    const i = shop.ends.findIndex((t) => t <= now);
    if (i < 0) shop.queue.push(30);
    else shop.ends[i] = now + 30 * minute;
  } else {
    if (!Number.isInteger(bay) || bay < 0 || bay >= shop.ends.length)
      return false;
    if (shop.leases[bay]) return false;
    const end = shop.ends[bay];
    if (action === "start" && end <= now) shop.ends[bay] = now + 30 * minute;
    else if (action === "finish" && end > now) shop.ends[bay] = now;
    else if (action === "extend" && end > now && end - now < 180 * minute)
      shop.ends[bay] += 10 * minute;
    else return false;
  }
  shop.revision++;
  return true;
}
export type ShopView = ReturnType<typeof snapshot>;
