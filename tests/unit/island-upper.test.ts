import { describe, expect, it } from "vitest";
import { Mesh, Raycaster, Vector3 } from "three";
import { makeUpperFloor } from "../../src/components/island/UpperFloor";

const mid = 1.19, tangent = 2.74;
const upper = makeUpperFloor();
upper.updateMatrixWorld();
const shell = upper.getObjectByName("shell")!;
const tiles = upper.getObjectByName("tiles")!;
const glass = upper.getObjectByName("glass")!;

describe("Tianmu upper floor", () => {
  it("follows the ground-floor glazing at both tangents and around both arcs", () => {
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 24; i++) {
        const a = (i * Math.PI) / 48;
        const normal = new Vector3(side * Math.sin(a), 0, Math.cos(a));
        for (const [part, y, radius] of [
          [tiles, 4.31, 1.9],
          [shell, 7.2, 2.04],
          [shell, 7.37, 1.981],
          [shell, 7.8, 1.948],
        ] as const) {
          const center = new Vector3(mid + side * tangent, y, 0.91);
          const ray = new Raycaster(
            center.clone().addScaledVector(normal, 3),
            normal.clone().negate(),
          );
          // At a pier the underlying tile face is the second intersection.
          const distances = ray
            .intersectObject(part)
            .map((hit) => hit.point.distanceTo(center));
          expect(
            distances.some((r) => Math.abs(r - radius) < 0.002),
            String([side, i, y, distances]),
          ).toBe(true);
        }
      }
    }
  });

  it("keeps the upper silhouette inside the narrowest fascia except for the AC and balconies", () => {
    let excess = -Infinity;
    upper.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const p = part.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const { x, y, z } = new Vector3()
          .fromBufferAttribute(p, i)
          .applyMatrix4(part.matrixWorld);
        if (y < 4.11) continue; // Existing alley drains below the second storey.
        if (x >= 5.83 && z >= -1.8 && z <= -0.59 && y >= 4.2 && y <= 6.16)
          continue;
        if (Math.abs(x - mid) <= 3.53 && z <= -2.52 && y >= 4.32 && y <= 5.29)
          continue;
        const radius = Math.hypot(
          Math.max(Math.abs(x - mid) - tangent, 0),
          Math.max(z - 0.91, 0),
        );
        excess = Math.max(excess, radius - 2.07, -2.66 - z);
      }
    });
    expect(excess).toBeLessThan(0.00001);
  });

  it("backs the green storey, rear fins and planter corners with the slab", () => {
    for (const [x, z] of [
      [-2.845, 1.63],
      [3.945, 1.63],
      [-2.782, -2.645],
      [3.882, -2.645],
      [-3.02, -2.259],
      [-3.02, 1.419],
      [4.45, 1.16],
      [5.29, 1.16],
      [4.45, 2],
      [5.29, 2],
    ]) {
      const ray = new Raycaster(new Vector3(x, 7.34, z), new Vector3(0, -1, 0));
      expect(ray.intersectObject(shell)[0].point.y).toBeCloseTo(7.31, 3);
    }
  });

  it("alternates solid bays with paired transoms and curved lower panes", () => {
    for (const side of [-1, 1])
      for (const y of [5.3, 6.25]) {
        for (const s of [0.32, 1.585, 2.84, 3.49, 4.75, 6.1]) {
          const curveEnd = tangent + 1.9 * Math.PI / 2;
          const a = Math.min(Math.PI / 2, Math.max(0, s - tangent) / 1.9);
          const normal = new Vector3(side * Math.sin(a), 0, Math.cos(a));
          const origin = new Vector3(
            mid + side * Math.min(tangent, s),
            y,
            0.91 - Math.max(0, s - curveEnd),
          ).addScaledVector(normal, 3);
          const ray = new Raycaster(origin, normal.negate(), 0, 1.2);
          const hits = ray.intersectObject(glass);
          if (s === 1.585 || s === 4.75) expect(hits).toHaveLength(0);
          else expect(hits[0].distance).toBeCloseTo(1.049, 2);
        }
      }
  });
});
