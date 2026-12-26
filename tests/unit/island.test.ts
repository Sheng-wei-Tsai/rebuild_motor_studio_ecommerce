import { embeddedFrame, streetCenterZ, workshop, miniBay, workshopLayers } from "../../src/components/island/Workshop";
import { Matrix4, Mesh, Object3D, Scene, Raycaster, Vector3, InstancedMesh } from "three";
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
    expect(actor.root.position.x).toBeCloseTo(-1.34);
    expect(actor.root.position.z).toBeCloseTo(-1.23);
    expect(pose(17)).not.toEqual(pose(17.4));
    expect(actor.root.position.x).toBeCloseTo(-0.12);
    expect(pose(30)).toEqual(start);
    for (let i = 0; i < 300; i++)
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
  car.rotation.y = miniBay.yaw;
  car.position.set(miniBay.x, 0, miniBay.z);
  const bounds = new Box3().setFromObject(car, true);
  expect(bounds.min.y).toBeCloseTo(0, 1);
  expect(bounds.min.x).toBeGreaterThan(3.64);
  expect(bounds.max.x).toBeLessThan(5.49);
  expect(bounds.min.z).toBeGreaterThan(-1.6);
  expect(bounds.max.z).toBeLessThan(2.04);
});
function withWorkshop(check: (scene: Scene) => void) {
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
    check(scene);
  } finally {
    vi.unstubAllGlobals();
  }
}
it("keeps the parked scooters clear of the Mini grille and both headlights", () => {
  withWorkshop((scene) => {
    const scooters = scene.children.filter(
      (o) => o.name === "scooter" && o.position.z > 2.6,
    );
    expect(scooters).toHaveLength(2);
    for (const scooter of scooters) {
      const bounds = new Box3().setFromObject(scooter, true);
      const relativeX =
        (bounds.max.x - miniBay.x) * Math.cos(miniBay.yaw) -
        (bounds.max.z - miniBay.z) * Math.sin(miniBay.yaw);
      expect(relativeX).toBeLessThan(-0.72);
    }
  });
});
it("parks both street scooters nose out on asphalt between four painted lines", () => {
  withWorkshop((scene) => {
    const surface = scene.children.filter(o => o instanceof InstancedMesh && o.geometry.type === "BoxGeometry");
    const ground = (x: number, z: number) =>
      new Raycaster(new Vector3(x, 0.1, z), new Vector3(0, -1, 0)).intersectObjects(surface)[0].point.y;
    const parked = scene.children.filter(o => o.name === "scooter" && o.position.z > 3.55);
    expect(parked).toHaveLength(2);
    expect(parked[0].position.x * parked[1].position.x).toBeLessThan(0);
    for (const bike of parked) {
      const { x, z } = bike.position;
      const bounds = new Box3().setFromObject(bike, true);
      expect(new Vector3(1, 0, 0).applyQuaternion(bike.quaternion).z).toBeCloseTo(1);
      expect(bounds.min.z).toBeGreaterThan(3.63);
      expect(bounds.max.z).toBeLessThan(5.65);
      expect(bounds.min.x).toBeGreaterThan(x - 0.51);
      expect(bounds.max.x).toBeLessThan(x + 0.51);
      for (const side of [-1, 1]) {
        expect(ground(x, z + 0.65 * side)).toBeCloseTo(bounds.min.y, 4);
        expect(ground(x + side * 0.54, z)).toBeGreaterThan(bounds.min.y);
        expect(ground(x, z + side * 1.04)).toBeGreaterThan(bounds.min.y);
      }
    }
  });
});
it("supports the parked Mini and the mechanic with paving at ground level", () => {
  withWorkshop((scene) => {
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
  });
});

it("sets each round lens into the front wing, close to the bumper line", () => {
  const car = makeMini();
  car.updateMatrixWorld();
  const bumper = new Box3().setFromObject(car, true).max.z;
  const depthAt = (x: number) => new Raycaster(
    new Vector3(x, 0.663, 2), new Vector3(0, 0, -1)
  ).intersectObject(car)[0].point.z;
  for (const side of [-1, 1]) {
    const lens = depthAt(side * 0.519);
    const wing = depthAt(side * 0.647);
    expect(lens - wing).toBeGreaterThan(0);
    expect(lens - wing).toBeLessThan(0.095);
    expect(bumper - lens).toBeLessThan(0.04);
  }
});

it("rounds both roof shoulders and raises the Mini wings above the bonnet", () => {
  const car = makeMini();
  car.updateMatrixWorld();
  const height = (panel: string, x: number, z: number) => {
    const ray = new Raycaster(new Vector3(x, 2, z), new Vector3(0, -1, 0));
    return ray.intersectObject(car.getObjectByName(panel)!)[0].point.y;
  };
  const peak = height("mini-roof", 0, -0.24);
  expect(peak).toBeCloseTo(1.35, 2);
  const bonnet = height("mini-sage", 0, 1.33);
  for (const side of [-1, 1]) {
    const middle = height("mini-roof", side * 0.25, -0.24);
    const shoulder = height("mini-roof", side * 0.49, -0.24);
    expect(peak - middle).toBeGreaterThan(0.006);
    expect(middle - shoulder).toBeGreaterThan(0.035);
    const wing = height("mini-sage", side * 0.52, 1.33);
    const seam = height("mini-sage", side * 0.37, 1.33);
    expect(wing - bonnet).toBeGreaterThan(0.035);
    expect(bonnet - seam).toBeGreaterThan(0.015);
  }
});

it("isolates the workshop cutaway and Mini from the street", () => {
  withWorkshop((scene) => {
    const { street, mechanic, mini } = workshopLayers;
    const car = scene.getObjectByName("austin-mini")!;
    const actor = scene.getObjectByName("mechanic")!;
    const station = scene.getObjectByName("tool-chest")!;
    for (const [model, shown, hidden] of [[car, mini, mechanic], [actor, mechanic, mini], [station, mechanic, mini]] as const) {
      model.traverse((part) => {
        expect(part.layers.isEnabled(street)).toBe(true);
        expect(part.layers.isEnabled(shown)).toBe(true);
        expect(part.layers.isEnabled(hidden)).toBe(false);
      });
    }
    const room = scene.getObjectByName("workshop-interior")!;
    room.traverse((part) => {
      expect(part.layers.isEnabled(street)).toBe(true);
      expect(part.layers.isEnabled(mechanic)).toBe(true);
      expect(part.layers.isEnabled(mini)).toBe(false);
    });
    scene.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      if (part.material.type === "MeshPhongMaterial" || part.name === "entry-tread")
        expect(part.layers.mask).toBe(1 << street);
      if (part.layers.isEnabled(mini) && !part.material.transparent)
        expect(car.getObjectById(part.id)).toBe(part);
    });
    const bikes = scene.children.filter((part) => part.name === "scooter");
    expect(bikes.filter((bike) => bike.layers.isEnabled(mechanic))).toHaveLength(1);
    expect(bikes.some((bike) => bike.layers.isEnabled(mini))).toBe(false);
  });
});

it("keeps the whole street inside the larger English frame through a full turn", () => {
  withWorkshop((scene) => {
    const points: Vector3[] = [];
    scene.traverse((part) => {
      // Contact shadows are soft planes that may fade past the frame.
      if (!(part instanceof Mesh) || [part.material].flat().some((m) => m.transparent)) return;
      const corners = new Box3().setFromBufferAttribute(part.geometry.attributes.position);
      const count = part instanceof InstancedMesh ? part.count : 1;
      for (let i = 0; i < count; i++) {
        const matrix = new Matrix4();
        if (part instanceof InstancedMesh) part.getMatrixAt(i, matrix);
        matrix.premultiply(part.matrixWorld);
        for (const x of [corners.min.x, corners.max.x])
          for (const y of [corners.min.y, corners.max.y])
            for (const z of [corners.min.z, corners.max.z])
              points.push(new Vector3(x, y, z).applyMatrix4(matrix));
      }
    });
    const { width, height, lift } = embeddedFrame;
    const target = new Vector3(0, 4.72, streetCenterZ);
    for (let degrees = 0; degrees < 360; degrees += 10) {
      const turn = (degrees * Math.PI) / 180;
      const eye = new Vector3(Math.sin(turn) * 22, 7.46, Math.cos(turn) * 22).add(target);
      const rig = new Object3D();
      rig.up.set(0, 1, 0);
      rig.matrix.lookAt(eye, target, rig.up).setPosition(eye).invert();
      let side = 0, top = -Infinity, bottom = Infinity;
      for (const point of points) {
        const seen = point.clone().applyMatrix4(rig.matrix);
        side = Math.max(side, Math.abs(seen.x));
        top = Math.max(top, seen.y);
        bottom = Math.min(bottom, seen.y);
      }
      expect(side).toBeLessThan(width / 2);
      expect(top).toBeLessThan(height / 2 + lift);
      expect(bottom).toBeGreaterThan(lift - height / 2);
    }
  });
});
