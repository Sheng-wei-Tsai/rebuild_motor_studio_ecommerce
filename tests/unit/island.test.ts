import { describe, it, expect } from "vitest";
import { makeMechanic } from "../../src/components/island/Mechanic";
import { makeScooter } from "../../src/components/island/Scooter";
import { Box3 } from "three";

describe("Tianmu workshop", () => {
  it("returns to the same pose after visiting both stations", () => {
    const actor = makeMechanic();
    const pose = (time: number) => {
      actor.update(time);
      actor.root.updateMatrixWorld();
      const matrices: number[] = [];
      actor.root.traverse((o) => matrices.push(...o.matrixWorld.elements));
      return matrices;
    };
    const start = pose(0);
    expect(actor.root.position.x).toBeCloseTo(-1.7);
    expect(pose(6)).not.toEqual(pose(6.4));
    expect(actor.root.position.x).toBeCloseTo(0.35);
    expect(pose(12)).toEqual(start);
    for (let i = 0; i < 120; i++)
      expect(pose(i / 10).every(Number.isFinite)).toBe(true);
  });
  it("fits the workshop lift with wheels on the platform", () => {
    const bounds = new Box3().setFromObject(makeScooter(0xffaa00), true);
    expect(bounds.min.y).toBeCloseTo(0, 1);
    expect(bounds.max.x - bounds.min.x).toBeLessThan(2.23);
    expect(bounds.max.z - bounds.min.z).toBeLessThan(0.84);
  });
});
