import { beforeAll, expect, it, vi } from "vitest";
import { Box3, InstancedMesh, Matrix4, Mesh, Raycaster, Scene, Vector3 } from "three";
import { installInterior, interiorView } from "../../src/components/island/Interior";
import { makeMechanic, mechanicPeriod } from "../../src/components/island/Mechanic";
import { makeToolChest } from "../../src/components/island/ToolChest";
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
  const station = makeToolChest();
  station.pose(0, 0);
  station.root.updateMatrixWorld();
  const base = station.root.children.find(child => child.name === "red")!;
  bounds.set("toolbox", new Box3().setFromObject(base, true));
  scene.updateMatrixWorld();
  // Test transformed vertices, including the individual parts within each batch.
  scene.traverse((mesh) => {
    if (mesh.name === "entry-tread") return;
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
        const x = v.x > 0 ? v.x - 2.38 : -v.x;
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

it("keeps the photo order along the bench wall and across the shop floor", () => {
  for (const row of [
    ["certificates", "television", "power", "lightbox", "blind", "parts-rack"],
    ["second-lift", "left-bank", "waste", "right-bank", "yellow-boxes", "column", "sofa", "desk"],
    ["small-chest", "toolbox", "parts-0", "parts-1", "drill", "vise"],
    ["tyre-changer", "stool", "lift", "cart", "ramp", "inspection-board", "cone"],
    ["regulator", "tool-board", "laptop", "tray"],
  ]) {
    const xs = row.map((name) => center(name).x);
    expect(xs, row.join(" ")).toEqual([...xs].sort((a, b) => a - b));
  }
  expect(center("television").y).toBeGreaterThan(center("lightbox").y);
  expect(center("cart").z).toBeGreaterThan(fixture("worktop").max.z);
  expect(fixture("waste").min.x).toBeGreaterThan(fixture("left-bank").max.x);
  expect(fixture("waste").max.x).toBeLessThan(fixture("right-bank").min.x);
});
it("puts the tyre changer and emissions tester where the large red chest stood", () => {
  const station = new Box3(new Vector3(-3.13, 0, 0.1), new Vector3(-1.9, 2, 1.94));
  for (const name of ["tyre-changer", "emissions"]) expect(station.containsPoint(center(name)), name).toBe(true);
  expect(fixture("tyre-changer").intersectsBox(fixture("emissions"))).toBe(false);
  // Keep the clamped wheel on the machine side of the aisle.
  expect(fixture("tyre-changer").max.x).toBeLessThan(-2);
  expect(fixture("tyre-changer").max.x).toBeGreaterThan(-2.5);
  expect(pieces.filter((p) => p.name === "emissions" && p.box.max.y > 1)).toEqual([]);
});
it("continues the blinds into an automatic door between the workshop and the reception", () => {
  const blind = fixture("blind"),
    door = fixture("sliding-door"),
    side = fixture("side-glass"),
    front = fixture("front-glass");
  // One line from the rear wall: blinds, doorway, parked leaf, corner column.
  expect(Math.abs(center("blind").x - center("sliding-door").x)).toBeLessThan(0.2);
  expect(blind.max.z).toBeLessThan(-0.88);
  expect(door.min.z).toBeGreaterThan(blind.max.z + 0.6);
  expect(door.max.z).toBeLessThan(front.min.z);
  for (const name of ["worktop", "workshop-rack", "yellow-boxes"])
    expect(fixture(name).max.x, name).toBeLessThan(side.min.x);
  for (const name of ["parts-rack", "ladder", "stairs", "auxiliary-bank", "fan", "barrel"]) {
    expect(fixture(name).min.x, name).toBeGreaterThan(side.max.x);
    expect(fixture(name).max.z, name).toBeLessThan(fixture("sofa").min.z);
  }
  // Cross the room behind the workstation, then turn towards the foot of the stairs.
  for (const [x1, x2, z1, z2] of [
    [1.1, 1.88, -0.84, -0.22],
    [1.88, 3.89, -1.31, -0.76],
    [3.08, 3.65, -1.83, -0.75],
    [4.28, 5.12, -1.8, 1.35],
    [4.5, 4.8, 1.35, 1.94],
  ]) {
    const way = new Box3(new Vector3(x1, 0.02, z1), new Vector3(x2, 2, z2));
    expect(pieces.filter((p) => p.box.intersectsBox(way)).map((p) => p.name)).toEqual([]);
  }
});
it("runs the black frame from the column towards the street, away from the desk", () => {
  const panel = fixture("front-glass");
  const column = center("column");
  expect(panel.min.x).toBeCloseTo(column.x);
  expect(panel.max.x).toBeCloseTo(column.x);
  expect(panel.min.z).toBeCloseTo(column.z);
  expect(panel.max.z).toBeCloseTo(fixture("reception-floor").max.z);
  expect(fixture("glass-marks").max.z).toBeGreaterThan(panel.max.z - 0.12);
  expect(fixture("ramp").max.x).toBeLessThan(fixture("partition").min.x);
  expect(fixture("partition").max.x).toBeLessThan(fixture("desk").min.x);
  expect(fixture("partition").max.z).toBeGreaterThanOrEqual(panel.max.z);
  expect(fixture("glass-marks").max.x).toBeCloseTo(column.x, 1);
  expect(fixture("spare").max.x).toBeLessThan(fixture("partition").min.x);
  expect(fixture("sofa").min.x).toBeGreaterThan(panel.max.x);
  // The two cushions sit ahead of the high back, looking into the collection area.
  const sofa = pieces.filter(p => p.name === "sofa");
  const back = sofa.filter(p => p.box.max.y > 0.7).reduce((box, p) => box.union(p.box), new Box3()).getCenter(new Vector3());
  const seat = sofa.filter(p => p.box.min.y > 0.27 && p.box.max.y < 0.42);
  expect(seat).toHaveLength(2);
  const middle = seat[0].box.clone().union(seat[1].box).getCenter(new Vector3());
  const forward = middle.clone().sub(back).setY(0).normalize();
  expect(forward.z).toBeLessThan(-0.99);
});
it("hangs the inspection sign on the front glass and seats guests along the extended street edge", () => {
  const sofa = fixture("sofa");
  expect(sofa.containsPoint(new Vector3(2.33, 0.3, 2.39))).toBe(true);
  expect(sofa.min.z).toBeGreaterThan(fixture("collection-mat").max.z + 0.6);
  for (const name of ["extinguisher", "cone", "ramp"]) {
    expect(sofa.intersectsBox(fixture(name)), name).toBe(false);
  }
  expect(fixture("cone").intersectsBox(fixture("ramp"))).toBe(false);
  expect(fixture("inspection-board").min.y).toBeGreaterThan(sofa.max.y);
  expect(scene.getObjectByName("notice")!.layers.isEnabled(workshopLayers.mechanic)).toBe(false);
  const label = center("notice");
  expect(label.z).toBeGreaterThan(center("sofa").z);
  expect(Math.hypot(label.x - 3.93, label.z - 0.91)).toBeGreaterThan(1.84);
  expect(label.z).toBeGreaterThan(center("inspection-board").z);
});
it("aligns the owner, keyboard and iMac with the left lift, at the street end of the divider", () => {
  const seat = pieces.find(p => p.name === "owner-chair" && p.box.min.y > 0.4 && p.box.max.y < 0.5)!.box.getCenter(new Vector3());
  const back = pieces.find(p => p.name === "owner-chair" && p.box.max.y > 1.05)!.box.getCenter(new Vector3());
  const forward = seat.clone().sub(back).setY(0).normalize();
  expect(forward.dot(center("lift").sub(seat).setY(0).normalize())).toBeGreaterThan(0.995);
  expect(fixture("desk").min.z).toBeGreaterThan(fixture("collection-mat").max.z);
  expect(fixture("owner-chair").min.z).toBeGreaterThan(fixture("stock-divider").max.z + 0.5);
  expect(center("desk").x).toBeGreaterThan(3.4);
  expect(center("desk").x).toBeLessThan(fixture("stock-divider").min.x);
  expect(fixture("imac").min.y).toBeCloseTo(fixture("desk").max.y);
  expect(fixture("keyboard").min.y).toBeCloseTo(fixture("desk").max.y);
  let previous = seat;
  for (const name of ["keyboard", "mac-display", "imac"]) {
    const next = center(name);
    expect(next.clone().sub(previous).setY(0).normalize().dot(forward), name).toBeGreaterThan(0.999);
    previous = next;
  }
});

it("extends reception to the curved glass without narrowing the lift or the path past the sofa", () => {
  const wood = fixture("reception-floor");
  expect(wood.min.x).toBeGreaterThan(fixture("lift").max.x);
  expect(wood.max.z).toBeGreaterThan(fixture("sofa").max.z);
  expect(fixture("desk").min.x - fixture("sofa").max.x).toBeGreaterThan(0.6);
  expect(fixture("desk").intersectsBox(fixture("column"))).toBe(false);
  expect(fixture("ladder").intersectsBox(fixture("stairs"))).toBe(false);
});
it("covers the repair floor in rubber and separates the collection, oil and stock areas", () => {
  const rubber = scene.getObjectByName("rubber-floor") as Mesh;
  const ray = new Raycaster();
  for (const x of [-2.65, -1.8, -0.6, 0.2, 1.18]) {
    for (const z of [-2.2, -0.5, 0.55, 1.3, 2.18]) {
      ray.set(new Vector3(x, 1, z), new Vector3(0, -1, 0));
      expect(ray.intersectObject(rubber)).toHaveLength(1);
    }
  }
  const mat = fixture("collection-mat"), divider = fixture("stock-divider");
  expect(mat.max.y).toBeCloseTo(0.019);
  expect(mat.min.x).toBeGreaterThan(fixture("partition").max.x);
  expect(mat.max.x).toBeLessThan(fixture("oil-rack").min.x);
  expect(fixture("oil-rack").max.x).toBeLessThan(divider.min.x);
  expect(divider.max.x - divider.min.x).toBeLessThan(0.1);
  expect(divider.max.z - divider.min.z).toBeGreaterThan(2.9);
  const rack = fixture("parts-rack");
  expect(rack.max.x).toBeCloseTo(fixture("reception-floor").max.x);
  expect(rack.max.x - rack.min.x).toBeCloseTo(0.47);
  expect(rack.max.z - rack.min.z).toBeGreaterThan(2);
  for (const name of ["parts-rack", "stock-bins"])
    expect(fixture(name).min.x - divider.max.x).toBeGreaterThan(0.9);
});

it("turns the original rack along the blinds without blocking the sliding door", () => {
  const rack = fixture("workshop-rack");
  expect(rack.max.x - rack.min.x).toBeCloseTo(0.343);
  expect(rack.max.z - rack.min.z).toBeCloseTo(0.701);
  expect(rack.min.z).toBeGreaterThan(-0.19);
  expect(rack.max.x).toBeLessThan(fixture("sliding-door").min.x);
  for (const { name, box } of pieces) {
    if (name !== "oil") continue;
    const shelf = box.min.x < 1.32 ? rack : fixture("oil-rack");
    expect(box.min.x).toBeGreaterThan(shelf.min.x);
    expect(box.max.x).toBeLessThan(shelf.max.x);
  }
});

it("keeps the second lift on the left wall", () => {
  const lift = fixture("second-lift");
  expect(lift.max.x).toBeLessThan(fixture("worktop").min.x);
  expect(lift.max.y).toBeCloseTo(0.622, 2);
  for (const name of ["tyre-changer", "emissions", "gas", "pump"])
    expect(lift.intersectsBox(fixture(name)), name).toBe(false);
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
    "oil-rack",
    "second-lift",
    "parts-rack",
    "column",
    "ladder",
    "tyre-changer",
    "gas",
    "stool",
    "extinguisher",
    "cone",
    "spare",
    "yellow-boxes",
    "lift",
    "partition",
    "sofa",
    "desk",
    "owner-chair",
  ]) {
    expect(Math.abs(fixture(name).min.y), name).toBeLessThan(0.011);
  }
  for (const name of ["small-chest", "toolbox", "parts-0", "parts-1", "drill", "tray", "vise"])
    expect(fixture(name).min.y, name).toBeCloseTo(fixture("worktop").max.y, 4);
  expect(fixture("laptop").min.y).toBeCloseTo(fixture("small-chest").max.y, 4);
  expect(fixture("worktop").min.y).toBeCloseTo(fixture("right-bank").max.y, 4);
  for (const name of ["lightbox", "certificates", "power", "tool-board", "regulator"])
    expect(fixture(name).min.z, name).toBeCloseTo(fixture("wall").max.z - 0.04, 3);
  expect(fixture("tv-post").min.y).toBeCloseTo(0);
  expect(fixture("television").intersectsBox(fixture("tv-post"))).toBe(true);
  expect(fixture("track").max.y).toBeCloseTo(fixture("wall").max.y);
});
it("respects both glass returns and the clear routes to the bench and around the lift", () => {
  expect([...outside]).toEqual([]);
  for (const [x1, x2, z1, z2] of [
    // Lane beside the lift, the way to the small red toolbox, and the rear of the lift.
    [-2.2, 0.9, 0.95, 1.6],
    [-1.65, -0.8, -1.55, 0.95],
    [-2.21, -1.66, 1.6, 2.72],
  ]) {
    const reserved = new Box3(new Vector3(x1, 0.011, z1), new Vector3(x2, 2.1, z2));
    expect(pieces.filter((p) => p.box.intersectsBox(reserved)).map((p) => p.name)).toEqual([]);
  }
  const lift = fixture("lift");
  expect(lift.min.x).toBeCloseTo(-1.64);
  expect(lift.max.x - lift.min.x).toBeCloseTo(2.32);
  expect(lift.min.z).toBeCloseTo(1.63);
  expect(lift.max.z).toBeCloseTo(2.47);
  expect(lift.max.y).toBeCloseTo(0.3, 5);
});
it("keeps the full loading ramp deployed inside the street-side mat with rubber exposed on all sides", () => {
  const deck = fixture("lift"), ramp = fixture("ramp"), mat = fixture("lift-mat");
  expect(ramp.min.x).toBeCloseTo(deck.max.x, 1);
  expect(ramp.max.x - deck.max.x).toBeGreaterThan(0.48);
  expect(ramp.max.y).toBeCloseTo(deck.max.y, 1);
  expect(ramp.min.y).toBeCloseTo(mat.max.y, 1);
  expect(ramp.max.z - ramp.min.z).toBeCloseTo(0.79);
  const whole = deck.clone().union(ramp);
  for (const axis of ["x", "z"] as const) {
    expect(whole.min[axis] - mat.min[axis]).toBeGreaterThan(0.09);
    expect(mat.max[axis] - whole.max[axis]).toBeGreaterThan(0.09);
  }
  expect(mat.max.x).toBeLessThan(fixture("partition").min.x);
});
it("leaves the shield, TV, stairs and desk visible in the orthographic cutaway", () => {
  const { yaw, rise } = interiorView;
  const eye = new Vector3(Math.sin(yaw) * 22, rise, Math.cos(yaw) * 22);
  const clear = ["side-glass", "front-glass", "door-glass"];
  function seen(target: Vector3) {
    const ray = new Raycaster(target.add(eye), eye.clone().normalize().negate());
    ray.layers.set(workshopLayers.mechanic);
    for (const { object, instanceId } of ray.intersectObject(scene)) {
      const name = object instanceof InstancedMesh ? object.userData.fixtures[instanceId!] : object.name;
      if (!clear.includes(name)) return name;
    }
  }
  for (const [name, x, y, z] of [
    ["shield", -0.42, 2.12, -2.332],
    ["television", -2.28, 2.42, -2.228],
  ] as const)
    for (const dx of [-0.42, 0, 0.42])
      for (const dy of [-0.21, 0, 0.21]) expect(seen(new Vector3(x + dx, y + dy, z)), name).toBe(name);
  // Sample each piece at its centre. Most of the reception must read through the glass.
  for (const [name, share] of [
    ["sofa", 0.3],
    ["desk", 0.3],
    ["parts-rack", 0.4],
    ["oil-rack", 0.12],
    ["workshop-rack", 0.3],
    ["second-lift", 0.4],
    ["stairs", 0.25],
    ["emissions", 0.4],
    ["tyre-changer", 0.6],
  ] as const) {
    const own = pieces.filter((p) => p.name === name);
    const visible = own.filter((p) => seen(p.box.getCenter(new Vector3())) === name);
    expect(visible.length / own.length, name).toBeGreaterThan(share);
  }
});

it("keeps the animated station at the bench and the mechanic clear of the new equipment", () => {
  const actor = makeMechanic();
  const obstacles = pieces.filter(({ box }) => box.max.y > 0.02 && box.max.x > -2.6 && box.min.x < 0.6);
  const point = new Vector3();
  const extent = new Box3();
  for (let frame = 0; frame < mechanicPeriod * 15; frame++) {
    actor.update(frame / 15);
    actor.root.updateMatrixWorld();
    const station = new Box3().setFromObject(actor.station, true);
    expect(station.max.z).toBeLessThan(-1.4);
    expect(station.min.x).toBeGreaterThan(fixture("left-bank").min.x);
    actor.root.traverse((mesh) => {
      if (!(mesh instanceof Mesh) || mesh.parent?.name === "exhaust-bolt") return;
      const g = mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      extent.copy(g.boundingBox!).applyMatrix4(mesh.matrixWorld);
      for (const { box, name } of obstacles) {
        if (!box.intersectsBox(extent)) continue;
        const vertices = g.attributes.position;
        for (let i = 0; i < vertices.count; i += 6) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
          if (box.containsPoint(point)) throw Error(mesh.parent?.name + " hit " + name + " at " + frame / 15);
        }
      }
    });
  }
});
