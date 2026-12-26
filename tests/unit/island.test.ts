import { workshop } from "../../src/components/island/Workshop";
import { Scene, Raycaster, Vector3, InstancedMesh } from "three";
import { vi } from "vitest";
import { makeMini } from "../../src/components/island/Mini";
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
it("keeps the Mini on the ground and inside its marked bay", () => {
  const car = makeMini();
  car.rotation.y = -0.105;
  car.position.set(4.56, 0, 0.22);
  const bounds = new Box3().setFromObject(car, true);
  expect(bounds.min.y).toBeCloseTo(0, 1);
  expect(bounds.min.x).toBeGreaterThan(3.64);
  expect(bounds.max.x).toBeLessThan(5.49);
  expect(bounds.min.z).toBeGreaterThan(-1.6);
  expect(bounds.max.z).toBeLessThan(2.04);
});
it("supports the parked Mini and the mechanic with paving at ground level", () => {
  const gradient = () => ({ addColorStop: vi.fn() });
  vi.stubGlobal("document", {
    createElement: () => ({
      getContext: () => ({
        createLinearGradient: gradient,
        createRadialGradient: gradient,
        drawImage: vi.fn(),
        fillRect: vi.fn(),
        fillText: vi.fn(),
      }),
    }),
  });
  try {
    const scene = new Scene();
    workshop(scene, {} as HTMLImageElement);
    scene.updateMatrixWorld();
    const pavement = scene.children.filter(
      (o) => o instanceof InstancedMesh && o.geometry.type === "BoxGeometry",
    );
    for (const [x, z] of [
      [4.05, 1.32],
      [5.12, -0.84],
      [0.35, 1.3],
      [-1.7, 1.3],
    ]) {
      const hits = new Raycaster(
        new Vector3(x, 0.03, z),
        new Vector3(0, -1, 0),
      ).intersectObjects(pavement);
      expect(hits.some((hit) => Math.abs(hit.point.y) < 0.001)).toBe(true);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
