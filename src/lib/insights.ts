// Disjoint synthetic cohorts. Each rider gets one reminder and can make one
// booking. A returning rider has a visit before the simulated 90-day window.
export const services = [
  "機油保養",
  "輪胎更換",
  "煞車保養",
  "傳動清潔",
] as const;
export type CareSample = {
  daysAgo: number;
  booked: boolean;
  attended: boolean;
  returning: boolean;
  service: (typeof services)[number];
};

function samples(): CareSample[] {
  let seed = 158;
  const draw = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  return Array.from({ length: 450 }, (_, n) => {
    const daysAgo = n % 90;
    const booked = draw() < (daysAgo < 30 ? 0.52 : 0.36);
    const attended = booked && draw() < 0.8;
    const returning = draw() < 0.64;
    const p = draw();
    const service = services[p < 0.47 ? 0 : p < 0.73 ? 1 : p < 0.9 ? 2 : 3];
    return { daysAgo, booked, attended, returning, service };
  });
}

const demo = samples();

export function percent(n: number, total: number) {
  return total ? Math.round((100 * n) / total) : 0;
}

export function insights(days: 30 | 90, sample: CareSample[] = demo) {
  const sent = sample.filter((x) => x.daysAgo >= 0 && x.daysAgo < days);
  const booked = sent.filter((x) => x.booked);
  const visits = booked.filter((x) => x.attended);
  const returning = visits.filter((x) => x.returning).length;
  const popular = services
    .map((name) => ({
      name,
      count: visits.filter((x) => x.service === name).length,
    }))
    .sort((a, b) => b.count - a.count);
  return {
    sent: sent.length,
    booked: booked.length,
    visits: visits.length,
    returning,
    conversion: percent(booked.length, sent.length),
    repeatShare: percent(returning, visits.length),
    popular,
  };
}
