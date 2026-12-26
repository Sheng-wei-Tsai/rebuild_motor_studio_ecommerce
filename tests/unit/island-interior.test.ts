import { beforeAll, expect, it, vi } from "vitest";
import { Box3, InstancedMesh, Matrix4, Mesh, Raycaster, Scene, Vector3 } from "three";
import { installInterior, interiorView } from "../../src/components/island/Interior";
import { workshopLayers } from "../../src/components/island/Workshop";

const scene = new Scene();
const bounds = new Map<string, Box3>();
const pieces: { name: string; box: Box3 }[] = [];
const outside = new Set<string>();
function fixture(name: string) {
  const box = bounds.get(name);
  if (!box) throw Error("Missing " + name);
  return box;
}
function center(name: string) {
  return fixture(name).getCenter(new Vector3());
}

beforeAll(() => {
  const context = {
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    fillText: vi.fn(),
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  try {
    installInterior(scene, {} as HTMLImageElement, workshopLayers.mechanic);
  } finally {
    vi.unstubAllGlobals();
  }
  scene.updateMatrixWorld();
  // Test transformed vertices, including the individual parts within each batch.
  scene.getObjectByName("workshop-interior")!.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    const count = mesh instanceof InstancedMesh ? mesh.count : 1;
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < count; i++) {
      const box = new Box3(),
        mat = new Matrix4();
      let name = mesh.name;
      if (mesh instanceof InstancedMesh) {
        mesh.getMatrixAt(i, mat);
        name = mesh.userData.fixtures[i];
      }
      mat.premultiply(mesh.matrixWorld);
      for (let j = 0; j < pos.count; j++) {
        const v = new Vector3().fromBufferAttribute(pos, j).applyMatrix4(mat);
        box.expandByPoint(v);
        const x = Math.abs(v.x);
        if (
          name !== "wall" &&
          (Math.hypot(Math.max(0, x - 1.55), Math.max(0, v.z - 0.91)) > 1.9 ||
            (v.z < -1.94 && Math.hypot(Math.max(0, x - 2.65), Math.min(0.564, -1.94 - v.z)) > 0.8))
        )
          outside.add(name);
      }
      pieces.push({ name, box });
      bounds.set(name, (bounds.get(name) ?? new Box3()).union(box));
    }
  });
});

it("keeps the photo order from inspection station to blind and window stock", () => {
  for (const row of [
    ["certificates", "television", "power", "lightbox", "blind", "parts-rack"],
    ["emissions", "left-bank", "waste", "right-bank", "yellow-boxes", "column", "window-rack"],
    ["small-chest", "toolbox", "parts-0", "parts-1", "drill", "vise"],
    ["stool", "tyre-changer", "cart", "lift", "cone", "inspection-board", "extinguisher"],
    ["stairs", "barrel", "pump", "regulator", "tool-board", "laptop", "tray", "spare", "ladder", "oil"],
  ]) {
    const xs = row.map((name) => center(name).x);
    expect(xs, row.join(" ")).toEqual([...xs].sort((a, b) => a - b));
  }
  expect(center("television").y).toBeGreaterThan(center("lightbox").y);
  expect(center("auxiliary-bank").z).toBeGreaterThan(center("fan").z);
  expect(center("fan").z).toBeGreaterThan(center("barrel").z);
  expect(center("cart").z).toBeGreaterThan(fixture("worktop").max.z);
  expect(center("window-rack").z).toBeGreaterThan(fixture("parts-rack").max.z);
  expect(fixture("waste").min.x).toBeGreaterThan(fixture("left-bank").max.x);
  expect(fixture("waste").max.x).toBeLessThan(fixture("right-bank").min.x);
});
it("grounds fixtures, seats tools on the worktop and mounts the wall displays", () => {
  for (const name of [
    "left-bank",
    "right-bank",
    "waste",
    "cart",
    "stairs",
    "auxiliary-bank",
    "fan",
    "barrel",
    "emissions",
    "pump",
    "window-rack",
    "parts-rack",
    "column",
    "ladder",
    "tyre-changer",
    "gas",
    "stool",
    "extinguisher",
    "cone",
    "inspection-board",
    "spare",
    "yellow-boxes",
    "ramp",
    "lift",
  ]) {
    expect(Math.abs(fixture(name).min.y), name).toBeLessThan(0.011);
  }
  for (const name of ["small-chest", "toolbox", "parts-0", "parts-1", "drill", "tray", "vise"])
    expect(fixture(name).min.y, name).toBeCloseTo(fixture("worktop").max.y, 4);
  expect(fixture("laptop").min.y).toBeCloseTo(fixture("small-chest").max.y, 4);
  expect(fixture("worktop").min.y).toBeCloseTo(fixture("right-bank").max.y, 4);
  for (const name of ["lightbox", "certificates", "power", "tool-board", "regulator", "blind"])
    expect(fixture(name).min.z, name).toBeCloseTo(fixture("wall").max.z - 0.04, 3);
  expect(fixture("tv-post").min.y).toBeCloseTo(0);
  expect(fixture("television").intersectsBox(fixture("tv-post"))).toBe(true);
  expect(fixture("track").max.y).toBeCloseTo(fixture("wall").max.y);
});
it("respects both glass returns, station and walking envelope, including slanted parts", () => {
  expect([...outside]).toEqual([]);
  for (const [x1, x2, z1, z2] of [
    [-3.13, -2.31, 0.3, 1.94],
    [-2.3, 0.9, 0.95, 1.6],
  ]) {
    const reserved = new Box3(new Vector3(x1, 0.011, z1), new Vector3(x2, 2.1, z2));
    expect(pieces.filter((p) => p.box.intersectsBox(reserved)).map((p) => p.name)).toEqual([]);
  }
  const lift = fixture("lift");
  expect(lift.min.x).toBeCloseTo(-0.66);
  expect(lift.max.x).toBeCloseTo(1.66);
  expect(lift.min.z).toBeCloseTo(1.63);
  expect(lift.max.z).toBeCloseTo(2.47);
  expect(lift.max.y).toBeCloseTo(0.3, 5);
});
it("leaves clear lines of sight to the shield and TV in the orthographic cutaway", () => {
  const { yaw, rise } = interiorView;
  const eye = new Vector3(Math.sin(yaw) * 22, rise, Math.cos(yaw) * 22);
  for (const [name, x, y, z] of [
    ["shield", 0.38, 2.12, -2.332],
    ["television", -1.48, 2.42, -2.228],
  ] as const) {
    for (const dx of [-0.42, 0, 0.42])
      for (const dy of [-0.21, 0, 0.21]) {
        const ray = new Raycaster(new Vector3(x + dx, y + dy, z).add(eye), eye.clone().normalize().negate());
        ray.layers.set(workshopLayers.mechanic);
        const hit = ray.intersectObject(scene)[0];
        expect(
          hit.object instanceof InstancedMesh ? hit.object.userData.fixtures[hit.instanceId!] : hit.object.name,
        ).toBe(name);
      }
  }
});
