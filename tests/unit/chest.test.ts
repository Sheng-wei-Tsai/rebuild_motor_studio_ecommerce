import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chestDrawers, drawerRects, rowPlace } from "@/lib/chest";
import model from "@/lib/chest-model.json";
import { cases } from "@/lib/cases-data";
import { services } from "@/lib/data";

// The words on the drawer fronts are painted into the 3D model, so they can go stale without a compiler noticing.
describe("tool chest", () => {
  it("holds every service in exactly one drawer", () => {
    expect(chestDrawers.flatMap((d) => d.services.map((s) => s.id)).sort()).toEqual(services.map((s) => s.id).sort());
  });

  it("paints the same names and times on the model as the site states", () => {
    expect(model.drawers.map((d) => d.id)).toEqual(chestDrawers.map((d) => d.id));
    for (const [i, drawer] of chestDrawers.entries()) {
      const front = model.drawers[i];
      expect(front.label).toBe(drawer.name);
      if (drawer.services.length === 1) {
        expect(drawer.name).toBe(drawer.services[0].plainName);
        expect(front.time).toBe(drawer.services[0].duration);
      } else expect(front.time).toBeFalsy();
    }
  });

  it("explains every tool that lies in a drawer, and no other", () => {
    for (const [i, drawer] of chestDrawers.entries())
      expect(drawer.tools.map((t) => t.key).sort(), drawer.id).toEqual(model.drawers[i].tools.map((t) => t.key).sort());
  });

  it("has a picture of every drawer for visitors without the scene", () => {
    for (const layout of ["wide", "tall"])
      for (const name of ["closed", ...chestDrawers.map((d) => `open-${d.id}`)])
        expect(existsSync(`public/chest/${name}-${layout}.webp`), `${name}-${layout}`).toBe(true);
  });

  it("ends the walk on the cans where the scene puts them", () => {
    const css = readFileSync("src/components/walk/walk.css", "utf8");
    const roots = [...css.matchAll(/:root \{([^}]*)\}/g)].map((m) => m[1]);
    for (const [i, layout] of (["tall", "wide"] as const).entries()) {
      const place = rowPlace(layout);
      const value = (name: string) => Number(roots[i].match(new RegExp(`--${name}: ([-.\\d]+);`))![1]);
      expect(value("row-x"), layout).toBeCloseTo(place.left, 3);
      expect(value("row-y"), layout).toBeCloseTo(place.foot, 3);
      expect(value("zoom"), layout).toBe(place.zoom);
      expect(Number(roots[i].match(/--can-hero: calc\(var\(--stage-h\) \* ([.\d]+)\)/)![1]), layout).toBeCloseTo(place.can, 3);
      for (const name of ["row", "row-taken"]) expect(existsSync(`public/chest/${name}-${layout}.webp`), name).toBe(true);
    }
  });

  it("lays the drawer buttons over each other's edges at most, never on top of one another", () => {
    for (const layout of ["wide", "tall"] as const) {
      const rects = drawerRects(layout);
      for (const a of rects) for (const b of rects) {
        if (a === b || Math.abs(a.left - b.left) > a.width / 2) continue;
        const overlap = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
        expect(overlap, `${layout} ${a.id} ${b.id}`).toBeLessThan(0.002);
      }
    }
  });
});

it("captions every photo of a job that is shown step by step", () => {
  for (const c of cases) if (c.steps) expect(c.steps, c.id).toHaveLength(c.images.length);
});
