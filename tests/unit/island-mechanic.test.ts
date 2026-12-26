import { Box3, Matrix4, Mesh, Vector3 } from "three";
import { expect, it } from "vitest";
import { makeMechanic, mechanicPeriod } from "../../src/components/island/Mechanic";
import { makeScooter } from "../../src/components/island/Scooter";

const { root, station, update } = makeMechanic();
const lid = station.getObjectByName("lid")!;
const drawer = station.getObjectByName("drawer")!;
const wrench = root.getObjectByName("wrench")!;
const arms = root.children.filter((o) => o.name === "forearm");
const boots = root.children.filter((o) => o.name === "boot");
function pose(t: number) {
  update(t);
  root.updateMatrixWorld();
  station.updateMatrixWorld();
}

it("can seek independently and approaches the first frame without a turn or cut", () => {
  function sample(t: number) {
    pose(t);
    const matrices: number[] = [];
    for (const model of [root, station]) model.traverse((o) => matrices.push(...o.matrixWorld.elements));
    return matrices;
  }
  const start = sample(0);
  const end = sample(mechanicPeriod - 0.0001);
  expect(Math.max(...start.map((x, i) => Math.abs(x - end[i])))).toBeLessThan(0.001);
  const drawerOpen = sample(6.8);
  sample(21);
  expect(sample(6.8)).toEqual(drawerOpen);
  expect(sample(mechanicPeriod)).toEqual(start);
});

it("plants at least one supporting shoe throughout the walk and turns", () => {
  const toes = () => boots.map((b) => b.localToWorld(new Vector3(0, -0.07, 0.15)));
  pose(0);
  let prev = toes();
  for (let frame = 1; frame <= mechanicPeriod * 60; frame++) {
    pose(frame / 60);
    const now = toes();
    const planted = now.some((v, i) => v.distanceTo(prev[i]) < 1e-6 && Math.abs(clearance(v)) < 1e-6);
    expect(planted, "frame " + frame).toBe(true);
    expect(now[0].distanceTo(now[1])).toBeGreaterThan(0.1);
    prev = now;
  }
});

// Independent shop dimensions, including the inclined entrance plate.
function clearance(p: Vector3) {
  if (Math.abs(p.x + 0.98) > 0.95 || p.z < 2.667 || p.z > 3.635) return p.y;
  return (p.y - 0.005) * Math.cos(0.045) + (p.z - 3.15) * Math.sin(0.045) - 0.03;
}

it("rests both actual heels and forefeet on the ramp during descent, repair and rise", () => {
  const point = new Vector3();
  pose(14.8);
  const planted = boots.map((boot) => boot.matrixWorld.clone());
  for (let frame = 888; frame <= 1356; frame++) {
    pose(frame / 60);
    boots.forEach((boot, i) => {
      const mesh = boot.children[0] as Mesh;
      const positions = mesh.geometry.attributes.position;
      let heel = Infinity,
        forefoot = Infinity;
      for (let n = 0; n < positions.count; n++) {
        if (positions.getY(n) > -0.06) continue;
        point.fromBufferAttribute(positions, n).applyMatrix4(mesh.matrixWorld);
        const gap = clearance(point);
        if (gap < -0.0001) throw new Error("Sole below plate at frame " + frame);
        if (positions.getZ(n) < -0.04) heel = Math.min(heel, gap);
        if (positions.getZ(n) > 0.1) forefoot = Math.min(forefoot, gap);
      }
      expect(Math.max(heel, forefoot)).toBeLessThan(0.0001);
      expect(
        boot.matrixWorld.elements.every((value, n) => Math.abs(value - planted[i].elements[n]) < 1e-9),
      ).toBe(true);
    });
  }
});

it("moves the lid and rails only under the hand, and returns the same spanner to its recess", () => {
  pose(0);
  const point = new Vector3();
  let last = wrench.getWorldPosition(new Vector3());
  let maxOpen = 0,
    maxSlide = 0,
    maxError = 0;
  for (let frame = 1; frame <= mechanicPeriod * 100; frame++) {
    const angle = lid.rotation.z,
      extension = drawer.position.x;
    const t = frame / 100;
    pose(t);
    const [left, right] = arms.map((o) => o.localToWorld(new Vector3(0, -0.3, 0)));
    const grip = wrench.getWorldPosition(new Vector3());
    expect(last.distanceTo(grip)).toBeLessThan(0.04);
    last = grip;
    maxOpen = Math.max(maxOpen, lid.rotation.z);
    maxSlide = Math.max(maxSlide, drawer.position.x);
    if (angle !== lid.rotation.z || (t >= 3 && t <= 4.5))
      maxError = Math.max(maxError, left.distanceTo(lid.localToWorld(point.set(0.331, 0.013, 0.18))));
    if (extension !== drawer.position.x)
      maxError = Math.max(maxError, left.distanceTo(drawer.localToWorld(point.set(-2.317, 0.81, 1.49))));
    if (t >= 6.64 && t <= 28.42) maxError = Math.max(maxError, right.distanceTo(grip));
    else maxError = Math.max(maxError, grip.distanceTo(drawer.localToWorld(point.set(-2.47, 0.819, 1.24))));
    if (t >= 17 && t <= 20.2) {
      const socket = wrench.localToWorld(point.set(0, 0.17, -0.053));
      maxError = Math.max(maxError, socket.distanceTo(new Vector3(-1.108, 0.503, 2.267)));
    }
  }
  expect(maxOpen).toBeGreaterThan(1.4);
  expect(maxSlide).toBeGreaterThan(0.2);
  expect(maxError).toBeLessThan(0.02);
});

it("pulls and resets four times around the exhaust fastener", () => {
  for (let i = 0; i < 4; i++) {
    pose(17 + 0.8 * i);
    const start = wrench.getWorldPosition(new Vector3());
    pose(17.52 + 0.8 * i);
    expect(wrench.getWorldPosition(new Vector3()).y - start.y).toBeGreaterThan(0.1);
    pose(17.8 + 0.8 * i);
    expect(wrench.getWorldPosition(new Vector3()).distanceTo(start)).toBeLessThan(0.001);
  }
});

it("keeps body and tool clear of the scooter surface and lift through the cycle", () => {
  // A 1 cm grid of actual scooter vertices catches contact on the curved bodywork
  // without treating the gaps around the wheels and exhaust as solid boxes.
  const bike = makeScooter(0xfdb339);
  bike.position.set(-0.48, 0.3, 2.05);
  bike.updateMatrixWorld();
  const surface = new Set<number>();
  const p = new Vector3();
  const cell = () => (Math.round(p.x * 100) * 500 + Math.round(p.y * 100)) * 500 + Math.round(p.z * 100);
  bike.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const positions = o.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      p.fromBufferAttribute(positions, i).applyMatrix4(o.matrixWorld);
      surface.add(cell());
    }
  });
  for (let frame = 0; frame < mechanicPeriod * 30; frame++) {
    pose(frame / 30);
    root.traverse((o) => {
      if (!(o instanceof Mesh) || o.parent?.name === "exhaust-bolt") return;
      const positions = o.geometry.attributes.position;
      for (let i = 0; i < positions.count; i += 9) {
        p.fromBufferAttribute(positions, i).applyMatrix4(o.matrixWorld);
        if (p.x < -1.64 || p.z < 1.63 || p.z > 2.47) continue;
        if (p.y < 0.3 || surface.has(cell())) throw new Error(o.parent?.name + " at frame " + frame);
      }
    });
  }
});

it("narrows the eyes while working, blinks on a glance and resets after seeking", () => {
  const head = root.getObjectByName("head")!;
  const eyes = head.getObjectByName("eyes")!;
  pose(0);
  const relaxed = eyes.scale.y;
  pose(4);
  const focused = eyes.scale.y;
  expect(focused).toBeLessThan(relaxed);
  expect(focused).toBeGreaterThan(0.65);
  pose(4.76);
  expect(eyes.scale.y).toBeLessThan(0.1);
  pose(17.4);
  const working = head.rotation.x;
  pose(22.1);
  expect(head.rotation.y).toBeGreaterThan(0.8);
  expect(head.rotation.x).toBeLessThan(working);
  pose(4);
  expect(eyes.scale.y).toBe(focused);
});

it("keeps the curved bill above the open lids and clear of hands and tools throughout the cycle", () => {
  const head = root.getObjectByName("head")!;
  const eyes = head.getObjectByName("eyes") as Mesh;
  const face = head.children.find((part) => part instanceof Mesh && part !== eyes) as Mesh;
  pose(0);
  eyes.geometry.computeBoundingBox();
  const opening = eyes.geometry.boundingBox!;
  expect(opening.max.y - opening.min.y).toBeGreaterThan(13);

  // Isolate the projecting bill in head-local millimetres, beyond the nose.
  const brim = new Box3();
  const vertex = new Vector3();
  const positions = face.geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i);
    if (vertex.z > 125) brim.expandByPoint(vertex);
  }
  expect(brim.max.z).toBeGreaterThan(160);
  expect(brim.min.y).toBeGreaterThan(eyes.position.y + opening.max.y + 10);

  const relative = new Matrix4();
  const inverse = new Matrix4();
  const bounds = new Box3();
  for (let frame = 0; frame < mechanicPeriod * 30; frame++) {
    pose(frame / 30);
    inverse.copy(head.matrixWorld).invert();
    for (const part of [...arms, wrench, station]) {
      part.traverse((mesh) => {
        if (!(mesh instanceof Mesh)) return;
        relative.multiplyMatrices(inverse, mesh.matrixWorld);
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        if (!bounds.copy(mesh.geometry.boundingBox).applyMatrix4(relative).intersectsBox(brim)) return;
        const points = mesh.geometry.attributes.position;
        for (let i = 0; i < points.count; i++) {
          vertex.fromBufferAttribute(points, i).applyMatrix4(relative);
          if (brim.containsPoint(vertex)) throw new Error("Bill contact at frame " + frame);
        }
      });
    }
  }
});
