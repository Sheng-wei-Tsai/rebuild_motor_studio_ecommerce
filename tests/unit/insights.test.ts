import { describe, expect, it } from "vitest";
import { insights, type CareSample } from "@/lib/insights";

describe("simulated LINE cohorts", () => {
  it("counts repeat customers only among visits and uses a half-open period", () => {
    const visit: CareSample = {
      daysAgo: 29,
      booked: true,
      attended: true,
      returning: true,
      service: "輪胎更換",
    };
    const rows = [
      visit,
      { ...visit, daysAgo: 0, returning: false },
      { ...visit, attended: false },
      { ...visit, booked: false, attended: false },
      { ...visit, daysAgo: 30 },
      { ...visit, daysAgo: 90 },
    ];
    expect(insights(30, rows)).toMatchObject({
      sent: 4,
      booked: 3,
      visits: 2,
      returning: 1,
      conversion: 75,
      repeatShare: 50,
    });
    expect(insights(90, rows).sent).toBe(5);
    expect(insights(30, rows).popular[0]).toEqual({
      name: "輪胎更換",
      count: 2,
    });
  });

  it("never displays invalid rates and only exposes aggregate counts", () => {
    expect(insights(30, [])).toMatchObject({ conversion: 0, repeatShare: 0 });
    const stats = insights(90);
    expect(stats.popular.reduce((n, s) => n + s.count, 0)).toBe(stats.visits);
    expect(stats.sent).toBeGreaterThan(insights(30).sent);
    expect(JSON.stringify(stats)).not.toContain("daysAgo");
  });
});
