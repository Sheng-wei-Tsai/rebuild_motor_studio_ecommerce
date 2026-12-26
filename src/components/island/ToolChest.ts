import * as T from "three";
import { assemble, Kit, rbox, tube, type Vec } from "./Scooter";

// All dimensions in shop metres. Moving parts use their own hinge / rail frame.
const hinge = new T.Vector3(-2.68, 1.135, 1.2);
const latch = new T.Vector3(0.338, 0.019, 0.18);
const pull = new T.Vector3(-2.306, 0.81, 1.38);
const bed = new T.Vector3(-2.47, 0.819, 1.02);
const axis = new T.Vector3(0, 0, 1);

export function makeToolChest() {
  const enamel = (color: number, metalness = 0.26) =>
    new T.MeshStandardMaterial({ color, metalness, roughness: 0.36 });
  const materials = {
    black: enamel(0x15191f),
    red: enamel(0xcb1626),
    steel: enamel(0xc3cbd3, 0.62),
    gold: enamel(0xf7ad12),
    lining: enamel(0x373d47, 0),
  };
  type Finish = keyof typeof materials;
  const cabinet = new Kit<Finish>(),
    tray = new Kit<Finish>(),
    cover = new Kit<Finish>();
  function box(k: Kit<Finish>, m: Finish, at: Vec, size: Vec, radius = 0) {
    k.add(m, radius ? rbox(...size, radius) : new T.BoxGeometry(...size), at);
  }
  function cylinder(
    k: Kit<Finish>,
    m: Finish,
    at: Vec,
    radius: number,
    length: number,
    rotation: Vec = [0, 0, 0],
  ) {
    k.add(m, new T.CylinderGeometry(radius, radius, length, 14), at, rotation);
  }

  // Recessed kick plate, full extension rails, two stacks of drawer fronts.
  box(cabinet, "black", [-2.74, 0.055, 1.12], [0.65, 0.11, 1.44]);
  box(cabinet, "black", [-2.745, 0.407, 1.12], [0.74, 0.63, 1.59], 0.018);
  box(cabinet, "black", [-2.99, 0.815, 1.12], [0.25, 0.2, 1.59]);
  box(cabinet, "steel", [-2.72, 0.927, 1.12], [0.82, 0.055, 1.64], 0.009);
  for (const z of [0.338, 1.902]) box(cabinet, "black", [-2.74, 0.812, z], [0.75, 0.2, 0.026]);
  for (const [z, w] of [
    [0.54, 0.36],
    [1.32, 1.16],
  ]) {
    for (let i = 0; i < 6; i++) {
      const moving = i === 5 && w > 1;
      const k = moving ? tray : cabinet;
      const y = 0.202 + i * 0.12;
      box(k, "black", [-2.38, moving ? y - 0.017 : y, z], [0.03, moving ? 0.081 : 0.115, w], 0.005);
      box(k, "steel", [-2.34, y + 0.008, z], [0.046, 0.018, w - 0.048], 0.004);
    }
    box(cabinet, "black", [-2.36, 0.122, z], [0.03, 0.047, w]);
  }
  for (const z of [0.753, 1.887]) {
    box(cabinet, "steel", [-2.62, 0.782, z], [0.52, 0.035, 0.014]);
    box(tray, "black", [-2.6, 0.784, z], [0.46, 0.09, 0.012]);
    box(tray, "steel", [-2.59, 0.792, z], [0.45, 0.019, 0.017]);
  }
  box(tray, "lining", [-2.608, 0.752, 1.32], [0.47, 0.027, 1.12]);
  box(tray, "black", [-2.84, 0.785, 1.32], [0.014, 0.09, 1.12]);

  // Portable chest, open top, cantilever lip, recessed panel and carry handle.
  box(cabinet, "red", [-2.53, 0.986, 1.2], [0.31, 0.063, 0.72], 0.012);
  for (const x of [-2.677, -2.383]) {
    box(cabinet, "red", [x, 1.073, 1.2], [0.016, 0.124, 0.72], 0.005);
    box(cabinet, "steel", [x, 1.133, 1.2], [0.018, 0.005, 0.718]);
  }
  for (const z of [0.85, 1.55]) box(cabinet, "red", [-2.53, 1.07, z], [0.296, 0.13, 0.02]);
  box(cabinet, "lining", [-2.53, 1.059, 1.2], [0.28, 0.065, 0.68]);
  box(cabinet, "red", [-2.53, 1.109, 1.18], [0.28, 0.04, 0.012]);
  box(cover, "red", [0.15, 0.023, 0], [0.31, 0.046, 0.72], 0.012);
  box(cover, "lining", [0.15, 0, 0], [0.246, 0.005, 0.64], 0.002);
  for (const z of [-0.18, 0.18]) {
    cylinder(cabinet, "steel", [-2.68, 1.135, 1.2 + z], 0.012, 0.12, [Math.PI / 2, 0, 0]);
    box(cover, "steel", [0.311, 0.004, z], [0.018, 0.07, 0.046], 0.005);
    box(cover, "black", [0.324, 0.013, z], [0.014, 0.033, 0.033]);
    box(cabinet, "steel", [-2.37, 1.088, 1.2 + z], [0.012, 0.04, 0.045]);
    box(cover, "red", [0.15, -0.005, z], [0.247, 0.01, 0.016]);
  }
  cover.add(
    "black",
    tube(
      [
        [0.15, 0.04, -0.105],
        [0.15, 0.087, -0.08],
        [0.15, 0.087, 0.08],
        [0.15, 0.04, 0.105],
      ],
      0.014,
    ),
  );

  // Graduated sockets, two drivers and a row of combination spanners.
  for (let i = 0; i < 8; i++) {
    const r = 0.012 + i * 0.00145;
    const z = 1.21 + i * 0.043;
    for (const [k, x, y] of [
      [cabinet, -2.625, 1.092],
      [tray, -2.52, 0.765],
    ] as const) {
      cylinder(k, "steel", [x, y + 0.018, z], r, 0.036);
      cylinder(k, "black", [x, y + 0.036, z], r * 0.68, 0.002);
    }
  }
  for (const [x, m] of [
    [-2.56, "red"],
    [-2.47, "gold"],
  ] as const) {
    cylinder(cabinet, "steel", [x, 1.112, 1.39], 0.006, 0.18, [Math.PI / 2, 0, 0]);
    box(cabinet, m, [x, 1.112, 1.26], [0.039, 0.039, 0.113], 0.016);
  }
  function spanner(k: Kit<Finish>, x: number, y: number, z: number) {
    k.add("steel", new T.TorusGeometry(0.019, 0.006, 6, 16), [x, y, z - 0.09], [Math.PI / 2, 0, 0]);
    box(k, "steel", [x, y, z], [0.016, 0.01, 0.154]);
    k.add(
      "steel",
      tube(
        [
          [x - 0.018, y, z + 0.102],
          [x - 0.019, y, z + 0.08],
          [x, y, z + 0.074],
          [x + 0.019, y, z + 0.08],
          [x + 0.018, y, z + 0.102],
        ],
        0.007,
        12,
      ),
    );
  }
  for (const x of [-2.6, -2.52, -2.44]) spanner(cabinet, x, 1.101, 1.01);
  for (const x of [-2.445, -2.385]) spanner(tray, x, 0.775, 1.57);

  // Yellow meter, aerosols and cordless drill from the owner's bench.
  box(cabinet, "gold", [-2.64, 1.057, 0.71], [0.067, 0.205, 0.135], 0.012);
  box(cabinet, "black", [-2.604, 1.11, 0.71], [0.009, 0.067, 0.11]);
  cylinder(cabinet, "lining", [-2.6, 1.017, 0.71], 0.034, 0.024, [0, 0, Math.PI / 2]);
  for (const z of [1.66, 1.79]) {
    cylinder(cabinet, "steel", [-2.51, 1.067, z], 0.044, 0.225);
    cylinder(cabinet, "red", [-2.51, 1.122, z], 0.045, 0.035);
    cylinder(cabinet, "black", [-2.51, 1.19, z], 0.02, 0.023);
  }
  box(cabinet, "black", [-2.64, 0.987, 0.49], [0.113, 0.065, 0.152], 0.012);
  box(cabinet, "red", [-2.64, 1.078, 0.49], [0.067, 0.135, 0.062], 0.013);
  for (const [z, r, length, m] of [
    [0.465, 0.055, 0.144, "black"],
    [0.55, 0.05, 0.04, "red"],
    [0.595, 0.029, 0.058, "steel"],
  ] as const)
    cylinder(cabinet, m, [-2.64, 1.176, z], r, length, [Math.PI / 2, 0, 0]);

  // Secondary parts drawers and the small screen behind the red chest.
  box(cabinet, "black", [-2.93, 1.194, 0.606], [0.284, 0.479, 0.526], 0.012);
  for (let i = 0; i < 6; i++) {
    const y = 1.002 + 0.074 * i;
    box(cabinet, "red", [-2.781, y, 0.606], [0.023, 0.067, 0.481], 0.004);
    box(cabinet, "steel", [-2.764, y + 0.015, 0.606], [0.014, 0.012, 0.434]);
    box(cabinet, "black", [-2.766, y - 0.012, 0.606], [0.008, 0.024, 0.11]);
  }
  box(cabinet, "black", [-2.946, 1.49, 0.624], [0.047, 0.146, 0.086]);
  box(cabinet, "black", [-2.93, 1.681, 0.624], [0.058, 0.344, 0.574], 0.011);
  box(cabinet, "lining", [-2.897, 1.681, 0.624], [0.009, 0.31, 0.544]);
  box(cabinet, "steel", [-2.891, 1.777, 0.72], [0.004, 0.016, 0.276]);
  for (let i = 0; i < 4; i++)
    box(cabinet, i === 1 ? "gold" : "black", [-2.891, 1.715 - i * 0.039, 0.65], [0.004, 0.021, 0.416]);
  const root = assemble(cabinet.bake(), materials);
  root.name = "tool-chest";
  const lid = assemble(cover.bake(), materials),
    drawer = assemble(tray.bake(), materials);
  lid.name = "lid";
  lid.position.copy(hinge);
  drawer.name = "drawer";
  root.add(lid, drawer);
  for (const moving of [lid, drawer])
    moving.traverse((o) => {
      o.castShadow = false;
    });
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#d6dae1";
    ctx.font = "italic 900 84px Arial";
    ctx.fillText("Snap-on", 8, 78);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const badge = new T.Mesh(
      new T.PlaneGeometry(0.33, 0.062),
      new T.MeshBasicMaterial({ map, transparent: true }),
    );
    badge.position.set(-2.363, 0.777, 1.65);
    badge.rotation.y = Math.PI / 2;
    drawer.add(badge);
  }

  const clasp = new T.Vector3(),
    handle = new T.Vector3(),
    socket = new T.Vector3();
  function pose(open: number, extension: number) {
    lid.rotation.z = 1.49 * open;
    drawer.position.x = 0.228 * extension;
    clasp.copy(latch).applyAxisAngle(axis, lid.rotation.z).add(hinge);
    handle.copy(pull).add(drawer.position);
    socket.copy(bed).add(drawer.position);
  }
  return { root, pose, clasp, handle, socket };
}
