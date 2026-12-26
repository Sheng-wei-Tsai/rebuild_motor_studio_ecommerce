import * as THREE from "three";

/**
 * Classic rounded step-through city scooter for the Phase 11 island.
 *
 * Every part is baked into one geometry per material, so a scooter costs about
 * a dozen draw calls, and all instances share the same buffers.
 *
 * Local frame: +X front, +Y up, wheels on the ground at y = 0, metres.
 * The exhaust is on +Z (camera side), the transmission case on -Z.
 *
 * The small modelling toolkit below is also used by Mechanic.ts.
 */

// ---------------------------------------------------------------------------
// Modelling toolkit
// ---------------------------------------------------------------------------

export type Vec = readonly [number, number, number];

/** [along, centre1, centre2, half1, half2, squareness] */
export type Station = readonly [number, number, number, number, number, number];

export type Baked<K extends string> = readonly (readonly [K, THREE.BufferGeometry])[];

/** Collects transformed parts and merges them into one geometry per material. */
export class Kit<K extends string> {
  private readonly parts = new Map<K, THREE.BufferGeometry[]>();

  add(
    key: K,
    source: THREE.BufferGeometry,
    position: Vec = [0, 0, 0],
    rotation: Vec = [0, 0, 0],
    scale: number | Vec = 1,
  ): this {
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    const size: Vec = typeof scale === "number" ? [scale, scale, scale] : scale;
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...position),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(...size),
      ),
    );
    const list = this.parts.get(key);
    if (list) list.push(geometry);
    else this.parts.set(key, [geometry]);
    return this;
  }

  bake(): Baked<K> {
    const result: [K, THREE.BufferGeometry][] = [];
    for (const [key, list] of this.parts) {
      const total = list.reduce((sum, g) => sum + g.getAttribute("position").count, 0);
      const positions = new Float32Array(total * 3);
      const normals = new Float32Array(total * 3);
      let offset = 0;
      for (const g of list) {
        const p = g.getAttribute("position");
        const n = g.getAttribute("normal");
        for (let i = 0; i < p.count; i++, offset += 3) {
          positions[offset] = p.getX(i);
          positions[offset + 1] = p.getY(i);
          positions[offset + 2] = p.getZ(i);
          normals[offset] = n.getX(i);
          normals[offset + 1] = n.getY(i);
          normals[offset + 2] = n.getZ(i);
        }
        g.dispose();
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
      merged.computeBoundingSphere();
      result.push([key, merged]);
    }
    return result;
  }
}

export function assemble<K extends string>(
  parts: Baked<K>,
  materials: Readonly<Record<K, THREE.Material>>,
): THREE.Group {
  const group = new THREE.Group();
  for (const [key, geometry] of parts) {
    const mesh = new THREE.Mesh(geometry, materials[key]);
    mesh.name = key;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Smooth interpolation through rows of numbers. It never overshoots a row. */
export function sample(rows: readonly (readonly number[])[], u: number): number[] {
  const last = rows.length - 1;
  const f = Math.min(Math.max(u, 0), 1) * last;
  const i = Math.min(Math.floor(f), last - 1);
  const t = f - i;
  const t2 = t * t;
  const t3 = t2 * t;
  return rows[0].map((_, k) => {
    const tangent = (r: number): number => {
      if (r === 0) return rows[1][k] - rows[0][k];
      if (r === last) return rows[last][k] - rows[last - 1][k];
      const a = rows[r][k] - rows[r - 1][k];
      const b = rows[r + 1][k] - rows[r][k];
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    return (
      (2 * t3 - 3 * t2 + 1) * rows[i][k] +
      (t3 - 2 * t2 + t) * tangent(i) +
      (3 * t2 - 2 * t3) * rows[i + 1][k] +
      (t3 - t2) * tangent(i + 1)
    );
  });
}

/**
 * Skins a closed surface over rings of equal, even length. Point j is capped
 * against point n-1-j, so both ovals and thin crescent shells close cleanly.
 */
export function loft(rings: readonly (readonly THREE.Vector3[])[]): THREE.BufferGeometry {
  const n = rings[0].length;
  const base = (rings.length - 1) * n;
  const positions: number[] = [];
  for (const ring of rings) for (const p of ring) positions.push(p.x, p.y, p.z);

  const index: number[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * n + j;
      const b = i * n + ((j + 1) % n);
      index.push(a, b, b + n, a, b + n, a + n);
    }
  }
  for (let j = 0; j < n / 2 - 1; j++) {
    const k = n - 1 - j;
    index.push(j + 1, j, k, j + 1, k, k - 1);
    index.push(base + j, base + j + 1, base + k, base + k, base + j + 1, base + k - 1);
  }

  // Turn the surface outwards whichever way the stations were listed.
  let volume = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < index.length; i += 3) {
    a.fromArray(positions, index[i] * 3);
    b.fromArray(positions, index[i + 1] * 3);
    c.fromArray(positions, index[i + 2] * 3);
    volume += a.dot(b.cross(c));
  }
  if (volume < 0) {
    for (let i = 0; i < index.length; i += 3) {
      const swap = index[i + 1];
      index[i + 1] = index[i + 2];
      index[i + 2] = swap;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Sculpted solid made of superellipse sections along one axis. The two centres
 * and half sizes are (y, z) for axis x, (x, z) for axis y, (x, y) for axis z.
 */
export function skin(
  axis: "x" | "y" | "z",
  stations: readonly Station[],
  segments = 24,
  steps = (stations.length - 1) * 4,
): THREE.BufferGeometry {
  const rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const [along, c1, c2, h1, h2, e] = sample(stations, i / steps);
    const ring: THREE.Vector3[] = [];
    for (let j = 0; j < segments; j++) {
      const angle = ((j + 0.5) / segments) * Math.PI * 2;
      const s = Math.sin(angle);
      const c = Math.cos(angle);
      const p = c1 + h1 * Math.sign(s) * Math.abs(s) ** (2 / e);
      const q = c2 + h2 * Math.sign(c) * Math.abs(c) ** (2 / e);
      if (axis === "x") ring.push(new THREE.Vector3(along, p, q));
      else if (axis === "y") ring.push(new THREE.Vector3(p, along, q));
      else ring.push(new THREE.Vector3(p, q, along));
    }
    rings.push(ring);
  }
  return loft(rings);
}

/** Box with properly rounded edges and corners. */
export function rbox(w: number, h: number, d: number, r: number, detail = 1): THREE.BufferGeometry {
  const cells = detail * 2 + 1;
  const geometry = new THREE.BoxGeometry(1, 1, 1, cells, cells, cells).toNonIndexed();
  const radius = Math.min(r, w / 2, h / 2, d / 2);
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const sx = Math.sign(v.x) * (w / 2 - radius);
    const sy = Math.sign(v.y) * (h / 2 - radius);
    const sz = Math.sign(v.z) * (d / 2 - radius);
    v.normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
    position.setXYZ(i, sx + v.x * radius, sy + v.y * radius, sz + v.z * radius);
  }
  return geometry;
}

export function ball(r = 1, width = 14, height = 10): THREE.BufferGeometry {
  return new THREE.SphereGeometry(r, width, height);
}

export function tube(
  points: readonly Vec[],
  r: number,
  segments = points.length * 5,
  closed = false,
  radial = 7,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    closed,
    "centripetal",
  );
  return new THREE.TubeGeometry(curve, segments, r, radial, closed);
}

// ---------------------------------------------------------------------------
// Scooter-only shapes
// ---------------------------------------------------------------------------

function coil(from: Vec, to: Vec, r: number, turns: number, wire: number): THREE.BufferGeometry {
  const start = new THREE.Vector3(...from);
  const axis = new THREE.Vector3(...to).sub(start);
  const side = new THREE.Vector3(0, 0, 1).cross(axis).normalize();
  const other = new THREE.Vector3().crossVectors(axis, side).normalize();
  const points: THREE.Vector3[] = [];
  const count = turns * 10;
  for (let i = 0; i <= count; i++) {
    const a = (i / 10) * Math.PI * 2;
    points.push(
      start
        .clone()
        .addScaledVector(axis, i / count)
        .addScaledVector(side, Math.cos(a) * r)
        .addScaledVector(other, Math.sin(a) * r),
    );
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), turns * 14, wire, 5, false);
}

/** U-section mudguard wrapped around a wheel; angles run from +X towards +Y. */
function mudguard(cx: number, cy: number, width: number, from: number, to: number): THREE.BufferGeometry {
  const rings: THREE.Vector3[][] = [];
  const steps = 26;
  const half = 9;
  const shell = 0.007;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const theta = from + (to - from) * u;
    const full = 0.5 + 0.5 * Math.sqrt(Math.sin(Math.PI * Math.min(Math.max(u, 0.02), 0.98)));
    const w = width * full;
    const inner = 0.192 + (1 - full) * 0.075;
    const crown = 0.275 - inner;
    const ring: THREE.Vector3[] = [];
    for (let j = 0; j < half * 2; j++) {
      const outside = j < half;
      const k = outside ? j : half * 2 - 1 - j;
      const phi = (k / (half - 1) - 0.5) * Math.PI;
      const trim = outside ? 0 : shell;
      const r = inner + (crown - trim) * Math.max(0, Math.cos(phi)) ** 0.7;
      ring.push(
        new THREE.Vector3(cx + r * Math.cos(theta), cy + r * Math.sin(theta), (w - trim) * Math.sin(phi)),
      );
    }
    rings.push(ring);
  }
  return loft(rings);
}

/** Leg shield rows: [height, edge x, forward bulge, half width, thickness] */
const SHIELD: readonly (readonly number[])[] = [
  [0.27, 0.3, 0.02, 0.11, 0.018],
  [0.33, 0.312, 0.05, 0.17, 0.02],
  [0.45, 0.34, 0.1, 0.225, 0.02],
  [0.6, 0.375, 0.12, 0.237, 0.02],
  [0.75, 0.41, 0.11, 0.212, 0.02],
  [0.88, 0.44, 0.085, 0.16, 0.02],
  [0.955, 0.457, 0.05, 0.095, 0.018],
  [0.98, 0.462, 0.02, 0.035, 0.012],
];

function legShield(): THREE.BufferGeometry {
  const rings: THREE.Vector3[][] = [];
  const steps = 34;
  const half = 13;
  for (let i = 0; i <= steps; i++) {
    const [y, edge, bulge, w, t] = sample(SHIELD, i / steps);
    const ring: THREE.Vector3[] = [];
    for (let j = 0; j < half * 2; j++) {
      const front = j < half;
      const k = front ? j : half * 2 - 1 - j;
      const phi = (k / (half - 1) - 0.5) * Math.PI;
      ring.push(
        new THREE.Vector3(
          edge + bulge * Math.max(0, Math.cos(phi)) - (front ? 0 : t),
          y,
          w * Math.sin(phi) * (front ? 1 : 0.985),
        ),
      );
    }
    rings.push(ring);
  }
  return loft(rings);
}

function brakeDisc(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.1, 0, Math.PI * 2, false);
  const centre = new THREE.Path();
  centre.absarc(0, 0, 0.056, 0, Math.PI * 2, true);
  shape.holes.push(centre);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const drill = new THREE.Path();
    drill.absarc(Math.cos(a) * 0.079, Math.sin(a) * 0.079, 0.0075, 0, Math.PI * 2, true);
    shape.holes.push(drill);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.005, bevelEnabled: false, curveSegments: 14 });
}

type Part =
  | "paint"
  | "rubber"
  | "chrome"
  | "alloy"
  | "plastic"
  | "leather"
  | "red"
  | "cream"
  | "lamp"
  | "amber"
  | "tail";

const HALF_PI = Math.PI / 2;
const AXLE_Y = 0.235;
const FRONT_X = 0.66;
const REAR_X = -0.64;

function addWheel(kit: Kit<Part>, x: number): void {
  const at: Vec = [x, AXLE_Y, 0];
  kit.add("rubber", new THREE.TorusGeometry(0.183, 0.052, 12, 44), at, [0, 0, 0], [1, 1, 1.08]);

  const tread = new THREE.BoxGeometry(0.007, 0.012, 0.04);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const side = i % 2 === 0 ? 1 : -1;
    // Rotate the tilted block about the axle, keeping its long side on the crown.
    const block = tread.clone().rotateX(side * 0.5).translate(0.2305, 0, side * 0.018).rotateZ(a);
    kit.add("rubber", block, at);
  }

  const rim = new THREE.LatheGeometry(
    [
      [0.146, -0.05],
      [0.158, -0.05],
      [0.161, -0.042],
      [0.15, -0.02],
      [0.15, 0.02],
      [0.161, 0.042],
      [0.158, 0.05],
      [0.146, 0.05],
      [0.124, 0.03],
      [0.124, -0.03],
      [0.146, -0.05],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  );
  kit.add("chrome", rim, at, [HALF_PI, 0, 0]);

  const spoke = rbox(0.108, 0.018, 0.032, 0.008);
  for (let i = 0; i < 5; i++) {
    for (const split of [-0.17, 0.17]) {
      const a = (i / 5) * Math.PI * 2 + HALF_PI;
      const r = 0.078;
      kit.add(
        "alloy",
        spoke,
        [x + Math.cos(a + split * 0.75) * r, AXLE_Y + Math.sin(a + split * 0.75) * r, 0],
        [0, 0, a + split * 1.25],
      );
    }
  }
  kit
    .add("alloy", new THREE.CylinderGeometry(0.034, 0.034, 0.112, 20), at, [HALF_PI, 0, 0])
    .add("chrome", new THREE.CylinderGeometry(0.019, 0.019, 0.134, 16), at, [HALF_PI, 0, 0])
    .add("chrome", new THREE.CylinderGeometry(0.013, 0.013, 0.228, 6), at, [HALF_PI, 0, 0]);
}

function addBodywork(kit: Kit<Part>): void {
  // Rear shell, then the two full cheeks that give the classic silhouette.
  kit.add(
    "paint",
    skin("x", [
      [-0.93, 0.6, 0, 0.02, 0.025, 2],
      [-0.905, 0.595, 0, 0.075, 0.085, 2.1],
      [-0.8, 0.565, 0, 0.135, 0.15, 2.3],
      [-0.6, 0.535, 0, 0.175, 0.185, 2.4],
      [-0.4, 0.52, 0, 0.185, 0.185, 2.5],
      [-0.2, 0.505, 0, 0.195, 0.165, 2.7],
      [-0.06, 0.49, 0, 0.2, 0.135, 2.8],
      [0.005, 0.475, 0, 0.18, 0.105, 2.8],
      [0.025, 0.465, 0, 0.1, 0.06, 2.4],
    ], 30),
  );
  for (const s of [-1, 1]) {
    const cheek: readonly Station[] = [
      [-0.9, 0.56, s * 0.1, 0.02, 0.015, 2],
      [-0.87, 0.555, s * 0.125, 0.07, 0.045, 2.1],
      [-0.74, 0.54, s * 0.165, 0.12, 0.066, 2.2],
      [-0.55, 0.525, s * 0.172, 0.14, 0.07, 2.3],
      [-0.36, 0.515, s * 0.172, 0.135, 0.07, 2.3],
      [-0.22, 0.51, s * 0.15, 0.105, 0.055, 2.3],
      [-0.14, 0.505, s * 0.125, 0.06, 0.03, 2.1],
      [-0.12, 0.505, s * 0.12, 0.02, 0.01, 2],
    ];
    kit.add("paint", skin("x", cheek, 24));
    kit.add(
      "red",
      tube(
        cheek.slice(1, 7).map(([x, y, z, , w]): Vec => [x, y, z + s * w]),
        0.005,
        34,
      ),
    );
    // Cooling louvres above the belt line.
    for (let i = 0; i < 4; i++) {
      kit.add(
        "plastic",
        rbox(0.011, 0.048, 0.014, 0.005),
        [-0.37 - i * 0.027, 0.565, s * 0.236],
        [s * -0.16, 0, 0.28],
      );
    }
  }

  kit
    .add("paint", legShield())
    .add("paint", mudguard(FRONT_X, AXLE_Y, 0.08, 0.28, 2.72))
    .add("plastic", mudguard(REAR_X, AXLE_Y, 0.075, 2.0, 3.1))
    .add(
      "paint",
      skin("y", [
        [0.502, 0.545, 0, 0.014, 0.018, 2],
        [0.53, 0.54, 0, 0.038, 0.044, 2.2],
        [0.65, 0.53, 0, 0.04, 0.05, 2.3],
        [0.8, 0.507, 0, 0.038, 0.048, 2.3],
        [0.9, 0.487, 0, 0.038, 0.048, 2.2],
        [0.955, 0.475, 0, 0.03, 0.04, 2],
      ], 20),
    );

  // Chrome bead around the leg shield, split at the top.
  for (const s of [-1, 1]) {
    const bead: Vec[] = [];
    for (let i = 1; i <= 9; i++) {
      const [y, edge, , w, t] = sample(SHIELD, i / 10);
      bead.push([edge - t / 2, y, s * w]);
    }
    kit.add("chrome", tube(bead, 0.008, 34));
  }

  // Front crest: grille slats and a plain hexagon in the shop's red.
  for (let i = 0; i < 4; i++) {
    kit.add("chrome", rbox(0.012, 0.009, 0.062 - i * 0.005, 0.004), [0.571 - i * 0.001, 0.655 - i * 0.022, 0]);
  }
  kit
    .add("chrome", new THREE.CylinderGeometry(0.026, 0.026, 0.01, 6), [0.546, 0.79, 0], [0, 0, HALF_PI + 0.15])
    .add("red", new THREE.CylinderGeometry(0.02, 0.02, 0.016, 6), [0.546, 0.79, 0], [0, 0, HALF_PI + 0.15]);

  // Step-through floor with rubber runners and accent edge.
  kit.add(
    "paint",
    skin("x", [
      [-0.11, 0.3, 0, 0.018, 0.13, 4],
      [-0.08, 0.298, 0, 0.032, 0.165, 5],
      [0.1, 0.295, 0, 0.032, 0.176, 5],
      [0.27, 0.296, 0, 0.033, 0.176, 5],
      [0.34, 0.302, 0, 0.028, 0.15, 4],
      [0.36, 0.306, 0, 0.012, 0.12, 3],
    ], 28),
  );
  for (let i = -2; i <= 2; i++) {
    kit.add("rubber", rbox(0.3, 0.011, 0.018, 0.005), [0.13, 0.329, i * 0.056]);
  }
  for (const s of [-1, 1]) {
    kit.add(
      "red",
      tube([[-0.06, 0.298, s * 0.168], [0.1, 0.296, s * 0.177], [0.26, 0.297, s * 0.177], [0.32, 0.302, s * 0.16]], 0.006),
    );
  }

  // Inner fairing: glovebox, lid, key and bag hook.
  kit
    .add("plastic", rbox(0.11, 0.3, 0.27, 0.035, 2), [0.405, 0.6, 0], [0, 0, -0.23])
    .add("leather", rbox(0.014, 0.15, 0.2, 0.006), [0.346, 0.57, 0], [0, 0, -0.23])
    .add("chrome", new THREE.CylinderGeometry(0.013, 0.013, 0.02, 14), [0.371, 0.705, 0.06], [0, 0, HALF_PI - 0.23])
    .add("red", tube([[0.385, 0.72, -0.05], [0.35, 0.715, -0.05], [0.34, 0.69, -0.05], [0.357, 0.675, -0.05]], 0.006));

  // Saddle with a soft dip between rider and pillion, and red piping.
  const saddle: readonly Station[] = [
    [-0.815, 0.745, 0, 0.012, 0.04, 2],
    [-0.785, 0.752, 0, 0.036, 0.1, 2.3],
    [-0.65, 0.763, 0, 0.055, 0.134, 2.6],
    [-0.46, 0.76, 0, 0.053, 0.14, 2.6],
    [-0.35, 0.747, 0, 0.045, 0.136, 2.6],
    [-0.19, 0.748, 0, 0.05, 0.126, 2.6],
    [-0.06, 0.738, 0, 0.045, 0.096, 2.4],
    [0.005, 0.728, 0, 0.032, 0.06, 2.2],
    [0.025, 0.722, 0, 0.01, 0.02, 2],
  ];
  kit.add("leather", skin("x", saddle, 26));
  const piping: Vec[] = [];
  for (let i = 1; i < saddle.length; i++) piping.push([saddle[i][0], saddle[i][1] - 0.008, saddle[i][4]]);
  for (let i = saddle.length - 1; i >= 1; i--) piping.push([saddle[i][0], saddle[i][1] - 0.008, -saddle[i][4]]);
  kit.add("red", tube(piping, 0.005, 90, true, 6));
  for (const x of [-0.6, -0.52, -0.25, -0.17]) {
    kit.add(
      "plastic",
      tube(
        [-0.1, -0.06, 0, 0.06, 0.1].map((z): Vec => {
          const row = saddle.findIndex((st) => st[0] >= x);
          const [, y, , h, w, e] = sample([saddle[row - 1], saddle[row]], (x - saddle[row - 1][0]) / (saddle[row][0] - saddle[row - 1][0]));
          return [x, y + h * (1 - Math.min(0.98, Math.abs(z) / w) ** e) ** (1 / e) - 0.0005, z];
        }),
        0.0028,
        16,
        false,
        5,
      ),
    );
  }

  // Grab rail, tail lamp, indicators and blank number plate.
  kit
    .add(
      "chrome",
      tube(
        [[-0.66, 0.7, 0.14], [-0.76, 0.735, 0.152], [-0.875, 0.79, 0.115], [-0.917, 0.808, 0], [-0.875, 0.79, -0.115], [-0.76, 0.735, -0.152], [-0.66, 0.7, -0.14]],
        0.0105,
        44,
        false,
        8,
      ),
    )
    .add("chrome", ball(1), [-0.908, 0.605, 0], [0, 0, 0], [0.028, 0.048, 0.07])
    .add("tail", ball(1), [-0.918, 0.605, 0], [0, 0, 0], [0.03, 0.04, 0.061])
    .add("plastic", rbox(0.05, 0.05, 0.07, 0.015), [-0.898, 0.49, 0], [0, 0, 0.3])
    .add("cream", rbox(0.007, 0.088, 0.155, 0.0035), [-0.926, 0.432, 0], [0, 0, -0.12]);
  for (const [z, w] of [[-0.05, 0.022], [-0.022, 0.018], [0.014, 0.022], [0.044, 0.016]]) {
    kit.add("plastic", rbox(0.003, 0.036, w, 0.001), [-0.9305, 0.43, z], [0, 0, -0.12]);
  }
  for (const s of [-1, 1]) {
    kit
      .add("chrome", ball(1), [-0.872, 0.625, s * 0.118], [0, s * -0.5, 0], [0.02, 0.024, 0.03])
      .add("amber", ball(1), [-0.88, 0.625, s * 0.124], [0, s * -0.5, 0], [0.018, 0.02, 0.026])
      .add("chrome", ball(1), [0.462, 0.79, s * 0.166], [0, s * -0.9, 0], [0.018, 0.026, 0.036])
      .add("amber", ball(1), [0.469, 0.79, s * 0.17], [0, s * -0.9, 0], [0.017, 0.021, 0.031]);
  }
}

function addCockpit(kit: Kit<Part>): void {
  kit
    .add("plastic", new THREE.CylinderGeometry(0.034, 0.042, 0.1, 18), [0.468, 0.945, 0], [0, 0, 0.28])
    .add(
      "paint",
      skin("x", [
        [0.352, 1.0, 0, 0.012, 0.02, 2],
        [0.372, 1.0, 0, 0.042, 0.066, 2.2],
        [0.43, 0.998, 0, 0.066, 0.1, 2.3],
        [0.5, 0.99, 0, 0.08, 0.094, 2.2],
        [0.545, 0.984, 0, 0.078, 0.08, 2],
        [0.558, 0.983, 0, 0.074, 0.074, 2],
      ], 28),
    )
    .add("chrome", new THREE.TorusGeometry(0.07, 0.01, 10, 34), [0.557, 0.983, 0], [0, HALF_PI, 0])
    .add("lamp", ball(1, 24, 16), [0.553, 0.983, 0], [0, 0, 0], [0.026, 0.066, 0.066])
    // Speedometer facing the rider.
    .add("chrome", new THREE.CylinderGeometry(0.037, 0.04, 0.016, 24), [0.402, 1.06, 0], [0, 0, 0.5])
    .add("cream", new THREE.CylinderGeometry(0.031, 0.031, 0.019, 24), [0.402, 1.06, 0], [0, 0, 0.5])
    .add("red", rbox(0.022, 0.003, 0.003, 0.001), [0.396, 1.071, 0.006], [0, 0.7, 0.5]);

  for (const s of [-1, 1]) {
    kit
      .add("paint", tube([[0.45, 0.998, s * 0.06], [0.44, 1.007, s * 0.13], [0.424, 1.018, s * 0.205]], 0.029, 14, false, 14))
      .add("plastic", new THREE.CylinderGeometry(0.031, 0.031, 0.03, 16), [0.423, 1.019, s * 0.212], [HALF_PI, 0, 0])
      .add("rubber", new THREE.CylinderGeometry(0.0175, 0.0175, 0.105, 14), [0.417, 1.021, s * 0.275], [HALF_PI, 0, 0])
      .add("chrome", ball(0.0185), [0.413, 1.022, s * 0.329], [0, 0, 0], [1, 1, 0.55]);
    for (let i = 0; i < 5; i++) {
      kit.add("rubber", new THREE.TorusGeometry(0.018, 0.0028, 5, 14), [0.417, 1.021, s * (0.24 + i * 0.018)]);
    }
    kit
      .add("chrome", tube([[0.432, 1.012, s * 0.2], [0.472, 1.008, s * 0.225], [0.478, 1.006, s * 0.27], [0.462, 1.003, s * 0.322]], 0.0055, 18))
      .add("chrome", ball(0.0085, 8, 6), [0.462, 1.003, s * 0.322])
      // Mirrors.
      .add("chrome", tube([[0.436, 1.03, s * 0.165], [0.45, 1.08, s * 0.18], [0.462, 1.15, s * 0.222], [0.458, 1.192, s * 0.262]], 0.0055, 20))
      .add("plastic", ball(1, 20, 12), [0.456, 1.202, s * 0.268], [0, s * 0.12, 0], [0.019, 0.045, 0.058])
      .add("chrome", ball(1, 20, 8), [0.447, 1.202, s * 0.267], [0, s * 0.12, 0], [0.012, 0.038, 0.05]);
  }
}

function addRunningGear(kit: Kit<Part>): void {
  addWheel(kit, FRONT_X);
  addWheel(kit, REAR_X);

  // Front end: fork legs outside the mudguard, coil springs, disc and caliper.
  for (const s of [-1, 1]) {
    kit
      .add("alloy", tube([[0.555, 0.6, s * 0.035], [0.572, 0.545, s * 0.075], [0.594, 0.465, s * 0.102], [0.62, 0.36, s * 0.102], [FRONT_X, AXLE_Y, s * 0.102]], 0.0135, 26, false, 10))
      .add("red", coil([0.595, 0.462, s * 0.102], [0.632, 0.318, s * 0.102], 0.021, 6, 0.0046))
      .add("chrome", new THREE.CylinderGeometry(0.024, 0.024, 0.018, 14), [FRONT_X, AXLE_Y, s * 0.104], [HALF_PI, 0, 0]);
  }
  kit
    .add("chrome", brakeDisc(), [FRONT_X, AXLE_Y, 0.062])
    .add("red", rbox(0.034, 0.062, 0.034, 0.01), [0.578, 0.283, 0.068], [0, 0, 0.55])
    .add("plastic", tube([[0.572, 0.31, 0.078], [0.556, 0.38, 0.1], [0.548, 0.5, 0.075], [0.54, 0.58, 0.03]], 0.005))
    .add("alloy", new THREE.CylinderGeometry(0.075, 0.082, 0.016, 28), [REAR_X, AXLE_Y, 0.06], [HALF_PI, 0, 0]);

  // Belly pan, crankcase and finned cylinder.
  kit
    .add("plastic", skin("x", [
      [-0.32, 0.25, 0, 0.03, 0.07, 3],
      [-0.24, 0.245, 0, 0.045, 0.1, 4],
      [0.05, 0.245, 0, 0.034, 0.125, 4],
      [0.3, 0.255, 0, 0.028, 0.1, 4],
      [0.33, 0.262, 0, 0.012, 0.07, 3],
    ], 20))
    .add("alloy", rbox(0.21, 0.15, 0.15, 0.035, 2), [-0.38, 0.27, 0.005]);
  for (let i = 0; i < 6; i++) {
    kit.add("alloy", rbox(0.007, 0.105, 0.15, 0.003), [-0.272 + i * 0.015, 0.272, 0.035], [0, 0, 0.12]);
  }

  // Transmission case on the workshop side.
  kit
    .add("alloy", skin("x", [
      [-0.735, 0.235, -0.115, 0.03, 0.016, 2.2],
      [-0.71, 0.235, -0.118, 0.065, 0.034, 2.5],
      [-0.6, 0.24, -0.12, 0.076, 0.042, 2.8],
      [-0.44, 0.252, -0.12, 0.066, 0.042, 2.8],
      [-0.32, 0.262, -0.12, 0.078, 0.042, 2.8],
      [-0.245, 0.265, -0.118, 0.062, 0.032, 2.5],
      [-0.225, 0.265, -0.115, 0.028, 0.014, 2.2],
    ], 24))
    .add("plastic", new THREE.CylinderGeometry(0.052, 0.056, 0.016, 28), [-0.32, 0.262, -0.164], [HALF_PI, 0, 0])
    .add("chrome", new THREE.CylinderGeometry(0.02, 0.022, 0.024, 6), [-0.32, 0.262, -0.166], [HALF_PI, 0, 0])
    .add("alloy", new THREE.CylinderGeometry(0.044, 0.048, 0.014, 28), [REAR_X, 0.238, -0.164], [HALF_PI, 0, 0])
    .add("chrome", tube([[-0.5, 0.25, -0.16], [-0.49, 0.235, -0.182], [-0.56, 0.175, -0.186], [-0.63, 0.15, -0.186]], 0.0075))
    .add("rubber", rbox(0.022, 0.018, 0.055, 0.008), [-0.632, 0.15, -0.2]);
  for (const [x, y] of [[-0.69, 0.27], [-0.69, 0.205], [-0.53, 0.3], [-0.53, 0.195], [-0.42, 0.305], [-0.42, 0.2], [-0.255, 0.3], [-0.255, 0.23]]) {
    kit.add("chrome", new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 6), [x, y, -0.157], [HALF_PI, 0, 0]);
  }

  // Rear shocks.
  for (const s of [-1, 1]) {
    kit
      .add("chrome", tube([[-0.735, 0.25, s * 0.098], [-0.695, 0.47, s * 0.108]], 0.009, 2))
      .add("red", coil([-0.73, 0.28, s * 0.099], [-0.7, 0.44, s * 0.107], 0.021, 6, 0.0048));
  }

  // Exhaust on the camera side.
  kit
    .add("chrome", tube([[-0.24, 0.235, 0.05], [-0.2, 0.18, 0.09], [-0.3, 0.158, 0.14], [-0.42, 0.166, 0.158], [-0.5, 0.178, 0.16]], 0.0155, 30, false, 10))
    .add("chrome", skin("x", [
      [-0.875, 0.236, 0.16, 0.022, 0.018, 2],
      [-0.86, 0.234, 0.16, 0.044, 0.038, 2.1],
      [-0.72, 0.214, 0.16, 0.052, 0.044, 2.2],
      [-0.56, 0.19, 0.16, 0.047, 0.04, 2.2],
      [-0.49, 0.178, 0.16, 0.022, 0.02, 2],
    ], 22))
    .add("plastic", new THREE.CylinderGeometry(0.014, 0.014, 0.03, 14), [-0.88, 0.226, 0.16], [0, 0, HALF_PI])
    .add("plastic", rbox(0.21, 0.06, 0.018, 0.008, 2), [-0.69, 0.211, 0.2], [0, 0, -0.14]);
  for (let i = 0; i < 4; i++) {
    kit.add("chrome", rbox(0.03, 0.007, 0.006, 0.0025), [-0.75 + i * 0.041, 0.2195 - i * 0.0058, 0.21], [0, 0, 0.75]);
  }

  // Centre stand and side stand.
  for (const s of [-1, 1]) {
    kit
      .add("plastic", tube([[-0.31, 0.21, s * 0.06], [-0.36, 0.11, s * 0.085], [-0.4, 0.013, s * 0.12]], 0.0115, 12, false, 8))
      .add("plastic", rbox(0.055, 0.018, 0.03, 0.008), [-0.408, 0.01, s * 0.127]);
  }
  kit
    .add("plastic", tube([[-0.36, 0.11, -0.085], [-0.363, 0.106, 0], [-0.36, 0.11, 0.085]], 0.009))
    .add("chrome", tube([[-0.02, 0.24, -0.12], [0.0, 0.12, -0.18], [0.01, 0.016, -0.228]], 0.009, 12))
    .add("plastic", rbox(0.055, 0.01, 0.034, 0.005), [0.012, 0.007, -0.235]);
}

// ---------------------------------------------------------------------------
// Public factory
// ---------------------------------------------------------------------------

let bakedParts: Baked<Part> | undefined;
let sharedMaterials: Omit<Record<Part, THREE.Material>, "paint"> | undefined;
const paints = new Map<number, THREE.Material>();

function scooterParts(): Baked<Part> {
  if (!bakedParts) {
    const kit = new Kit<Part>();
    addBodywork(kit);
    addCockpit(kit);
    addRunningGear(kit);
    bakedParts = kit.bake();
  }
  return bakedParts;
}

function scooterMaterials(): Omit<Record<Part, THREE.Material>, "paint"> {
  // Metalness stays moderate so chrome still reads without an environment map.
  sharedMaterials ??= {
    rubber: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.88 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.2, metalness: 0.72 }),
    alloy: new THREE.MeshStandardMaterial({ color: 0x9aa1a9, roughness: 0.42, metalness: 0.5 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.58 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x3a2520, roughness: 0.52 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc9182b, roughness: 0.38 }),
    cream: new THREE.MeshStandardMaterial({ color: 0xf2eee3, roughness: 0.55 }),
    lamp: new THREE.MeshStandardMaterial({
      color: 0xfff3d6,
      emissive: 0xffc978,
      emissiveIntensity: 0.9,
      roughness: 0.12,
    }),
    amber: new THREE.MeshStandardMaterial({
      color: 0xff9a2e,
      emissive: 0xff6a00,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    }),
    tail: new THREE.MeshStandardMaterial({
      color: 0xd3131f,
      emissive: 0xff1a1a,
      emissiveIntensity: 0.65,
      roughness: 0.22,
    }),
  };
  return sharedMaterials;
}

export function makeScooter(paint: number): THREE.Group {
  let paintMaterial = paints.get(paint);
  if (!paintMaterial) {
    paintMaterial = new THREE.MeshPhysicalMaterial({
      color: paint,
      roughness: 0.34,
      metalness: 0.06,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    paints.set(paint, paintMaterial);
  }
  const root = assemble(scooterParts(), { ...scooterMaterials(), paint: paintMaterial });
  root.name = "scooter";
  return root;
}
