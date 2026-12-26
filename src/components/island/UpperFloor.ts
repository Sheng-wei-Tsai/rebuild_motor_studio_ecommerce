import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildingCenter } from "./Footprint";
import { Kit, rbox, tube } from "./Scooter";

// Distance along the tiled wall, measured from the centre of the shopfront.
// Each offset uses the same normals, including at straight/arc junctions.
function halfOutline() {
  const points: { s: number; x: number; z: number; yaw: number }[] = [];
  function add(x: number, z: number, yaw: number) {
    const prev = points.at(-1);
    const s = prev ? prev.s + Math.hypot(x - prev.x, z - prev.z) : 0;
    points.push({ s, x, z, yaw });
  }
  add(0, 2.81, 0);
  for (let i = 0; i <= 32; i++) {
    const a = (i * Math.PI) / 64;
    add(1.55 + buildingCenter + 1.9 * Math.sin(a), 0.91 + 1.9 * Math.cos(a), a);
  }
  // Shorten the rear return in Z to clear the straight back of the fascia.
  for (let i = 0; i <= 16; i++) {
    const a = (i * Math.PI) / 32;
    add(
      2.65 + buildingCenter + 0.8 * Math.cos(a),
      -1.94 - 0.58 * Math.sin(a),
      Math.PI / 2 + Math.atan2(0.8 * Math.sin(a), 0.58 * Math.cos(a)),
    );
  }
  add(0, -2.52, Math.PI);
  return points;
}

const half = halfOutline();
const outline = [
  ...half
    .slice(1)
    .reverse()
    .map(({ s, x, z, yaw }) => ({ s: -s, x: -x, z, yaw: -yaw })),
  ...half,
];
const end = half[half.length - 1].s;

function at(s: number) {
  const i = outline.findIndex((p) => p.s >= s);
  if (i <= 0) return i === 0 ? outline[0] : outline[outline.length - 1];
  const a = outline[i - 1],
    b = outline[i];
  const t = (s - a.s) / (b.s - a.s);
  return {
    s,
    x: T.MathUtils.lerp(a.x, b.x, t),
    z: T.MathUtils.lerp(a.z, b.z, t),
    yaw: T.MathUtils.lerp(a.yaw, b.yaw, t),
  };
}

// Bend a local extrusion, keeping the exact corners of the master profile.
// The same stations on adjacent strips prevent gaps and overlapping chords.
function sweep(
  from: number,
  to: number,
  y: number,
  height: number,
  offset: number,
  depth = 0,
  rows = 1,
) {
  const points = [
    at(from),
    ...outline.filter((p) => p.s > from && p.s < to),
    at(to),
  ];
  const n = points.length - 1;
  const g = depth
    ? new T.BoxGeometry(1, height, depth, n)
    : new T.PlaneGeometry(1, height, n, rows);
  const { position, normal, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const p = points[Math.round((position.getX(i) + 0.5) * n)];
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw);
    const d = offset + position.getZ(i);
    position.setXYZ(i, p.x + sin * d, y + position.getY(i), p.z + cos * d);
    const nx = normal.getX(i),
      nz = normal.getZ(i);
    normal.setXYZ(i, nx * cos + nz * sin, normal.getY(i), nz * cos - nx * sin);
    uv.setX(i, (p.s + end) / (2 * end));
  }
  return g;
}

// One mipmapped tile repeated by cumulative arc length around all four walls.
function tiles() {
  const pixels = new Uint8Array(32 * 32 * 4);
  for (let j = 0; j < 32; j++)
    for (let i = 0; i < 32; i++) {
      const rgb =
        i < 3 || !j
          ? [20, 65, 126]
          : i === 3 || j === 31
            ? [64, 146, 212]
            : [44, 122, 193];
      pixels.set([...rgb, 255], (j * 32 + i) * 4);
    }
  const map = new T.DataTexture(pixels, 32, 32);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(Math.round((2 * end) / 0.09), 10);
  map.anisotropy = 4;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const finishes = {
  iron: 0x263040,
  teal: 0x19716e,
  ivory: 0xeddabe,
  steel: 0x89919b,
  ac: 0xdcd6c8,
  blue: 0x2777bf,
  green: 0x93bba1,
};
type Finish = keyof typeof finishes;

export function makeUpperFloor() {
  const kit = new Kit<Finish>();
  const windows: T.BufferGeometry[] = [];
  const tiled = [sweep(-end, end, 5.56, 2.9, 0)];
  function pane(s: number, w: number, y: number, h: number, tint: number) {
    const g = sweep(s - w / 2, s + w / 2, y, h, 0.051, 0, 5);
    const { position, uv } = g.attributes;
    const colors = [];
    const gradient =
      h < 0.6
        ? [0xad7050, tint, 0xb07756, 0x855545, 0x68403b, 0x4a3234]
        : [0x733934, 0xffad63, tint, 0xd47a43, 0x965337, 0x583632];
    for (let i = 0; i < position.count; i++) {
      const color = new T.Color(gradient[Math.round(uv.getY(i) * 5)]);
      colors.push(color.r, color.g, color.b);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    windows.push(g);
  }
  function band(
    key: Finish,
    s: number,
    w: number,
    y: number,
    h: number,
    inner: number,
    outer: number,
  ) {
    kit.add(
      key,
      sweep(s - w / 2, s + w / 2, y, h, (inner + outer) / 2, outer - inner),
    );
  }
  // The third storey and planter sit on the continuous cap at 7.31.
  band("iron", 0, end * 2, 7.055, 0.11, -0.03, 0.064);
  const cap = new T.Shape(
    outline.map(
      (p) =>
        new T.Vector2(
          p.x + Math.sin(p.yaw) * 0.14,
          -p.z - Math.cos(p.yaw) * 0.14,
        ),
    ),
  );
  kit.add(
    "ivory",
    new T.ExtrudeGeometry(cap, { depth: 0.2, bevelEnabled: false }).rotateX(
      -Math.PI / 2,
    ),
    [0, 7.11, 0],
  );
  // Return the handrail to either side of the green rear fins.
  const start = -end + 2.91 + buildingCenter,
    stop = end - 1.64 - buildingCenter;
  band("ivory", (start + stop) / 2, stop - start, 7.365, 0.11, -0.044, 0.081);
  for (const y of [7.55, 7.8])
    band(
      "iron",
      (start + stop) / 2,
      stop - start,
      y,
      y === 7.8 ? 0.051 : 0.023,
      -0.008,
      0.048,
    );
  const count = Math.round((stop - start) / 0.76);
  for (let i = 0; i <= count; i++)
    band(
      "iron",
      start + ((stop - start) * i) / count,
      0.042,
      7.605,
      0.38,
      -0.003,
      0.043,
    );

  // Alternating tiled and glazed bays, bounded by full-height blue piers.
  const pitch = 1.32 + buildingCenter / 4.5;
  for (let i = -5; i <= 4; i++) {
    const s = (i + 0.5) * pitch;
    // The last pier carries the drain and is shallower to clear the fascia.
    const depth = i === 4 ? 0.05 : 0.142;
    tiled.push(sweep(s - 0.0775, s + 0.0775, 5.56, 2.9, depth / 2, depth));
  }
  for (let i = -4; i <= 4; i += 2) {
    const s = i * pitch;
    const width = pitch - 0.24;
    band("iron", s, width + 0.074, 5.755, 1.69, -0.004, 0.034);
    for (const sign of [-1, 1]) {
      const center = s + (sign * width) / 4;
      pane(center, width / 2, 5.49, 1.06, sign > 0 ? 0xffcc88 : 0xff9a52);
      pane(center, width / 2, 6.29, 0.48, sign > 0 ? 0xe6ac79 : 0xb67758);
      band("ivory", s + (sign * width) / 2, 0.05, 5.76, 1.61, 0.031, 0.102);
    }
    band("ivory", s, 0.049, 5.76, 1.61, 0.031, 0.099);
    for (const y of [4.96, 6.035, 6.55])
      band("ivory", s, width + 0.048, y, 0.052, 0.033, 0.105);
    band("blue", s, width + 0.075, 4.895, 0.079, 0, 0.135);
    band("blue", s, width + 0.075, 6.622, 0.088, 0, 0.129);
  }
  // A short corrugated return below the terrace, matching the green cladding.
  band("green", 0, 9 * pitch, 7.055, 0.11, 0.06, 0.115);
  const ribs = Math.floor(4.5 * pitch / 0.12);
  for (let i = -ribs; i <= ribs; i++)
    band("green", i * 0.12, 0.027, 7.055, 0.108, 0.112, 0.135);

  function box(
    key: Finish,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    kit.add(key, new T.BoxGeometry(w, h, d), [x, y, z]);
  }
  // Condensers on brackets, wholly between the side tangencies.
  for (const y of [4.7, 5.76]) {
    kit.add("ac", rbox(0.48, 0.79, 1.19, 0.045), [3.75 + buildingCenter, y, -1.2]);
    kit.add(
      "iron",
      new T.CylinderGeometry(0.33, 0.33, 0.036, 24),
      [4 + buildingCenter, y, -1.06],
      [0, 0, Math.PI / 2],
    );
    for (let i = -4; i <= 4; i++)
      box("steel", 4.03 + buildingCenter, y + i * 0.069, -1.06, 0.025, 0.023, 0.67);
    for (let i = -1; i <= 1; i++)
      box("steel", 4.05 + buildingCenter, y, -1.06 + i * 0.18, 0.019, 0.63, 0.017);
    for (const z of [-1.62, -0.78]) {
      box("iron", 3.735 + buildingCenter, y - 0.43, z, 0.57, 0.07, 0.073);
      box("iron", 3.48 + buildingCenter, y - 0.22, z, 0.06, 0.35, 0.073);
    }
  }
  for (const x of [-2.7, -0.9, 0.9, 2.7]) {
    box("iron", x, 5.54, -2.54, 1.46, 2.26, 0.06);
    box("steel", x, 6.15, -2.59, 1.36, 0.04, 0.045);
    for (const sign of [-1, 1]) {
      const px = x + sign * 0.34;
      pane(Math.sign(px) * end - px, 0.61, 5.54, 2.04, 0xffb260);
    }
    box("steel", x, 4.39, -2.86, 1.65, 0.13, 0.68);
    for (let i = -3; i <= 3; i++)
      box("teal", x + i * 0.25, 4.85, -3.15, 0.04, 0.8, 0.04);
    box("iron", x, 5.25, -3.15, 1.57, 0.063, 0.061);
    for (const sign of [-1, 1])
      box("iron", x + sign * 0.75, 5.25, -2.835, 0.042, 0.063, 0.63);
  }
  // Keep the alley pipes at street level and jog under the fascia.
  for (const sign of [-1, 1]) {
    const x = sign * (2.65 + buildingCenter);
    kit.add(
      "steel",
      tube(
        [
          [sign * (3.05 + buildingCenter), 0, -2.85],
          [sign * (3.05 + buildingCenter), 2.82, -2.85],
          [sign * (3.01 + buildingCenter), 2.93, -2.82],
          [x, 3.12, -2.59],
          [x, 3.22, -2.59],
          [x, 4.12, -2.59],
          [x, 7, -2.59],
        ],
        0.052,
        36,
      ),
    );
    for (const y of [4.4, 5.55, 6.8])
      box("iron", x, y, -2.582, 0.135, 0.049, 0.139);
  }
  kit.add(
    "steel",
    new T.CylinderGeometry(0.045, 0.045, 2.89, 12),
    [3.553 + buildingCenter, 5.56, -0.496],
  );
  for (const y of [4.4, 5.55, 6.8])
    box("iron", 3.55 + buildingCenter, y, -0.496, 0.125, 0.05, 0.116);
  const group = new T.Group();
  const opaque: T.BufferGeometry[] = [];
  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.73,
  });
  for (const [key, g] of kit.bake()) {
    const color = new T.Color(finishes[key]);
    const data = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < data.length; i += 3) color.toArray(data, i);
    g.setAttribute("color", new T.BufferAttribute(data, 3));
    opaque.push(g);
  }
  const shell = new T.Mesh(mergeGeometries(opaque), paint);
  shell.name = "shell";
  shell.castShadow = shell.receiveShadow = true;
  group.add(shell);
  const glass = new T.Mesh(
    mergeGeometries(windows),
    new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  );
  glass.name = "glass";
  group.add(glass);
  group.name = "upper";
  group.position.x = buildingCenter;
  const wall = new T.Mesh(
    mergeGeometries(tiled),
    new T.MeshStandardMaterial({ map: tiles() }),
  );
  wall.name = "tiles";
  wall.castShadow = wall.receiveShadow = true;
  group.add(wall);
  return group;
}
