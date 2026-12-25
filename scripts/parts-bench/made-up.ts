import type { Row } from "../../src/lib/parts-search/pack";

/** Same numbers on every run. */
export function randomFrom(seed: number) {
  let s = seed;
  return (n: number) => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor((s / 0x80000000) * n);
  };
}

/** `count` made-up rows shaped like the catalogue: real part names, invented numbers and bikes. */
export function madeUpRows(rows: Row[], count: number): Row[] {
  const random = randomFrom(7);
  const items = [...new Set(rows.map((r) => r.item))];
  const letters = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789";
  const code = (n: number) => Array.from({ length: n }, () => letters[random(letters.length)]).join("");
  const brands = ["SYM", "KYMCO", "YAMAHA", "SUZUKI"];
  const bikes = Array.from({ length: 900 }, (_, i) => ({ brand: brands[i % 4], model: `測試車 ${code(3)}${100 + i} ${code(4)}` }));
  const out: Row[] = [];
  while (out.length < count) {
    const at = random(bikes.length), item = items[random(items.length)], partNo = `${code(3)}-${code(5)}-${code(2)}`;
    for (let i = 0; i < 1 + random(6) && out.length < count; i++) {
      const bike = bikes[(at + i * 4) % bikes.length];
      out.push({ brand: bike.brand, partNo, item, model: bike.model, source: "測試", url: `https://example.org/${bike.model.slice(-4)}.pdf#page=${1 + random(60)}` });
    }
  }
  return out;
}

export const quantile = (list: number[], q: number) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))];
