function bad(n: number): boolean {
  return !Number.isInteger(n) || n < 0 || n > 1440;
}

export function estimateWait(bays: number[], queue: number[]): number {
  if (
    bays.length === 0 ||
    bays.length > 100 ||
    queue.length > 1000 ||
    bays.some(bad) ||
    queue.some(bad)
  ) {
    throw new Error("invalid minutes");
  }
  const free = bays.slice();
  for (const d of queue) {
    let i = 0;
    for (let j = 1; j < free.length; j++) if (free[j] < free[i]) i = j;
    free[i] += d;
  }
  return Math.min(...free);
}

export function quietSlots(
  samples: { hour: number; wait: number }[],
): number[] {
  const acc = new Map<number, [number, number]>();
  for (const { hour, wait } of samples) {
    if (bad(hour) || hour > 23 || bad(wait)) continue;
    const a = acc.get(hour) ?? [0, 0];
    a[0] += wait;
    a[1]++;
    acc.set(hour, a);
  }
  return [...acc]
    .map(([h, [s, n]]) => [h, s / n] as [number, number])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
    .slice(0, 2)
    .map(([h]) => h);
}
