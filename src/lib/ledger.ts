import { catalog, total, type Item, type Order } from "./orders";
import { bikes, type Member } from "./demo-line";

// Synthetic customer ledger. Every name, phone and visit is generated from a
// fixed seed; nothing here maps to a real rider.
export const day = 86400000;
export type Customer = {
  id: string;
  name: string;
  phone: string;
  bike: string;
};
export type Visit = {
  customer: string;
  bike: string;
  at: number;
  items: Item[];
  amount: number;
  order?: string;
};

const surnames = "陳林黃張李王吳劉蔡楊許鄭謝郭洪";
const given = "家宇志明怡君俊傑淑芬建宏雅婷冠廷佩珊";
const models = [
  "SYM JET SL+ 158",
  "Vespa Sprint 150",
  "KYMCO KRV 180",
  "YAMAHA Cygnus Gryphus",
  "SYM DRG 158",
  "Gogoro 換電車（周邊保養）",
];

function random(seed: number) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

export function maskName(name: string) {
  return name.length <= 1 ? "○" : name[0] + "○".repeat(name.length - 1);
}
export function maskPhone(phone: string) {
  return phone.slice(0, 2) + "**-***-" + phone.slice(-3);
}

export function syntheticLedger(now: number, size = 36) {
  const draw = random(20261216);
  const anchor = Math.floor(now / day) * day;
  const customers: Customer[] = [];
  const visits: Visit[] = [];
  for (let n = 0; n < size; n++) {
    const pick = (s: string) => s[Math.floor(draw() * s.length)];
    const customer: Customer = {
      id: "C" + String(n + 1).padStart(3, "0"),
      name: pick(surnames) + pick(given) + pick(given),
      phone:
        "09" +
        String(Math.floor(draw() * 1e8))
          .padStart(8, "0")
          .slice(0, 8),
      bike: models[Math.floor(draw() * models.length)],
    };
    customers.push(customer);
    const interval = 40 + Math.floor(draw() * 100);
    const churn = draw() < 0.3 ? anchor - Math.floor(draw() * 300) * day : anchor;
    let at = anchor - 540 * day + Math.floor(draw() * 200) * day;
    while (at <= churn) {
      const items: Item[] = [{ part: 0, qty: 1 }];
      [0.25, 0.2, 0.12, 0.1, 0.08].forEach((p, k) => {
        if (draw() < p) items.push({ part: k + 1, qty: 1 });
      });
      visits.push({
        customer: customer.id,
        bike: customer.bike,
        at,
        items,
        amount: total(items),
      });
      at += Math.round(interval * (0.7 + draw() * 0.6)) * day;
    }
  }
  return { customers, visits };
}

// Seeded rider records carry the amount a past visit would have cost.
const recordItems: Record<string, Item[]> = {
  "更換機油・胎壓檢查": [{ part: 0, qty: 1 }],
  前煞車皮更換: [{ part: 3, qty: 1 }],
  機油與濾芯更換: [
    { part: 0, qty: 1 },
    { part: 2, qty: 1 },
  ],
  傳動系統保養: [{ part: 1, qty: 1 }],
};
export const rider: Customer = {
  id: "ME",
  name: "示範車主",
  phone: "0900000158",
  bike: bikes.map((b) => b.name).join("、"),
};

export function riderVisits(orders: Order[]): Visit[] {
  const seeded = bikes.flatMap((b) =>
    b.records.map(([date, text]) => {
      const items = recordItems[text] ?? [{ part: 0, qty: 1 }];
      return {
        customer: rider.id,
        bike: b.name,
        at: Date.parse(date.replaceAll(".", "-") + "T10:00:00+08:00"),
        items,
        amount: total(items),
      };
    }),
  );
  const delivered = orders
    .filter((o) => o.stage === "done")
    .map((o) => ({
      customer: rider.id,
      bike: bikes[o.bike].name,
      at: o.log[o.log.length - 1]?.at ?? 0,
      items: o.approved,
      amount: total(o.approved),
      order: o.id,
    }));
  return [...seeded, ...delivered].sort((a, b) => b.at - a.at);
}

// The rider's own history. Only the logged-in rider ever receives this.
export function riderHistory(member: Member, orders: Order[]) {
  const visits = riderVisits(orders);
  return {
    visits: visits.map((v) => ({
      bike: v.bike,
      at: v.at,
      order: v.order,
      amount: v.amount,
      items: v.items.map((i) => catalog[i.part].name + " × " + i.qty),
    })),
    spend: visits.reduce((sum, v) => sum + v.amount, 0),
    count: visits.length,
    linked: member.linked,
  };
}

function pct(n: number, d: number) {
  return d ? Math.round((100 * n) / d) : 0;
}

export function customerAnalytics(
  customers: Customer[],
  visits: Visit[],
  now: number,
  days: 30 | 90,
) {
  const start = now - days * day;
  const prev = start - days * day;
  const inWindow = visits.filter((v) => v.at > start && v.at <= now);
  const before = new Set(
    visits.filter((v) => v.at > prev && v.at <= start).map((v) => v.customer),
  );
  const current = new Set(inWindow.map((v) => v.customer));
  const returned = [...before].filter((c) => current.has(c)).length;
  const counts = new Map<string, number>();
  inWindow.forEach((v) => counts.set(v.customer, (counts.get(v.customer) ?? 0) + 1));
  const repeat = [...counts.values()].filter((n) => n >= 2).length;
  const revenue = inWindow.reduce((s, v) => s + v.amount, 0);

  const profile = customers.map((c) => {
    const own = visits
      .filter((v) => v.customer === c.id && v.at <= now)
      .sort((a, b) => a.at - b.at);
    const last = own[own.length - 1]?.at ?? 0;
    const gaps = own.slice(1).map((v, i) => v.at - own[i].at);
    const interval = gaps.length
      ? Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length / day)
      : 0;
    const since = last ? Math.floor((now - last) / day) : 0;
    return {
      id: c.id,
      name: maskName(c.name),
      phone: maskPhone(c.phone),
      bike: c.bike,
      visits: own.length,
      lifetime: own.reduce((s, v) => s + v.amount, 0),
      lastVisit: last,
      interval,
      since,
      overdue: interval ? since - interval : 0,
    };
  });
  const atRisk = profile
    .filter((p) => p.visits >= 2 && p.since > p.interval * 1.5 && p.since <= 365)
    .sort((a, b) => b.lifetime - a.lifetime)
    .slice(0, 8);
  const top = [...profile].sort((a, b) => b.lifetime - a.lifetime).slice(0, 5);
  const months = Array.from({ length: 6 }, (_, k) => {
    const d = new Date(now + 8 * 3600000);
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - (5 - k));
    const key = d.toISOString().slice(0, 7);
    const rows = visits.filter(
      (v) => new Date(v.at + 8 * 3600000).toISOString().slice(0, 7) === key,
    );
    return {
      month: key,
      visits: rows.length,
      revenue: rows.reduce((s, v) => s + v.amount, 0),
    };
  });
  const mix = catalog
    .map((c, part) => ({
      name: c.name,
      revenue: inWindow.reduce(
        (s, v) =>
          s + v.items.filter((i) => i.part === part).reduce((t, i) => t + c.price * i.qty, 0),
        0,
      ),
    }))
    .sort((a, b) => b.revenue - a.revenue);
  return {
    days,
    customers: customers.length,
    active: current.size,
    visits: inWindow.length,
    revenue,
    ticket: inWindow.length ? Math.round(revenue / inWindow.length) : 0,
    returnRate: pct(returned, before.size),
    returnBase: before.size,
    returned,
    repeatRate: pct(repeat, current.size),
    atRisk,
    top,
    months,
    mix,
  };
}
