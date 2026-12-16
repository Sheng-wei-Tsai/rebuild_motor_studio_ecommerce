import { startShop, type Shop } from "./workshop";
const memory = globalThis as typeof globalThis & { hfdLinkedFloor?: Shop };
function emptyDemo() {
  const now = Date.now();
  const shop = startShop(now);
  shop.ends = [now, now, shop.ends[2]];
  shop.queue = [];
  return shop;
}
export const floor = (memory.hfdLinkedFloor ??= emptyDemo());
