import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ball, loft, sample, skin, tube, type Vec } from "./Scooter";

// Local portrait coordinates in millimetres. The neck pivot is at the shirt
// collar. +Z is forward. All colour is painted on the mesh, no photo textures.
const { cos, sin, PI, abs, exp } = Math;
const mix = T.MathUtils.lerp;
const ramp = (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b);
const bell = (x: number, w: number) => exp(-((x / w) ** 2));
export const mechanicSkin = 0xc68b66;
const hair = 0x15151a;

// Horizontal cross sections: height, breadth from centre, back and front.
// A short squared chin transitions into the jaw angle below the ear.
const sections = [
  [18, 7, 58, 76],
  [21, 23, 36, 89],
  [29, 36, 12, 96],
  [39, 46, -11, 97],
  [52, 58, -29, 97],
  [66, 65, -45, 98],
  [84, 71, -63, 98],
  [104, 76, -81, 98],
  [119, 78, -90, 98],
  [137, 78, -96, 98],
  [153, 80, -98, 99],
  [169, 81, -97, 100],
  [188, 80, -92, 96],
  [204, 76, -85, 89],
  [221, 65, -72, 77],
  [235, 42, -49, 51],
  [244, 7, -9, 10],
];
function section(y: number) {
  let i = 0;
  while (i < sections.length - 2 && sections[i + 1][0] < y) i++;
  return sample(
    sections,
    (i + T.MathUtils.inverseLerp(sections[i][0], sections[i + 1][0], y)) / (sections.length - 1),
  );
}

// The nasal bridge, eyes, cheeks and lips share the same continuous surface.
// Keep this depth function common to the sculpt and the fitted eyebrow/lid rims.
function depth(row: number[], x: number) {
  const [y, w, back, front] = row;
  const u = abs(x),
    lateral = u / w;
  const n = 2.34 + 0.27 * bell(y - 57, 28);
  const curve = Math.max(0, 1 - lateral ** n) ** (1 / n);
  const base = (back + front) / 2 + ((front - back) / 2) * curve;
  const socket = bell(u - 33, 20);
  const bridge = bell(x, 9 + 4 * bell(y - 108, 13));
  const relief =
    socket * (3 * bell(y - 154, 11) - 4 * bell(y - 136, 12)) +
    2.9 * bell(u - 49, 21) * bell(y - 115, 16) -
    1.9 * bell(u - 54, 23) * bell(y - 82, 24) +
    bridge * (12 * bell(y - 122, 28) + 13 * bell(y - 106, 11)) +
    9 * bell(u - 14, 7.8) * bell(y - 101, 7) -
    2 * bell(x, 4) * bell(y - 88, 7) +
    3 * bell(u, 27) * bell(y - 76, 15) +
    3 * bell(x, 18) * bell(y - 39, 10) -
    1.1 * bell(u - (18 + (100 - y) * 0.35), 3) * bell(y - 86, 16);
  return base + relief * ramp(0, 0.38, curve);
}

function facePoint(x: number, y: number, offset = 0): Vec {
  return [x, y, depth(section(y), x) + offset];
}

function skull() {
  const rings: T.Vector3[][] = [];
  for (let i = 0; i <= 54; i++) {
    const row = sample(sections, i / 54);
    const [y, w, back, front] = row;
    const ring: T.Vector3[] = [];
    for (let j = 0; j < 64; j++) {
      const angle = (j * PI) / 32;
      const x = w * sin(angle);
      const z = cos(angle) >= 0 ? depth(row, x) : (front + back) / 2 + ((front - back) / 2) * cos(angle);
      ring.push(new T.Vector3(x, y, z));
    }
    rings.push(ring);
  }
  return loft(rings);
}

type Paint = (colour: T.Color, x: number, y: number, z: number) => void;
function paintSkin(c: T.Color, x: number, y: number, z: number) {
  const u = abs(x);
  const forward = ramp(45, 84, z);
  // Warm cheek planes and cooler occlusion in the eyes, under the nose and jaw.
  c.lerp(cheek, 0.36 * bell(u - 48, 21) * bell(y - 113, 19) * forward);
  c.multiplyScalar(
    1 - forward * (0.25 * bell(u - 34, 20) * bell(y - 139, 10) + 0.26 * bell(x, 18) * bell(y - 98, 5)),
  );
  const moustache = bell(y - (87 - u * 0.21), 6.3) * bell(u - 12, 15) * ramp(0, 5, u);
  const chin = bell(y - 36, 14) * bell(u, 29) + 0.58 * bell(y - 50, 17) * bell(u - 47, 19);
  c.lerp(stubble, forward * (0.85 * moustache + 0.6 * chin));
}
const cheek = new T.Color(0xc06b52),
  stubble = new T.Color(0x51392e);

function batch(material: T.Material) {
  const pieces: T.BufferGeometry[] = [];
  function add(geometry: T.BufferGeometry, colour: number, paint?: Paint) {
    const p = geometry.attributes.position;
    const rgb = new Uint16Array(p.count * 3);
    const base = new T.Color(colour),
      c = new T.Color();
    for (let i = 0; i < p.count; i++) {
      c.copy(base);
      paint?.(c, p.getX(i), p.getY(i), p.getZ(i));
      rgb[i * 3] = Math.round(65535 * c.r);
      rgb[i * 3 + 1] = Math.round(65535 * c.g);
      rgb[i * 3 + 2] = Math.round(65535 * c.b);
    }
    geometry.setAttribute("color", new T.BufferAttribute(rgb, 3, true));
    geometry.deleteAttribute("uv");
    pieces.push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(pieces), material);
    for (const part of pieces) part.dispose();
    mesh.receiveShadow = true;
    return mesh;
  }
  return { add, finish };
}

// Clipped temples, step above each ear, low nape and a swept-up front.
// Top ridges are part of the silhouette and run from hairline to crown.
function haircut(add: ReturnType<typeof batch>["add"]) {
  const rings: T.Vector3[][] = [];
  const fade = new T.Color(0x5c4840);
  for (let i = 0; i <= 20; i++) {
    const v = i / 20,
      ring: T.Vector3[] = [];
    for (let j = 0; j < 112; j++) {
      const a = (2 * PI * j) / 112,
        f = cos(a),
        s = sin(a);
      const line =
        68 +
        64 * ramp(-0.95, -0.11, f) +
        27 * ramp(-0.09, 0.36, f) +
        39 * ramp(0.4, 0.79, f) -
        4 * bell(f - 0.74, 0.1) +
        4 * s -
        19 * bell(f - 0.33, 0.14) +
        1.2 * sin(a * 11) +
        0.6 * sin(a * 19);
      const y = mix(line, 244, sin((v * PI) / 2));
      const row = section(y),
        w = row[1];
      const x = w * s;
      const z = f > 0 ? depth(row, x) : (row[2] + row[3]) / 2 + ((row[3] - row[2]) / 2) * f;
      const quiff = ramp(0.25, 0.94, f) * bell(v - 0.36, 0.47);
      const wave = 39 * a + 15 * v + 2 * sin(v * PI) + 0.93 * sin(6 * a);
      const ridges = (1.65 * cos(wave) + 1.1 * sin(23 * a + 7 * v)) * ramp(151, 210, y) * (1 - v * v);
      const part = bell(a - 0.61 - 0.33 * v, 0.044) * ramp(170, 208, y) * 6;
      const pad = Math.max(2.7, 3.2 + 5 * ramp(165, 223, y) + ridges + 8 * quiff - part) * (1 - v ** 5);
      ring.push(
        new T.Vector3(
          x + s * pad - 4 * v * v,
          y + v * 18 + quiff * (20 - 19 * s) * sin(PI * v) + ridges - part,
          z + f * pad - 4 * v * v,
        ),
      );
    }
    rings.push(ring);
  }
  // Roll the hairline inward to meet the temples, leaving no open seam.
  rings.unshift(rings[0].map((v) => new T.Vector3(v.x * 0.94, v.y - 0.9, v.z * 0.94)));
  add(loft(rings), hair, (c, x, y, z) => {
    const side = 1 - ramp(25, 85, z);
    c.lerp(fade, 0.88 * side * (1 - ramp(119, 195, y)));
    c.multiplyScalar(0.93 + 0.14 * sin(2 * x + y + z) + 0.1 * cos(3 * y - x));
  });
}

export function makeHead(material: T.Material) {
  const head = new T.Group();
  head.name = "head";
  const { add, finish } = batch(material);
  add(
    skin(
      "y",
      [
        [-40, 0, -4, 37, 39, 2],
        [0, 0, -4, 50, 50, 2],
        [27, 0, -10, 47, 49, 2],
        [58, 0, -13, 51, 54, 2],
        [87, 0, -14, 56, 54, 2],
      ],
      22,
    ),
    mechanicSkin,
    (c, x, y, z) => c.multiplyScalar(0.86 - 0.28 * bell(y - 42, 27) * ramp(0, 41, z)),
  );
  add(skull(), mechanicSkin, paintSkin);
  haircut(add);

  const eyes = batch(material);
  const eyeLevel = 135;
  for (const s of [-1, 1]) {
    const ear = ball(1, 12, 9)
      .scale(12, 26, 17)
      .rotateX(-0.14)
      .translate(s * 80, 119, 3);
    add(ear, 0xbe805f);
    add(
      ball(1, 10, 7)
        .scale(3, 14, 9)
        .translate(s * 90, 120, 3),
      0x99563e,
    );
    add(
      tube(
        [
          [s * 90, 107, 2],
          [s * 89, 116, -9],
          [s * 87, 133, -10],
          [s * 87, 140, 1],
          [s * 89, 133, 13],
          [s * 91, 124, 12],
        ],
        2.4,
        14,
      ),
      mechanicSkin,
    );
    add(
      tube(
        [
          [s * 90, 111, 5],
          [s * 93, 120, 1],
          [s * 91, 130, 4],
        ],
        2,
        7,
      ),
      mechanicSkin,
    );

    // Arched brow, broad at the nose and tapering beyond the outer canthus.
    const brow: number[][] = [
      [13, 154, 1.4],
      [19, 155, 3.4],
      [34, 156, 3.7],
      [46, 156, 2.9],
      [56, 154, 1.8],
      [62, 151, 0.35],
    ];
    add(
      skin(
        "x",
        brow.map(([x, y, r]) => [s * x, y, facePoint(s * x, y)[2] + 1, r, 2.1, 2]),
        8,
        12,
      ),
      0x392924,
    );
    const upper: Vec[] = [],
      lower: Vec[] = [],
      fold: Vec[] = [];
    const whiteRows: [number, number, number, number, number, number][] = [];
    for (let j = 0; j <= 12; j++) {
      const q = j / 12,
        x = s * (16 + 33 * q),
        arc = Math.sin(q * PI);
      const y = eyeLevel + 1.6 * q - 0.8;
      const z = facePoint(x, y)[2];
      upper.push([x, y + 4.1 * arc - eyeLevel, z + 1.8]);
      lower.push([x, y - 3.3 * arc - eyeLevel, z + 1]);
      fold.push(facePoint(x, y + 7.6 * arc + 1, 0.75));
      whiteRows.push([x, y - eyeLevel, z + 0.7, 0.2 + 3.6 * arc, 1.7, 2]);
    }
    eyes.add(skin("x", whiteRows, 8, 18), 0xe5ccb7);
    const irisZ = facePoint(s * 33, eyeLevel)[2];
    eyes.add(
      ball(1, 12, 8)
        .scale(5.6, 4.0, 1.6)
        .rotateY(s * 0.3)
        .translate(s * 33, -0.45, irisZ + 2.5),
      0x261816,
    );
    eyes.add(ball(0.93, 6, 4).translate(s * 33 - 1.6, 0.81, irisZ + 4), 0xffecd2);
    eyes.add(tube(upper, 1.4, 14), 0x46251e);
    eyes.add(tube(lower, 1.1, 14), 0xac6c50);
    add(tube(fold, 0.78, 14), 0xa5684b);
    add(
      ball(1, 10, 6)
        .scale(4.3, 1.6, 2)
        .rotateZ(s * 0.24)
        .translate(...facePoint(s * 11, 99, 0.1)),
      0x6b3d31,
    );
  }
  // Short, broken shadow under the nose and across the point of the chin.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 20; i++) {
      const x = side * (2 + 1.13 * i),
        y = 86 - abs(x) * 0.22 + 1.1 * cos(8 * i);
      add(
        tube(
          [
            facePoint(x, y + 1.6, 0.25),
            facePoint(x + side * 1.5, y - 1.6, 0.55),
            facePoint(x + side * 2.2, y - 3.1, 0.1),
          ],
          0.38,
          3,
          false,
          4,
        ),
        0x775340,
      );
    }
  }
  // Shaped upper lip, relaxed lower lip and a narrow line at the corners.
  const mouth: Vec[] = [];
  const lip = (upper: boolean) =>
    skin(
      "x",
      Array.from({ length: 13 }, (_, i) => {
        const x = (i - 6) * 4.3,
          t = abs(x) / 25.8;
        const line = 71 + 1.95 * t * t - 0.7 * bell(abs(x) - 6, 4);
        if (upper) mouth.push(facePoint(x, line, 2.6 * (1 - t) + 0.7));
        const r = 0.25 + (1 - t * t) * (upper ? 2.4 + 0.85 * bell(abs(x) - 6, 4) : 3.6);
        const y = line + (upper ? 1 : -1) * r * 0.84;
        return [x, y, facePoint(x, y)[2], r, 0.55 + 3 * (1 - t * t), 2];
      }),
      10,
      18,
    );
  add(lip(true), 0x995740);
  add(lip(false), 0xb4735b);
  add(tube(mouth, 0.84, 18), 0x572c24);
  const lids = eyes.finish();
  lids.name = "eyes";
  lids.position.y = eyeLevel;
  head.add(finish(), lids);
  head.scale.setScalar(0.001);
  function expression(focus: number, blink: number) {
    lids.scale.y = (1 - focus) * (1 - 0.95 * blink);
    lids.position.y = eyeLevel - 4 * focus - 1.6 * blink;
  }
  return { head, expression };
}
