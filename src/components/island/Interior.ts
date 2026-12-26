import * as T from "three";
import { buildingCenter, collectionBay, extension, rightTangent, rightWall } from "./Footprint";
import { footplate, serviceLift } from "./ServiceBay";
import type { Vec } from "./Scooter";

// Eye offsets at the same 22 m orbit radius used by the street camera.
export const interiorView = { yaw: 0.22, rise: 8.5 } as const;

const black = 0x191e27,
  rubber = 0x242735,
  charcoal = 0x373c47,
  red = 0xc81d32,
  steel = 0xb0bbc3,
  silver = 0xe2e4e3,
  white = 0xf6f1de,
  cream = 0xe8dbb9,
  blue = 0x204b9e,
  green = 0x719940,
  half = Math.PI / 2;

// The bench wall sits left of the glazed reception. Their shared corner carries
// the column. Blinds and then the sliding door run along the side facing the workshop.
const benchShift = -0.8;
const corner = { x: 1.32, z: 0.6 } as const;
const receptionFront = 2.72;
const receptionRight = rightWall - 0.09;
const dividerX = receptionRight - 1.56;

type Instance = { name: string; color: number; matrix: T.Matrix4 };

// Keep local coordinates for each fixture, but draw the entire room in batches.
// Instance labels let geometry tests inspect the actual installed parts.
function fixtures(room: T.Group) {
  const cube = new T.BoxGeometry(),
    drum = new T.CylinderGeometry(0.5, 0.5, 1, 10),
    diffuser = new T.CylinderGeometry(0.5, 0.5, 1, 16),
    oval = new T.SphereGeometry(0.5, 8, 5),
    hoop = new T.TorusGeometry(0.5, 0.045, 4, 18),
    tyre = new T.TorusGeometry(0.19, 0.065, 7, 24);
  const parts = new Map<T.BufferGeometry, Instance[]>();
  function at(name: string, x = 0, y = 0, z = 0, yaw = 0) {
    const frame = new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    function add(
      g: T.BufferGeometry,
      color: number,
      a: number,
      b: number,
      c: number,
      w: number,
      h: number,
      d: number,
      rx = 0,
      ry = 0,
      rz = 0,
    ) {
      const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz));
      const matrix = new T.Matrix4()
        .compose(new T.Vector3(a, b, c), q, new T.Vector3(w, h, d))
        .premultiply(frame);
      if (!parts.has(g)) parts.set(g, []);
      parts.get(g)!.push({ name, color, matrix });
    }
    function bar(color: number, from: Vec, to: Vec, diameter: number) {
      const start = new T.Vector3(...from),
        delta = new T.Vector3(...to).sub(start);
      const centre = start.addScaledVector(delta, 0.5),
        length = delta.length();
      const angle = new T.Euler().setFromQuaternion(
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()),
      );
      add(drum, color, centre.x, centre.y, centre.z, diameter, length, diameter, angle.x, angle.y, angle.z);
    }
    return {
      box: add.bind(null, cube),
      cyl: add.bind(null, drum),
      lit: add.bind(null, diffuser),
      ball: add.bind(null, oval),
      ring: add.bind(null, hoop),
      tire: add.bind(null, tyre),
      bar,
    };
  }
  function finish() {
    const material = new T.MeshStandardMaterial({ roughness: 0.65, metalness: 0.08 });
    for (const [geometry, list] of parts) {
      const surface = geometry === diffuser ? new T.MeshBasicMaterial({ toneMapped: false }) : material;
      const batch = new T.InstancedMesh(geometry, surface, list.length);
      batch.userData.fixtures = list.map((p) => p.name);
      list.forEach(({ matrix, color }, i) => {
        batch.setMatrixAt(i, matrix);
        batch.setColorAt(i, new T.Color(color));
      });
      batch.castShadow = batch.receiveShadow = true;
      room.add(batch);
    }
  }
  return { at, finish };
}
type Place = ReturnType<typeof fixtures>["at"];

function decal(
  room: T.Group,
  name: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = Math.round((512 * h) / w);
  paint(canvas.getContext("2d")!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const face = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }),
  );
  face.name = name;
  face.position.set(x, y, z);
  room.add(face);
  return face;
}

function backWall(room: T.Group, at: Place, logo: HTMLImageElement) {
  const wall = at("wall");
  wall.box(0x515563, buildingCenter, 1.595, -2.59, 6.46 + extension, 3.19, 0.22);
  wall.box(charcoal, buildingCenter, 0.055, -2.46, 6.4 + extension, 0.11, 0.04);
  const shield = new T.Shape();
  shield.moveTo(0, 0.52);
  for (const [x, y] of [
    [-0.62, 0.3],
    [-0.62, -0.26],
    [0, -0.52],
    [0.62, -0.26],
    [0.62, 0.3],
    [0, 0.52],
  ]) {
    shield.lineTo(x, y);
  }
  const housing = new T.Mesh(
    new T.ExtrudeGeometry(shield, { depth: 0.145, bevelEnabled: false }),
    new T.MeshStandardMaterial({ color: 0x95152b }),
  );
  housing.name = "lightbox";
  housing.position.set(0.38 + benchShift, 2.12, -2.48);
  housing.castShadow = true;
  room.add(housing);
  decal(room, "shield", 0.38 + benchShift, 2.12, -2.332, 1.25, 1.05, (c) => c.drawImage(logo, 0, 0, 512, 430));
  // Vertical blinds screen the reception from the end of the workbench.
  const curtain = at("blind", corner.x - 0.09, 0, -1.69, half);
  curtain.box(steel, 0, 3.01, 0, 1.5, 0.05, 0.08);
  for (let i = -9; i <= 9; i++)
    curtain.box(i % 2 ? cream : 0xc6b796, i * 0.076, 1.535, 0, 0.085, 2.9, 0.022, 0, 0.38);

  const tv = at("television", -1.48 + benchShift, 0, -2.34);
  at("tv-post", -1.48 + benchShift, 0, -2.34).cyl(steel, 0, 1.595, 0, 0.055, 3.19, 0.055);
  tv.box(black, 0, 2.42, 0.055, 1.17, 0.7, 0.1);
  tv.box(0xa8c6ea, 0, 2.42, 0.112, 1.08, 0.61, 0.016);
  // A tiny motorcycle article, without readable text.
  for (let i = 0; i < 3; i++) {
    tv.box(0x394961, 0.09, 2.61 - i * 0.18, 0.125, 0.15, 0.105, 0.01);
    for (let k = 0; k < 3; k++)
      tv.box(0x526886, 0.32, 2.64 - i * 0.18 - k * 0.028, 0.125, 0.23 - k * 0.025, 0.012, 0.01);
  }
  for (const x of [-0.415, -0.165]) tv.ring(black, x, 2.4, 0.13, 0.113, 0.113, 0.16);
  tv.ball(0x822039, -0.3, 2.48, 0.13, 0.247, 0.109, 0.018);
  tv.bar(black, [-0.165, 2.4, 0.13], [-0.225, 2.57, 0.13], 0.024);
  tv.box(black, -0.34, 2.54, 0.13, 0.17, 0.03, 0.01);
  for (let k = 0; k < 3; k++) tv.box(0x556580, -0.29, 2.28 - k * 0.03, 0.13, 0.38 - k * 0.03, 0.014, 0.01);

  const warning = at("warning", -1.48 + benchShift, 1.97, -2.182);
  for (let i = 0; i < 9; i++) warning.box(0xffce17, 0, 0.088 - i * 0.021, 0, 0.023 * (i + 1), 0.022, 0.019);
  warning.box(steel, 0, 0, -0.085, 0.018, 0.014, 0.166);
  warning.box(black, 0, -0.003, 0.012, 0.017, 0.069, 0.01);
  warning.box(black, 0, -0.056, 0.012, 0.017, 0.017, 0.01);
  const power = at("power", -0.68 + benchShift, 0, -2.48);
  power.box(0x838388, 0, 2.59, 0.1, 0.34, 0.41, 0.2);
  power.box(charcoal, 0.1, 2.55, 0.206, 0.025, 0.083, 0.016);
  power.bar(steel, [0, 2.79, 0.078], [0, 3.08, 0.078], 0.027);
  power.bar(steel, [0, 3.08, 0.078], [-1.45, 3.08, 0.078], 0.027);
  power.bar(black, [-0.084, 2.384, 0.1], [-0.124, 2.26, 0.1], 0.014);
  power.bar(black, [-0.124, 2.26, 0.1], [-0.419, 2.35, 0.1], 0.014);
  power.ball(charcoal, 0, 1.98, 0.085, 0.49, 0.34, 0.17);
  power.ball(black, 0, 1.98, 0.11, 0.443, 0.294, 0.173);
  power.box(steel, 1.48, 1.31, 0.022, 0.145, 0.14, 0.044);
  for (const x of [1.45, 1.51]) power.box(black, x, 1.32, 0.047, 0.018, 0.045, 0.01);
  const tools = at("tool-board", -1.27 + benchShift, 1.64, -2.44);
  tools.box(cream, 0, 0, 0, 0.42, 0.49, 0.08);
  for (let i = -2; i <= 2; i++) {
    tools.box(steel, i * 0.073, -0.035, 0.058, 0.022, 0.235, 0.025);
    tools.ring(black, i * 0.073, 0.094, 0.06, 0.045, 0.045, 0.09);
    tools.box(i % 2 ? red : black, i * 0.073, -0.112, 0.074, 0.04, 0.122, 0.038);
  }
  const brand = (c: CanvasRenderingContext2D) => {
    c.fillStyle = "#c42030";
    c.font = "italic 900 112px Arial";
    c.fillText("Snap-on", 8, 102, 490);
  };
  decal(room, "tool-logo", -1.27 + benchShift, 1.81, -2.395, 0.39, 0.093, brand);
  const papers = at("certificates", -2.93, 0, -2.48);
  for (const [x, y] of [
    [-0.14, 2.02],
    [0.14, 2.02],
    [-0.14, 1.65],
    [0.14, 1.65],
    [0.44, 1.65],
    [-0.14, 1.28],
  ]) {
    papers.box(steel, x, y, 0.011, 0.255, 0.342, 0.022);
    papers.box(white, x, y, 0.025, 0.232, 0.315, 0.01);
    if (y < 1.4) papers.cyl(green, x, y, 0.034, 0.167, 0.012, 0.167, half);
    else {
      for (let i = 0; i < 4; i++)
        papers.box(0x939294, x, y + 0.08 - i * 0.042, 0.032, i === 0 ? 0.104 : 0.17, 0.012, 0.005);
      papers.box(red, x + 0.058, y - 0.103, 0.033, 0.046, 0.044, 0.006);
    }
  }
}

function inspection(at: Place) {
  const tester = at("emissions", -2.22, 0, 0.36, 0.3);
  for (const x of [-0.187, 0.187])
    for (const z of [-0.147, 0.147]) tester.ball(black, x, 0.05, z, 0.075, 0.1, 0.1);
  tester.box(cream, 0, 0.513, 0, 0.522, 0.85, 0.43);
  tester.box(0x42b4ca, 0, 0.425, 0.218, 0.495, 0.515, 0.012);
  tester.box(0xffdb55, 0, 0.795, 0.218, 0.496, 0.226, 0.016);
  tester.box(0x269b86, -0.107, 0.8, 0.235, 0.2, 0.099, 0.022);
  tester.box(black, 0, 0.942, 0.016, 0.38, 0.013, 0.284);
  for (let i = -1; i <= 1; i++) tester.cyl(white, 0.115 + i * 0.048, 0.807, 0.231, 0.034, 0.02, 0.034, half);
  const valve = at("regulator", -2.83, 1.18, -2.48);
  valve.bar(steel, [0, 0, 0], [0, 0, 0.18], 0.045);
  valve.cyl(red, 0, 0.064, 0.145, 0.092, 0.065, 0.092);
  for (const x of [-0.061, 0.061]) {
    valve.cyl(black, x, 0, 0.18, 0.113, 0.064, 0.113, half);
    valve.cyl(white, x, 0, 0.214, 0.087, 0.01, 0.087, half);
    valve.box(black, x, 0.009, 0.22, 0.009, 0.044, 0.01, 0, 0, 0.5);
  }
  const pump = at("pump", -2.66, 0, 0.3);
  pump.box(black, 0, 0.023, 0, 0.21, 0.046, 0.148);
  pump.cyl(black, 0, 0.36, 0, 0.051, 0.66, 0.051);
  pump.cyl(steel, 0, 0.754, 0, 0.025, 0.13, 0.025);
  pump.bar(black, [-0.112, 0.817, 0], [0.112, 0.817, 0], 0.038);
  pump.ring(black, 0.084, 0.286, 0, 0.19, 0.498, 0.22);
}
function drawers(at: Place, name: string, x: number, z: number, w: number, h: number, depth: number, yaw = 0) {
  const { box } = at(name, x, 0, z, yaw);
  // The left bank has a real open slot for the mechanic's sliding tray.
  const sliding = name === "left-bank";
  const height = sliding ? 0.82 : h;
  box(black, 0, height / 2, 0, w, height, depth);
  if (sliding) {
    for (const side of [-1, 1]) box(black, side * (w / 2 - 0.008), 0.89, 0, 0.016, 0.14, depth);
    box(black, 0, 0.89, -0.34, w, 0.14, 0.04);
  }
  for (let i = 0; i < (sliding ? 5 : 6); i++) {
    const y = h * (0.15 + i * 0.15);
    box(0x21252d, 0, y, depth / 2, w - 0.05, h * 0.14, 0.044);
    box(steel, 0, y + h * 0.053, depth / 2 + 0.03, w - 0.092, 0.021, 0.021);
  }
}

function can(at: Place, x: number, y: number, z: number, c: number) {
  const { cyl } = at("aerosol", x, y, z);
  cyl(silver, 0, 0.099, 0, 0.081, 0.198, 0.081);
  cyl(c, 0, 0.096, 0, 0.083, 0.108, 0.083);
  cyl(white, 0, 0.129, 0, 0.084, 0.017, 0.084);
  cyl(black, 0, 0.208, 0, 0.062, 0.021, 0.062);
  cyl(red, 0, 0.23, 0, 0.03, 0.023, 0.03);
}

function workbench(room: T.Group, at: Place) {
  const top = 1.04;
  const { box } = at("worktop", 0.16 + benchShift, 0, -2.06);
  box(steel, 0, 1, 0, 3.12, 0.08, 0.788);
  box(silver, 0, 1.023, 0.394, 3.12, 0.016, 0.014);
  for (const [name, bank] of [
    ["left-bank", -0.83],
    ["right-bank", 1.15],
  ] as const) {
    const x = bank + benchShift;
    drawers(at, name, x, -2.07, 1.074, 0.96, 0.72);
    if (name === "right-bank") decal(room, "drawer-logo", x - 0.24, 0.848, -1.685, 0.296, 0.071, (c) => {
      c.fillStyle = "#b0b5b8";
      c.font = "italic 900 110px Arial";
      c.fillText("Snap-on", 7, 100, 490);
    });
  }
  const bin = at("waste", 0.16 + benchShift, 0, -1.85);
  bin.cyl(0x9d9290, 0, 0.202, 0, 0.37, 0.404, 0.37);
  bin.cyl(0xeeb9b3, 0, 0.383, 0, 0.394, 0.085, 0.394);
  bin.cyl(charcoal, 0, 0.426, 0, 0.35, 0.004, 0.35);
  const small = at("small-chest", -1.1 + benchShift, top, -2.13);
  small.box(black, 0, 0.211, 0, 0.61, 0.422, 0.38);
  for (let i = 0; i < 5; i++) {
    small.box(red, 0, 0.05 + i * 0.08, 0.19, 0.556, 0.068, 0.033);
    small.box(steel, 0, 0.065 + i * 0.08, 0.212, 0.495, 0.019, 0.023);
  }
  const laptop = at("laptop", -1.1 + benchShift, top + 0.422, -2.13, 0.12);
  laptop.box(charcoal, 0, 0.011, 0, 0.391, 0.022, 0.24);
  laptop.box(black, 0, 0.134, -0.13, 0.39, 0.243, 0.017, -0.18);
  laptop.box(0x87b1d2, 0, 0.135, -0.12, 0.35, 0.204, 0.009, -0.18);
  for (let i = 0; i < 2; i++) {
    const bins = at("parts-" + i, -0.38 + benchShift + i * 0.464, top, -2.264);
    const rows = 3 - i;
    bins.box(black, 0, rows * 0.076, 0, 0.45, rows * 0.152, 0.215);
    for (let row = 0; row < rows; row++)
      for (let col = -1; col <= 1; col++) {
        const x = col * 0.145,
          y = 0.078 + row * 0.15;
        bins.box(0x8899a1, x, y, 0.108, 0.134, 0.137, 0.022);
        bins.box(0x475567, x, y - 0.017, 0.124, 0.104, 0.071, 0.011);
        bins.box(white, x, y + 0.043, 0.138, 0.114, 0.031, 0.029);
      }
  }
  const tray = at("tray", 0.026 + benchShift, top, -1.88);
  tray.box(steel, 0, 0.018, 0, 0.508, 0.036, 0.304);
  tray.box(0x665042, 0, 0.037, 0, 0.47, 0.005, 0.26);
  tray.bar(steel, [-0.22, 0.052, -0.09], [0.2, 0.052, 0.09], 0.024);
  for (const x of [0.49, 0.81]) {
    const drill = at("drill", x + benchShift, top, -1.97, -0.18);
    drill.box(black, 0, 0.028, 0, 0.168, 0.056, 0.123);
    drill.box(red, 0, 0.12, 0, 0.07, 0.168, 0.088, 0, 0, 0.16);
    drill.bar(charcoal, [-0.108, 0.219, 0], [0.096, 0.219, 0], 0.111);
    drill.bar(steel, [-0.18, 0.219, 0], [-0.108, 0.219, 0], 0.054);
    drill.box(red, 0.025, 0.219, 0, 0.103, 0.072, 0.116);
  }
  can(at, -0.91 + benchShift, top, -1.799, white);
  can(at, 1.324 + benchShift, top, -2.214, white);
  can(at, 1.035 + benchShift, top, -2.03, red);
  can(at, 1.17 + benchShift, top, -2.11, blue);
  const cloth = at("rag", 0.955 + benchShift, top, -1.806);
  cloth.box(0x549d91, 0, 0.019, 0, 0.206, 0.038, 0.135, 0, -0.12);
  cloth.bar(steel, [-0.086, 0.049, -0.035], [0.116, 0.049, 0.047], 0.017);
  const vice = at("vise", 1.52 + benchShift, top, -1.84);
  vice.cyl(red, 0, 0.036, 0, 0.244, 0.072, 0.244);
  vice.box(red, 0, 0.117, 0, 0.167, 0.123, 0.303);
  for (const z of [-0.11, 0.11]) {
    vice.box(red, 0, 0.19, z, 0.247, 0.105, 0.083);
    vice.box(steel, 0, 0.248, z, 0.252, 0.024, 0.086);
  }
  vice.bar(steel, [0, 0.123, 0.13], [0, 0.123, 0.231], 0.044);
  vice.bar(steel, [-0.123, 0.037, 0.23], [0.123, 0.203, 0.23], 0.02);
}

function stairs(at: Place) {
  // Behind the reception, against the rear wall. The treads rise towards the bench wall.
  const wall = at("brick-wall", 2.25 + buildingCenter, 0, -2.46);
  const width = 1.86 + extension, columns = 14;
  wall.box(0x787882, 0, 1.595, 0, width, 3.19, 0.04);
  for (let i = 0; i < 21; i++)
    for (let j = 0; j < columns + (i % 2); j++) {
      const left = Math.max(0, j - 0.5 * (i % 2)),
        right = Math.min(columns, j + 1 - 0.5 * (i % 2));
      wall.box(
        0xbbb9b7,
        ((left + right) / columns - 1) * width / 2,
        0.076 + i * 0.152,
        0.024,
        width / columns * (right - left) - 0.009,
        0.145,
        0.012,
      );
    }
  const flight = at("stairs", 3.28 + extension, 0, -2.14, -half);
  const steps = 19,
    rise = 3.19 / (steps + 1),
    run = (1.876 + extension) / steps;
  for (let i = 0; i < steps; i++) {
    const z = (i + 0.5) * run,
      y = (i + 1) * rise;
    const h = Math.min(y, 0.35);
    flight.box(0x99999e, 0, y - h / 2, z, 0.526, h, run);
    flight.box(0x5a5b62, 0, y - 0.017, z - 0.006, 0.532, 0.034, run + 0.012);
    if (y < 2.4) flight.bar(black, [0.246, y - 0.04, z], [0.246, y + 0.72, z], 0.022);
  }
  const top = Math.ceil(2.4 / rise) - 1;
  flight.bar(red, [0.246, rise + 0.72, run * 0.5], [0.246, top * rise + 0.72, run * (top - 0.5)], 0.041);
  flight.bar(red, [0.246, rise + 0.72, run * 0.5], [0.246, 0.46, run * 0.5], 0.041);
  flight.box(0x426086, -0.218, 0.6, 1.46 + extension, 0.05, 1.2, 0.8);
  drawers(at, "auxiliary-bank", 1.58, -1.62, 0.672, 0.91, 0.4, half);
  const fan = at("fan", 2.52, 0, -1.62, -0.32);
  fan.cyl(white, 0, 0.035, 0, 0.313, 0.07, 0.313);
  fan.cyl(steel, 0, 0.357, 0, 0.045, 0.65, 0.045);
  for (const d of [0.46, 0.36, 0.26]) fan.ring(silver, 0, 0.7, 0.071, d, d, 0.36);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    fan.bar(steel, [0, 0.7, 0.103], [0.23 * Math.sin(a), 0.7 + 0.23 * Math.cos(a), 0.071], 0.009);
    if (i % 2 === 0)
      fan.ball(0x7491b0, 0.115 * Math.sin(a), 0.7 + 0.115 * Math.cos(a), 0.019, 0.106, 0.205, 0.035, 0, 0, -a);
  }
  fan.ball(cream, 0, 0.7, 0.07, 0.123, 0.123, 0.116);
  const barrel = at("barrel", 2.35, 0, -2.12);
  barrel.cyl(0x203992, 0, 0.391, 0, 0.453, 0.782, 0.453);
  for (const y of [0.108, 0.634]) barrel.cyl(blue, 0, y, 0, 0.469, 0.035, 0.469);
  barrel.cyl(black, 0, 0.816, 0, 0.475, 0.073, 0.475);
}

// Glass screen. The automatic door continues the line of the blinds and opens
// between the workshop and the reception; its leaf slides towards the street.
function partition(room: T.Group, at: Place) {
  const { x, z } = corner, rear = -2.44, head = 2.36;
  // Keep the black frame on the left edge of the wood all the way to the street.
  const end = receptionFront, middle = (z + end) / 2;
  const door = { from: -0.88, to: -0.12 };
  const parked = z - 0.4,
    inside = x + 0.075;
  const frame = at("partition");
  frame.box(black, x, 3.12, (z + rear) / 2, 0.06, 0.05, z - rear);
  frame.box(black, x, head, middle, 0.06, 0.05, end - z);
  for (const b of [rear + 0.03, door.from, door.to, z]) frame.box(black, x, 1.57, b, 0.06, 3.14, 0.05);
  frame.box(black, x, head / 2, end, 0.06, head, 0.05);
  // Black operator rail and sensor on the street-facing stretch of glass.
  frame.box(black, x + 0.02, head + 0.064, middle, 0.096, 0.1, end - z);
  frame.box(charcoal, x - 0.028, head + 0.064, end - 0.46, 0.016, 0.053, 0.15);
  for (const h of [0.94, 1.18]) frame.box(steel, x + 0.032, h, end - 0.099, 0.064, 0.02, 0.022);
  frame.cyl(steel, x + 0.064, 1.06, end - 0.099, 0.026, 0.31, 0.026);
  for (const [a, b] of [
    [rear, door.from],
    [door.to, end],
  ])
    frame.box(black, x, 0.035, (a + b) / 2, 0.06, 0.07, b - a);
  // Operator housing, motion sensor and a flush floor track.
  const track = at("door-track");
  track.box(steel, inside, 0.005, (door.from + z) / 2, 0.03, 0.01, z - door.from);
  track.box(silver, inside, head + 0.09, (door.from + z) / 2, 0.13, 0.17, z - door.from);
  track.box(black, x - 0.045, head + 0.1, (door.from + door.to) / 2, 0.05, 0.055, 0.18);
  const leaf = at("sliding-door", inside, 0, parked);
  for (const b of [-0.37, 0.37]) leaf.box(black, 0, head / 2, b, 0.035, head - 0.03, 0.04);
  for (const y of [0.055, head - 0.03]) leaf.box(black, 0, y, 0, 0.035, 0.06, 0.78);
  leaf.box(steel, 0.03, 1.08, -0.32, 0.03, 0.36, 0.025);

  const glass = new T.MeshStandardMaterial({
    color: 0xbfe6f2,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    side: T.DoubleSide,
  });
  function pane(name: string, w: number, h: number, a: number, y: number, b: number, yaw = 0) {
    const sheet = new T.Mesh(new T.PlaneGeometry(w, h), glass);
    sheet.name = name;
    sheet.position.set(a, y, b);
    sheet.rotation.y = yaw;
    room.add(sheet);
  }
  const lintel = head + 0.17;
  pane("side-glass", door.from - rear, 3.05, x, 1.57, (door.from + rear) / 2, half);
  pane("side-glass", z - door.to, 3.05, x, 1.57, (door.to + z) / 2, half);
  pane("side-glass", door.to - door.from, 3.1 - lintel, x, (3.1 + lintel) / 2, (door.from + door.to) / 2, half);
  pane("front-glass", end - z, head - 0.09, x, head / 2 + 0.02, middle, half);
  pane("door-glass", 0.72, head - 0.1, inside, head / 2, parked, half);
  // Safety marks make the clear glass legible.
  const marks = at("glass-marks");
  for (let b = z + 0.15; b < end - 0.04; b += 0.077) marks.box(white, x + 0.004, 1.25, b, 0.004, 0.04, 0.04);
  for (const side of [-1, 1]) {
    const label = decal(room, "door-label", inside + side * 0.012, 1.46, parked, 0.52, 0.195, (c) => {
      c.fillStyle = "#c42030";
      c.fillRect(0, 0, 512, 192);
      c.fillStyle = "#ffffff";
      c.font = 'bold 128px "PingFang TC",sans-serif';
      c.fillText("自動門", 62, 142, 388);
    });
    label.rotation.y = side * half;
  }
}

// The owner looks across the desk at the scooter. Local +Z points towards the chair.
function reception(at: Place) {
  const oak = 0xb98a5c;

  const x = 3.68, z = 2.01;
  const yaw = Math.atan2(x - serviceLift.x, z - serviceLift.z);
  function atDesk(name: string, across: number, depth: number, height = 0.75, turn = 0) {
    return at(name, x + across * Math.cos(yaw) + depth * Math.sin(yaw), height,
      z - across * Math.sin(yaw) + depth * Math.cos(yaw), yaw + turn);
  }
  const desk = at("desk", x, 0, z, yaw);
  desk.box(oak, 0, 0.725, 0, 0.94, 0.05, 0.52);
  desk.box(charcoal, 0, 0.42, -0.21, 0.88, 0.56, 0.03);
  for (const edge of [-0.44, 0.44]) desk.box(charcoal, edge, 0.35, 0, 0.04, 0.7, 0.48);
  desk.box(charcoal, 0.32, 0.47, -0.02, 0.22, 0.44, 0.4);
  // Silver all-in-one, angled pedestal, glass display and aluminium chin.
  const mac = atDesk("imac", -0.075, -0.095);
  mac.box(silver, 0, 0.008, 0, 0.21, 0.016, 0.17);
  mac.box(steel, 0, 0.118, -0.041, 0.106, 0.22, 0.018, 0.26);
  mac.box(silver, 0, 0.277, 0, 0.555, 0.364, 0.029);
  mac.box(black, 0, 0.307, 0.016, 0.546, 0.304, 0.006);
  mac.ball(charcoal, 0, 0.127, 0.016, 0.027, 0.029, 0.004);
  mac.ball(charcoal, 0.006, 0.145, 0.016, 0.011, 0.008, 0.004);
  // The street-side camera now sees the aluminium back.
  mac.ball(charcoal, 0, 0.324, -0.016, 0.057, 0.063, 0.006);
  mac.ball(charcoal, 0.012, 0.363, -0.016, 0.021, 0.015, 0.005);
  const display = atDesk("mac-display", -0.075, -0.095);
  display.box(0x4a8fc5, 0, 0.307, 0.02, 0.518, 0.282, 0.003);
  display.box(0xa1d9e7, 0, 0.441, 0.022, 0.518, 0.014, 0.002);
  display.box(0xe4f1f3, -0.052, 0.312, 0.022, 0.285, 0.172, 0.002);
  display.box(0xbbcfdd, -0.163, 0.312, 0.024, 0.062, 0.172, 0.002);
  for (const [i, color] of [red, 0xeda644, green].entries())
    display.ball(color, -0.18 + i * 0.017, 0.386, 0.026, 0.012, 0.012, 0.003);
  for (const [i, color] of [blue, white, green, red, cream, blue, white].entries())
    display.box(color, (i - 3) * 0.031, 0.188, 0.022, 0.024, 0.024, 0.002);
  const keys = atDesk("keyboard", -0.075, 0.148);
  keys.box(silver, 0, 0.007, 0, 0.32, 0.014, 0.12);
  for (let row = -2; row <= 2; row++) keys.box(white, 0, 0.016, row * 0.022, 0.31, 0.004, 0.017);
  atDesk("mouse", 0.15, 0.148).ball(white, 0, 0.014, 0, 0.058, 0.027, 0.104);
  const papers = atDesk("desk-papers", 0.31, 0.089);
  papers.box(white, 0, 0.006, 0, 0.21, 0.012, 0.28);
  for (let i = 0; i < 4; i++) papers.box(0x939294, 0, 0.014, 0.09 - i * 0.045, 0.15, 0.002, 0.01);
  papers.bar(red, [0.126, 0.012, -0.08], [0.14, 0.012, 0.07], 0.012);
  const phone = atDesk("desk-phone", 0.36, -0.154);
  phone.box(black, 0, 0.022, 0, 0.13, 0.044, 0.15);
  phone.box(charcoal, -0.045, 0.055, 0, 0.035, 0.03, 0.16);

  const chair = atDesk("owner-chair", -0.075, 0.53, 0, Math.PI);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    chair.bar(black, [0, 0.075, 0], [0.2 * Math.sin(a), 0.055, 0.2 * Math.cos(a)], 0.032);
    chair.ball(black, 0.2 * Math.sin(a), 0.027, 0.2 * Math.cos(a), 0.054, 0.054, 0.054);
  }
  chair.cyl(steel, 0, 0.25, 0, 0.045, 0.34, 0.045);
  chair.box(black, 0, 0.45, 0, 0.42, 0.075, 0.4);
  chair.box(black, 0, 0.8, -0.18, 0.41, 0.56, 0.055, -0.1);
  chair.box(red, 0, 0.98, -0.166, 0.3, 0.035, 0.05, -0.1);

  // Guests sit against the front glass, facing the collection bay.
  const sofa = at("sofa", 2.27, 0, 2.42, Math.PI);
  for (const x of [-0.36, 0.36]) for (const z of [-0.17, 0.17]) sofa.cyl(steel, x, 0.06, z, 0.035, 0.12, 0.035);
  sofa.box(0x8d4a32, 0, 0.2, 0, 0.86, 0.16, 0.48);
  for (const x of [-0.2, 0.2]) sofa.box(0xc4764c, x, 0.345, 0.045, 0.39, 0.13, 0.39);
  // Split upholstered back, visible from the street.
  for (const side of [-1, 1]) {
    sofa.box(0x9c5538, side * 0.216, 0.51, -0.19, 0.428, 0.46, 0.1, -0.1);
    sofa.box(0xbd7049, side * 0.216, 0.728, -0.215, 0.422, 0.022, 0.104, -0.1);
  }
  for (const x of [-0.41, 0.41]) sofa.box(0x9c5538, x, 0.33, 0.01, 0.05, 0.2, 0.44);
}

function crate(at: Place, x: number, y: number, z: number, c: number, w: number, yaw = 0) {
  const { box } = at("crate", x, y, z, yaw);
  box(c, 0, 0.025, 0, w, 0.05, 0.36);
  for (const side of [-1, 1]) {
    for (const h of [0.1, 0.2, 0.26]) box(c, 0, h, side * 0.168, w, 0.031, 0.027);
    for (let j = -5; j <= 5; j++) box(c, (j * (w - 0.022)) / 10, 0.135, side * 0.168, 0.019, 0.27, 0.02);
    box(c, (side * (w - 0.022)) / 2, 0.126, 0, 0.022, 0.25, 0.34);
  }
}

function oil(at: Place, x: number, y: number, z: number, color: number, yaw = 0) {
  const { box, cyl, ball } = at("oil", x, y, z, yaw);
  box(color, 0, 0.116, 0, 0.133, 0.232, 0.137);
  ball(color, 0, 0.229, 0, 0.133, 0.088, 0.137);
  cyl(color === black ? red : color, -0.021, 0.279, 0, 0.071, 0.058, 0.071);
  box(white, 0, 0.129, 0.07, 0.109, 0.126, 0.009);
  box(color === black ? red : black, 0, 0.113, 0.076, 0.101, 0.072, 0.008);
}
function partsRack(room: T.Group, at: Place, z: number, index: number) {
  const centre = receptionRight - 0.235, yaw = -half;
  const rack = at("parts-rack", centre, 0, z, yaw);
  const binX = centre - 0.245 * Math.cos(yaw), binZ = z + 0.245 * Math.sin(yaw);
  const levels = [0.082, 0.57, 1.058, 1.546, 2.034];
  for (const y of levels) rack.box(cream, 0, y, 0, 1.02, 0.062, 0.47);
  for (const x of [-0.49, 0, 0.49])
    for (const b of [-0.21, 0.21]) {
      rack.box(cream, x, 1.033, b, 0.045, 2.066, 0.045);
      if (b < 0) continue;
      for (let j = 0; j < 19; j++) rack.box(charcoal, x, 0.125 + j * 0.1, b + 0.023, 0.015, 0.033, 0.004);
    }
  for (let row = 0; row < 4; row++) {
    const y = levels[row] + 0.031;
    if (row < 3) crate(at, binX, y, binZ, steel, 0.42, yaw);
    else rack.box(0xc28251, -0.245, y + 0.17, 0, 0.4, 0.34, 0.36);
    // Small-parts bins below boxed parts.
    const c = [blue, blue, red, green][(row + index) % 4];
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 2; k++) {
        const x = 0.1 + j * 0.148,
          b = y + 0.095 + k * 0.194;
        rack.box(c, x, b, 0, 0.142, 0.19, 0.34);
        rack.box(row < 2 ? 0x142854 : white, x, b + 0.012, 0.172, 0.118, 0.115, 0.008);
        rack.box(cream, x, b - 0.05, 0.18, 0.066, 0.026, 0.016);
      }
  }
  decal(room, "carton", binX + 0.186 * Math.sin(yaw), levels[3] + 0.22, binZ + 0.186 * Math.cos(yaw), 0.34, 0.093, (c) => {
    c.fillStyle = "#342a2b";
    c.font = "900 102px Arial";
    c.fillText("WÜRTH", 13, 109, 490);
  }).rotation.y = yaw;
  if (index === 1) {
    for (const x of [-0.24, 0.26]) rack.tire(rubber, x, 2.13, 0, 0.9, 0.9, 1, half);
  } else {
    for (const x of [-0.23, 0.23]) {
      rack.box(0xbd9362, x, 2.19, 0, 0.41, 0.25, 0.33);
      rack.box(cream, x, 2.191, 0, 0.045, 0.253, 0.333);
    }
  }
}

function stockroom(room: T.Group, at: Place) {
  // Leave a continuous aisle along the inner faces of the stock shelves.
  const wall = at("stock-divider", dividerX, 0, -0.37);
  wall.box(0xcfc3af, 0, 1.24, 0, 0.075, 2.48, 2.92);
  wall.box(cream, 0, 2.49, 0, 0.09, 0.03, 2.94);
  wall.box(0x755348, 0, 0.055, 0, 0.09, 0.11, 2.92);
  partsRack(room, at, -1.29, 0);
  partsRack(room, at, -0.23, 1);
  // Low boxed stock keeps the rounded end of the aisle open to the shopfront.
  const low = at("stock-bins", receptionRight - 0.34, 0, 0.78, -half);
  for (const y of [0.065, 0.5, 0.935]) low.box(cream, 0, y, 0, 0.91, 0.05, 0.44);
  for (const x of [-0.43, 0.43]) {
    for (const z of [-0.19, 0.19]) low.box(cream, x, 0.48, z, 0.04, 0.96, 0.04);
    for (const y of [0.26, 0.695]) {
      low.box(0xb68a60, x / 2, y, 0, 0.385, 0.34, 0.38);
      low.box(cream, x / 2, y, 0, 0.046, 0.343, 0.384);
    }
  }
  for (const x of [-0.22, 0.22]) low.tire(rubber, x, 1.02, 0, 0.81, 0.81, 1, half);
  const ladder = at("ladder", 2.05, 0, -1.57);
  for (const x of [-0.15, 0.15]) ladder.bar(silver, [x, 0, 0], [x, 1.9, -0.25], 0.04);
  for (let i = 1; i <= 6; i++)
    ladder.bar(steel, [-0.15, i * 0.278, -i * 0.0366], [0.15, i * 0.278, -i * 0.0366], 0.036);
  const boxes = at("yellow-boxes", 0.96, 0, -1.33);
  for (let i = 0; i < 3; i++) {
    boxes.box(0xe3a538, 0, 0.135 + i * 0.27, 0, 0.489, 0.27, 0.41);
    boxes.box(0xffc957, 0, 0.245 + i * 0.27, 0, 0.501, 0.05, 0.422);
    boxes.box(charcoal, 0, 0.168 + i * 0.27, 0.208, 0.156, 0.04, 0.012);
  }
}
function serviceEquipment(at: Place) {
  const tire = at("tyre-changer", -2.77, 0, 1.2, 0.42);
  tire.box(red, 0, 0.367, 0, 0.625, 0.734, 0.576);
  tire.box(charcoal, 0, 0.394, 0.291, 0.55, 0.502, 0.028);
  for (let i = -1; i <= 1; i++) tire.box(steel, i * 0.159, 0.093, 0.323, 0.084, 0.043, 0.122);
  tire.cyl(black, 0, 0.788, 0, 0.24, 0.11, 0.24);
  tire.cyl(steel, 0, 0.857, 0, 0.587, 0.06, 0.587);
  for (const x of [-0.163, 0.163])
    for (const z of [-0.163, 0.163]) tire.box(cream, x, 0.929, z, 0.09, 0.093, 0.09);
  // The wheel being changed, clamped within reach of the mechanic.
  tire.tire(rubber, 0, 0.965, 0, 1, 1, 1, half);
  tire.cyl(silver, 0, 0.965, 0, 0.27, 0.05, 0.27);
  tire.cyl(charcoal, 0, 0.995, 0, 0.07, 0.03, 0.07);
  tire.box(black, -0.23, 1.13, -0.241, 0.139, 1.522, 0.127);
  tire.box(black, -0.103, 1.711, -0.241, 0.38, 0.112, 0.146);
  tire.bar(steel, [0.058, 1.711, -0.23], [0.058, 1.711, 0.077], 0.087);
  tire.cyl(black, 0.058, 1.58, 0.077, 0.075, 0.74, 0.075);
  tire.cyl(steel, -0.23, 1.506, -0.164, 0.116, 0.044, 0.116, half);
  tire.cyl(white, -0.23, 1.506, -0.14, 0.087, 0.013, 0.087, half);
  tire.box(black, -0.22, 1.518, -0.129, 0.012, 0.055, 0.01, 0, 0, -0.64);
  tire.bar(black, [0.062, 1.704, -0.221], [0.32, 1.155, -0.171], 0.026);
  tire.bar(black, [0.32, 1.155, -0.171], [0.29, 0.688, -0.077], 0.026);
  tire.box(steel, 0.058, 1.206, 0.077, 0.143, 0.072, 0.082);
  const gas = at("gas", -3.05, 0, 0.62);
  gas.cyl(0x4d635d, 0, 0.485, 0, 0.234, 0.97, 0.234);
  gas.ball(0x4d635d, 0, 0.968, 0, 0.233, 0.202, 0.233);
  gas.cyl(steel, 0, 1.104, 0, 0.065, 0.103, 0.065);
  gas.cyl(white, 0, 1.155, 0.034, 0.092, 0.048, 0.092, half);

  const cart = at("cart", -0.28, 0, -0.67);
  for (const x of [-0.306, 0.306])
    for (const z of [-0.193, 0.193]) {
      cart.cyl(black, x, 0.053, z, 0.106, 0.041, 0.106, half);
      cart.cyl(steel, x, 0.567, z, 0.029, 0.962, 0.029);
    }
  for (let i = 0; i < 4; i++) {
    const y = 0.13 + i * 0.283;
    cart.box(black, 0, y, 0, 0.658, 0.051, 0.424);
    for (const z of [-0.203, 0.203]) cart.box(charcoal, 0, y + 0.037, z, 0.672, 0.09, 0.033);
  }
  for (let i = -2; i <= 2; i++)
    can(at, -0.28 + i * 0.106, 1.004, -0.676, [white, red, blue, black, red][i + 2]);
  for (let i = -1; i <= 1; i++) {
    cart.box(i === 0 ? red : steel, 0.171 * i, 0.493, 0, 0.142, 0.1, 0.255);
    cart.cyl(cream, i * 0.149, 0.798, 0, 0.106, 0.155, 0.106);
    cart.cyl(white, i * 0.149, 0.89, 0, 0.053, 0.079, 0.053);
    cart.box(red, i * 0.149 - 0.026, 0.932, 0, 0.111, 0.031, 0.042);
  }
}

// Both the rotated workshop rack and the longer oil rack face left.
function oilRack(at: Place, name: string, x: number, z: number) {
  const shelf = at(name, x, 0, z, -half);
  for (const y of [0.073, 0.534, 0.995, 1.456]) shelf.box(0x727e87, 0, y, 0, 0.701, 0.06, 0.343);
  for (const x of [-0.322, 0.322])
    for (const z of [-0.15, 0.15]) shelf.cyl(steel, x, 0.75, z, 0.041, 1.5, 0.041);
  for (let i = -1; i <= 1; i++) {
    const slot = z + i * 0.195;
    for (const y of [0.103, 0.564, 1.025]) oil(at, x - 0.02, y, slot, y > 1 ? green : black, -half);
    can(at, x, 1.486, slot, i ? red : blue);
  }
}
function inspectionSign(scene: T.Scene) {
  const sign = new T.Group();
  sign.name = "inspection-sign";
  const { at, finish } = fixtures(sign);
  // Hang just inside the second curved pane, tangent to the glass.
  const angle = 3 * Math.PI / 16;
  const x = rightTangent + 1.84 * Math.sin(angle), z = 0.91 + 1.84 * Math.cos(angle);
  const board = at("inspection-board", x, 1.39, z, angle);
  board.box(black, 0, 0, 0, 0.61, 0.57, 0.028);
  for (const u of [-0.228, 0.228]) {
    board.cyl(steel, u, 0.39, 0.031, 0.056, 0.022, 0.056, half);
    board.bar(steel, [u, 0.39, 0.029], [u, 0.26, 0.013], 0.012);
  }
  const notice = decal(sign, "notice", x + 0.016 * Math.sin(angle), 1.39, z + 0.016 * Math.cos(angle), 0.59, 0.55, (c) => {
    c.fillStyle = "#f4f5ec";
    c.font = 'bold 76px "PingFang TC",sans-serif';
    c.fillText("機車排氣檢驗站", 10, 214, 489);
    c.fillText("好發達車業", 62, 335, 388);
  });
  notice.rotation.y = angle;
  board.cyl(green, 0, -0.201, 0.017, 0.085, 0.006, 0.085, half);
  finish();
  scene.add(sign);
}

function windowDisplay(at: Place) {
  const fire = at("extinguisher", 1.55, 0, 1.61);
  fire.cyl(red, 0, 0.286, 0, 0.211, 0.572, 0.211);
  fire.ball(red, 0, 0.568, 0, 0.21, 0.147, 0.21);
  fire.cyl(white, 0, 0.354, 0, 0.216, 0.166, 0.216);
  fire.cyl(black, 0, 0.669, 0, 0.056, 0.095, 0.056);
  fire.box(black, 0.049, 0.721, 0, 0.19, 0.032, 0.056);
  fire.bar(black, [-0.03, 0.674, 0], [-0.143, 0.297, 0], 0.026);
  const cone = at("cone", 4.98, 0, 1.75);
  cone.box(red, 0, 0.028, 0, 0.284, 0.056, 0.284);
  for (let i = 0; i < 10; i++) {
    const d = 0.239 - 0.021 * i;
    cone.cyl(i === 5 || i === 6 ? white : red, 0, 0.087 + i * 0.062, 0, d, 0.062, d);
  }
  const stool = at("stool", -2.55, 0, 2.21);
  stool.cyl(black, 0, 0.723, 0, 0.396, 0.072, 0.396);
  stool.ring(black, 0, 0.241, 0, 0.342, 0.342, 0.342, half);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) stool.bar(black, [x * 0.14, 0, z * 0.14], [x * 0.097, 0.701, z * 0.097], 0.024);
  crate(at, -2.72, 0, 1.85, black, 0.491);
  // Stand the spare on the workshop side of the glass.
  const loose = at("spare", 1.205, 0, 1.13, half);
  loose.tire(rubber, 0, 0.255, 0, 1, 1, 1);

  const pot = at("plant", -2.55, 0.36, 2.216);
  pot.bar(black, [0, 2.48, 0], [0, 2.7, 0], 0.017);
  pot.cyl(0x955742, 0, 2.422, 0, 0.248, 0.182, 0.248);
  for (let i = 0; i < 13; i++) {
    const x = Math.sin(i * 2.4) * 0.164,
      z = Math.cos(i * 2.4) * 0.164;
    const y = 2.27 - (i % 4) * 0.112;
    pot.bar(0x527037, [0, 2.52, 0], [x, 2.46, z], 0.015);
    pot.bar(0x527037, [x, 2.46, z], [x, y, z], 0.015);
    for (let j = 0; j < 3; j++)
      pot.ball(
        [0x487542, 0x69973a, 0x8aaa54][j],
        x,
        y + j * 0.088,
        z,
        0.086,
        0.137,
        0.045,
        0,
        i,
        j % 2 ? -0.48 : 0.48,
      );
  }
}

function floor(room: T.Group, at: Place) {
  // Parallel inset of the glazing. The street paving remains underneath.
  const outline = new T.Shape();
  outline.moveTo(-3.17, 2.48);
  outline.lineTo(-3.38, 1.94);
  outline.lineTo(-3.38, -0.91);
  outline.absarc(-1.55, -0.91, 1.83, Math.PI, Math.PI * 1.5, false);
  outline.lineTo(rightTangent, -2.74);
  outline.absarc(rightTangent, -0.91, 1.83, -half, 0, false);
  outline.lineTo(3.38 + extension, 1.94);
  outline.lineTo(3.17 + extension, 2.48);
  outline.closePath();
  // Bake contact shading into the continuous black rubber floor. Static prop shadows remain
  // anchored at night without rendering additional shadow maps.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#303440";
  ctx.fillRect(0, 0, 512, 512);
  for (const [x, z, r] of [
    [-0.28, -0.67, 0.66],
    [-2.77, 1.2, 0.73],
    [-2.22, 0.36, 0.6],
    [-3.05, 0.62, 0.3],
    [-2.55, 2.21, 0.36],
    [-2.72, 1.85, 0.44],
    [corner.x, corner.z, 0.33],
    [1.205, 1.13, 0.32],
    [0.96, -1.33, 0.55],
    [1.04, 0.2, 0.6],
    [-1.6, -1.88, 1.13],
    [0.36, -1.88, 1.16],
    [-0.64, -1.85, 0.52],
    [-2.76, -1.6, 0.8],
    [-2.76, -0.6, 0.8],
  ]) {
    const u = 256 + x * 64,
      v = 256 + z * 64;
    const gradient = ctx.createRadialGradient(u, v, 0, u, v, r * 64);
    gradient.addColorStop(0, "#1d1827da");
    gradient.addColorStop(0.47, "#29202e64");
    gradient.addColorStop(1, "#322f3a00");
    ctx.fillStyle = gradient;
    ctx.fillRect(u - r * 64, v - r * 64, r * 128, r * 128);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.repeat.setScalar(0.125);
  map.offset.setScalar(0.5);
  const slab = new T.Mesh(
    new T.ExtrudeGeometry(outline, { depth: 0.086, bevelEnabled: false }),
    new T.MeshStandardMaterial({ map, roughness: 0.95 }),
  );
  slab.rotation.x = -half;
  slab.position.y = -0.084;
  slab.name = "rubber-floor";
  slab.receiveShadow = true;
  room.add(slab);
  // Extend the reception floor to the curved storefront, stopping at the service bay.
  const reception = new T.Shape();
  reception.moveTo(corner.x + 0.03, 1.85);
  reception.lineTo(receptionRight, 1.85);
  reception.lineTo(receptionRight, -0.91);
  reception.absarc(rightTangent, -0.91, 1.81, 0, -half, true);
  reception.lineTo(corner.x + 0.03, -receptionFront);
  reception.closePath();
  const wood = new T.Mesh(
    new T.ExtrudeGeometry(reception, { depth: 0.009, bevelEnabled: false }),
    new T.MeshStandardMaterial({ color: 0x9b7a5a, roughness: 0.76 }),
  );
  wood.rotation.x = -half;
  wood.position.y = 0.001;
  wood.name = "reception-floor";
  wood.receiveShadow = true;
  room.add(wood);

  const bay = collectionBay;
  const mat = at("collection-mat", bay.x, 0, bay.z);
  mat.box(rubber, 0, bay.surface - 0.004, 0, bay.width, 0.008, bay.depth);
  for (const side of [-1, 1])
    mat.box(black, side * (bay.width / 2 - 0.02), bay.surface, 0, 0.025, 0.002, bay.depth);
  // The installed mat extends beyond the ramp toe and both long edges of the deck.
  at("lift-mat", -0.24, 0, 2.05).box(rubber, 0, 0.005, 0, 3.04, 0.006, 1.06);
  const lift = at("lift", serviceLift.x, 0, serviceLift.z);
  for (const z of [-0.3, 0.3]) {
    lift.box(black, 0, 0.033, z, 2.12, 0.05, 0.108);
    for (const s of [-1, 1]) lift.box(0x4a5362, 0, 0.139, z + s * 0.033, 1.36, 0.05, 0.064, 0, 0, s * 0.143);
    for (const x of [-0.668, 0, 0.668]) {
      const pins = x === 0 ? [0.139] : [0.045, 0.233];
      for (const y of pins) lift.cyl(steel, x, y, z + Math.sign(z) * 0.073, 0.058, 0.022, 0.058, half);
    }
  }
  lift.box(black, 0, 0.24, 0, serviceLift.width, 0.08, 0.84);
  lift.box(0x606876, 0, 0.29, 0, serviceLift.width - 0.004, 0.02, 0.833);
  lift.box(red, 0, 0.234, 0.418, 2.13, 0.027, 0.004);
  const slope = at("ramp", serviceLift.x + serviceLift.width / 2 + 0.241, 0, serviceLift.z, Math.PI);
  slope.box(charcoal, 0, 0.151, 0, 0.553, 0.024, 0.79, 0, 0, 0.518);
  for (let i = -3; i <= 3; i++)
    for (let j = -4; j <= 4; j++) {
      const x = i * 0.061;
      slope.box(steel, x, 0.167 + x * 0.57, j * 0.08, 0.053, 0.009, 0.014, 0, j % 2 ? 0.52 : -0.52, 0.518);
    }
  for (let i = -10; i <= 10; i++)
    for (let j = -3; j <= 3; j++) {
      lift.box(steel, i * 0.104, 0.299, j * 0.104, 0.065, 0.002, 0.015, 0, (i + j) % 2 ? 0.59 : -0.59);
    }
}

// The second bay, raised and waiting beside the left wall.
function spareLift(at: Place) {
  const deck = 0.62,
    lift = at("second-lift", -2.76, 0, -1.08, half);
  const arm = Math.atan2(deck - 0.14, 1.5);
  lift.box(rubber, 0, 0.005, 0, 2.12, 0.006, 0.92);
  for (const z of [-0.29, 0.29]) {
    lift.box(black, 0, 0.033, z, 1.94, 0.05, 0.108);
    for (const s of [-1, 1])
      lift.box(0x4a5362, 0, deck / 2 - 0.02, z + s * 0.033, 1.5 / Math.cos(arm), 0.06, 0.06, 0, 0, s * arm);
    for (const [x, y] of [
      [0, deck / 2 - 0.02],
      [-0.74, 0.06],
      [0.74, 0.06],
      [-0.74, deck - 0.1],
      [0.74, deck - 0.1],
    ])
      lift.cyl(steel, x, y, z + Math.sign(z) * 0.073, 0.058, 0.022, 0.058, half);
  }
  lift.box(black, 0, deck - 0.06, 0, 2, 0.08, 0.8);
  lift.box(0x606876, 0, deck - 0.01, 0, 1.996, 0.02, 0.793);
  for (const z of [-0.401, 0.401]) lift.box(red, 0, deck - 0.066, z, 1.84, 0.027, 0.004);
  for (let i = -8; i <= 8; i++)
    for (let j = -3; j <= 3; j++)
      lift.box(steel, i * 0.112, deck + 0.001, j * 0.1, 0.065, 0.002, 0.015, 0, (i + j) % 2 ? 0.59 : -0.59);
}

function lighting(at: Place) {
  const rail = at("track");
  at("column").cyl(0xa3988f, corner.x, 1.595, corner.z, 0.234, 3.19, 0.234);
  const z = -1.733;
  rail.box(black, -0.735, 3.06, z, 3.67, 0.046, 0.042);
  for (const x of [-1.3, -0.45, 0.4, 1.08]) {
    rail.cyl(black, x, 3.12, z, 0.022, 0.14, 0.022);
    rail.cyl(black, x, 2.997, z, 0.037, 0.108, 0.037);
    rail.cyl(black, x, 2.896, z, 0.147, 0.158, 0.147, 0.25);
    rail.lit(0xffedbb, x, 2.818, z - 0.021, 0.115, 0.011, 0.115, 0.25);
  }
  rail.box(black, 1.08, 3.06, -0.767, 0.043, 0.041, 1.977);
  rail.box(black, -2.55, 3.06, 0.25, 0.043, 0.041, 4.01);
  rail.box(black, -0.35, 3.06, 1.188, 0.057, 0.04, 0.077);
  for (const x of [-2.55, -0.35]) {
    rail.cyl(black, x, 3.021, 1.188, 0.019, 0.338, 0.019);
    rail.ball(0x434550, x, 2.847, 1.188, 0.477, 0.19, 0.477);
    rail.cyl(steel, x, 2.793, 1.188, 0.487, 0.059, 0.487);
    rail.lit(0xfff2cd, x, 2.76, 1.188, 0.45, 0.02, 0.45);
  }
  const pendant = at("reception-light", 3.53, 0, -0.55);
  pendant.cyl(black, 0, 2.94, 0, 0.018, 0.5, 0.018);
  pendant.ball(0x434550, 0, 2.66, 0, 0.36, 0.16, 0.36);
  pendant.lit(0xfff2cd, 0, 2.6, 0, 0.33, 0.02, 0.33);
  const reel = at("air-hose", 1.03, 0, -1.2);
  reel.cyl(black, 0, 2.916, 0, 0.038, 0.286, 0.038);
  for (let i = -2; i <= 2; i++) reel.ring(red, 0, 2.686, i * 0.037, 0.339, 0.339, 0.453);
  reel.cyl(charcoal, 0, 2.686, 0, 0.239, 0.202, 0.239, half);
  reel.bar(red, [0.171, 2.686, 0], [0.171, 1.976, 0], 0.026);
  reel.cyl(steel, 0.171, 1.976, 0, 0.049, 0.142, 0.049);
}

// Follow the existing street ramp; keep its tread out of the cutaway.
function doorway(scene: T.Scene) {
  const tread = new T.InstancedMesh(
    new T.BoxGeometry(0.074, 0.006, 0.018),
    new T.MeshStandardMaterial({ color: 0xc3ced3 }),
    17 * 8,
  );
  const transform = new T.Matrix4().makeRotationX(footplate.pitch).setPosition(footplate.x, footplate.y, footplate.z);
  for (let i = 0; i < 17; i++)
    for (let j = 0; j < 8; j++) {
      const diamond = new T.Matrix4()
        .makeRotationY((i + j) % 2 ? 0.63 : -0.63)
        .setPosition((i - 8) * 0.105, 0.031, (j - 3.5) * 0.117);
      tread.setMatrixAt(i * 8 + j, diamond.premultiply(transform));
    }
  tread.name = "entry-tread";
  scene.add(tread);
}

export function installInterior(scene: T.Scene, logo: HTMLImageElement, layer: number) {
  doorway(scene);
  inspectionSign(scene);
  const room = new T.Group();
  room.name = "workshop-interior";
  const { at, finish } = fixtures(room);
  floor(room, at);
  backWall(room, at, logo);
  inspection(at);
  workbench(room, at);
  stairs(at);
  partition(room, at);
  reception(at);
  stockroom(room, at);
  serviceEquipment(at);
  windowDisplay(at);
  oilRack(at, "workshop-rack", 1.04, 0.2);
  for (const z of [-0.05, 0.67]) oilRack(at, "oil-rack", dividerX - 0.24, z);
  spareLift(at);
  lighting(at);
  finish();
  room.traverse((o) => o.layers.enable(layer));
  scene.add(room);
  // Atmosphere scales top-level point lights with cloud cover and time of day.
  for (const [x, y, z, energy, color] of [
    [0.38 + benchShift, 2.08, -1.978, 1.12, 0xffc897],
    [-1.63, 2.67, -1.23, 4, 0xffd7ab],
    [3.53, 2.45, -0.6, 8, 0xffcb96],
    [-1.83, 2.55, 1.58, 6.7, 0xffbc83],
    [2.3, 2.55, 1.53, 8.6, 0xffcd95],
  ]) {
    const lamp = new T.PointLight(color, energy, 4.4, 1.75);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  }
}
