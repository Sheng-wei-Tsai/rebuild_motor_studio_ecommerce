import * as THREE from "three";

/**
 * Vintage Austin Mini, modelled from the owner's photos. Metres, Y up, nose at +Z, tyres on y = 0.
 * Every panel is a sampled surface (hull, bonnet, greenhouse), so trim, seams and glass follow the
 * same curves. Geometry is merged per material.
 *
 * group.userData.sky    -> { value } strength of the built-in sky reflection (1 = day, ~0.25 = night)
 * group.userData.wheels -> four wheel groups; spin their first child around X
 */

type P2 = readonly [number, number];
type Surf = (a: number, b: number) => THREE.Vector3;
type Line = { p: THREE.Vector3[]; n: THREE.Vector3[] };

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const move = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1);

// ---------------------------------------------------------------- geometry helpers

/** Outward normal of a surface whose parameters satisfy dA x dB = outward. */
function normalAt(s: Surf, a: number, b: number): THREE.Vector3 {
  const e = 0.002;
  const da = s(a + e, b).sub(s(a - e, b));
  const db = s(a, b + e).sub(s(a, b - e));
  return da.cross(db).normalize();
}

function grid(
  nu: number,
  nv: number,
  at: (i: number, j: number) => THREE.Vector3,
  wrap = false,
  nor?: (i: number, j: number) => THREE.Vector3,
  keep?: (i: number, j: number) => boolean,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      pos.push(...at(i, j).toArray());
      if (nor) nrm.push(...nor(i, j).toArray());
    }
  }
  for (let j = 0; j < nv - 1; j++) {
    for (let i = 0; i < (wrap ? nu : nu - 1); i++) {
      if (keep && !keep(i, j)) continue;
      const k = (i + 1) % nu;
      const a = j * nu + i;
      const b = j * nu + k;
      const c = (j + 1) * nu + k;
      const d = (j + 1) * nu + i;
      idx.push(a, b, c, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  else g.computeVertexNormals();
  return g;
}

function trace(s: Surf, pts: readonly P2[], off = 0): Line {
  const n = pts.map(([a, b]) => normalAt(s, a, b));
  return { n, p: pts.map(([a, b], i) => s(a, b).addScaledVector(n[i], off)) };
}

/** Elliptical tube: rn is the radius along the normal, rb across the surface. Open ends are capped. */
function tube({ p, n }: Line, rn: number, rb: number, closed = false, seg = 8): THREE.BufferGeometry {
  const len = p.length;
  const side = p.map((_, i) => {
    const next = p[closed ? (i + 1) % len : Math.min(len - 1, i + 1)];
    const prev = p[closed ? (i + len - 1) % len : Math.max(0, i - 1)];
    return next.clone().sub(prev).cross(n[i]).normalize();
  });
  const at = (j: number) => (closed ? j % len : clamp(j - 1, 0, len - 1));
  const count = closed ? len + 1 : len + 2;
  return grid(
    seg,
    count,
    (i, j) => {
      const k = at(j);
      const t = (i / seg) * Math.PI * 2;
      const s = !closed && (j === 0 || j === count - 1) ? 0 : 1;
      return p[k].clone().addScaledVector(n[k], Math.cos(t) * rn * s).addScaledVector(side[k], Math.sin(t) * rb * s);
    },
    true,
    (i, j) => {
      const k = at(j);
      const t = (i / seg) * Math.PI * 2;
      return n[k].clone().multiplyScalar(Math.cos(t) * rb).addScaledVector(side[k], Math.sin(t) * rn).normalize();
    },
  );
}

/** Curved panel filling a counter-clockwise loop on a surface. */
function fill(s: Surf, loop: readonly P2[], off = 0, rings = 4): THREE.BufferGeometry {
  const ca = loop.reduce((t, q) => t + q[0], 0) / loop.length;
  const cb = loop.reduce((t, q) => t + q[1], 0) / loop.length;
  const uv = (i: number, j: number): P2 => [lerp(loop[i][0], ca, j / rings), lerp(loop[i][1], cb, j / rings)];
  const nor = (i: number, j: number) => normalAt(s, ...uv(i, j));
  return grid(loop.length, rings + 1, (i, j) => s(...uv(i, j)).addScaledVector(nor(i, j), off), true, nor);
}

/** Rounded opening `h` inside cell `o` ([a0, a1, b0, b1]); outer[i] always faces hole[i]. */
function opening(o: readonly number[], h: readonly number[], ra: number, rb: number) {
  const M = 8;
  const K = 7;
  const arcs = [0, 1, 2, 3].map((c) => {
    const sa = c === 0 || c === 3 ? 1 : -1;
    const sb = c < 2 ? 1 : -1;
    const [A, B] = [sa > 0 ? o[1] : o[0], sb > 0 ? o[3] : o[2]];
    const ma = (sa > 0 ? h[1] : h[0]) - sa * ra;
    const mb = (sb > 0 ? h[3] : h[2]) - sb * rb;
    return Array.from({ length: M + 1 }, (_, j) => {
      const t = j / M;
      const w = ((c + t) * Math.PI) / 2;
      const hole: P2 = [ma + Math.cos(w) * ra, mb + Math.sin(w) * rb];
      const q = c % 2 === 0 ? t : 1 - t; // 0 = on the a-edge, 1 = on the b-edge
      const outer: P2 = q <= 0.5 ? [A, lerp(mb, B, q * 2)] : [lerp(A, ma, q * 2 - 1), B];
      return { hole, outer };
    });
  });
  const hole: P2[] = [];
  const outer: P2[] = [];
  const mix = (x: P2, y: P2, t: number): P2 => [lerp(x[0], y[0], t), lerp(x[1], y[1], t)];
  arcs.forEach((arc, c) => {
    arc.forEach((q) => { hole.push(q.hole); outer.push(q.outer); });
    const from = arc[M];
    const to = arcs[(c + 1) % 4][0];
    for (let k = 1; k < K; k++) {
      hole.push(mix(from.hole, to.hole, k / K));
      outer.push(mix(from.outer, to.outer, k / K));
    }
  });
  return { hole, outer };
}

const rounded = (a0: number, a1: number, b0: number, b1: number, ra: number, rb: number) =>
  opening([a0, a1, b0, b1], [a0, a1, b0, b1], ra, rb).hole;

function dense(pts: readonly P2[], step = 0.04): P2[] {
  const out: P2[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]];
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
    for (let k = 1; k <= n; k++) out.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]);
  }
  return out;
}

/** Soft box given by half extents. */
function pad(x: number, y: number, z: number, soft = 0.45): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 20, 14);
  const p = g.getAttribute("position");
  const f = (c: number) => Math.sign(c) * Math.pow(Math.abs(c), soft);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)) * x, f(p.getY(i)) * y, f(p.getZ(i)) * z);
  g.computeVertexNormals();
  return g;
}

/** Lathe around local Z, from [radius, depth] pairs. */
const turned = (pts: readonly P2[], seg = 32) =>
  new THREE.LatheGeometry(pts.map(([r, d]) => new THREE.Vector2(r, d)), seg).rotateX(Math.PI / 2);

/** Matrix that seats an object on a surface, local +Z facing outward. */
function seat(s: Surf, a: number, b: number, off = 0): THREE.Matrix4 {
  const n = normalAt(s, a, b);
  const x = s(a + 0.002, b).sub(s(a - 0.002, b)).normalize();
  return new THREE.Matrix4().makeBasis(x, n.clone().cross(x), n).setPosition(s(a, b).addScaledVector(n, off));
}

class Batch {
  private bins = new Map<THREE.Material, { p: number[]; n: number[]; i: number[] }>();

  add(mat: THREE.Material, g: THREE.BufferGeometry, m?: THREE.Matrix4) {
    if (m) g.applyMatrix4(m);
    const bin = this.bins.get(mat) ?? { p: [], n: [], i: [] };
    this.bins.set(mat, bin);
    const [p, n, index] = [g.getAttribute("position"), g.getAttribute("normal"), g.getIndex()];
    const base = bin.p.length / 3;
    for (let k = 0; k < p.count; k++) {
      bin.p.push(p.getX(k), p.getY(k), p.getZ(k));
      bin.n.push(n.getX(k), n.getY(k), n.getZ(k));
    }
    const flip = m !== undefined && m.determinant() < 0;
    const at = (k: number) => base + (index ? index.getX(k) : k);
    for (let k = 0; k < (index ? index.count : p.count); k += 3) {
      bin.i.push(at(k), at(k + (flip ? 2 : 1)), at(k + (flip ? 1 : 2)));
    }
    g.dispose();
  }

  /** Adds the part and its mirror image on the other side of the car. */
  both(mat: THREE.Material, g: THREE.BufferGeometry, m?: THREE.Matrix4) {
    if (m) g.applyMatrix4(m);
    this.add(mat, g.clone());
    this.add(mat, g, MIRROR);
  }

  into(group: THREE.Group) {
    this.bins.forEach((bin, mat) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(bin.p, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(bin.n, 3));
      g.setIndex(bin.i);
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = `mini-${mat.name}`;
      mesh.castShadow = mesh.receiveShadow = !mat.transparent;
      if (mat.transparent) mesh.renderOrder = 2;
      group.add(mesh);
    });
    return group;
  }
}

// ---------------------------------------------------------------- body surfaces

const HALF_W = 0.702;
const NOSE = 1.42;
const FRONT_R = 0.215;
const REAR_R = 0.22;
const POW = 3.2;
const COWL = 0.56;
const AXLE_Y = 0.255;
const AXLES = [1.0, -1.03] as const;
const ARCH = 0.299;
const SILL = 0.23;

const sup = (t: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(t)), POW)), 1 / POW);
// A squarer plan at the nose keeps the headlamp bezels seated in the wings.
const wing = (t: number) => Math.pow(Math.max(0, 1 - Math.min(1, Math.abs(t)) ** 6), 1 / 6);
const endZ = (x: number, front: boolean) =>
  front ? NOSE - FRONT_R * (1 - wing(x / HALF_W)) : -NOSE + REAR_R * (1 - sup(x / HALF_W));
function edgeX(z: number) {
  const r = z > 0 ? FRONT_R : REAR_R;
  return HALF_W * (z > 0 ? wing : sup)(clamp(1 - (NOSE - Math.abs(z)) / r, 0, 1));
}
/** Plan position (x, z) pushed onto the body side at height y: tumblehome, nose lean, rounded tail. */
function hull(x: number, z: number, y: number, recess = 1) {
  const f = smoothstep(z, 0.9, 1.4);
  const r = smoothstep(-z, 0.9, 1.4);
  const tail = (y > 0.48 ? 1.14 : 0.7) * (y - 0.48) ** 2;
  // The pressed front valance tucks back under the grille, while the wing
  // stays full at headlight height. The trim samples the same surface.
  const tuck = (0.047 * (1 - smoothstep(y, 0.23, 0.58)) + 0.044 * (1 - smoothstep(y, 0.22, 0.34))) * smoothstep(z, 1.30, 1.417);
  const shoulder = smoothstep(Math.abs(x), 0.34, 0.53);
  const flare = shoulder * smoothstep(y, 0.48, 0.63);
  // Recess the sheet metal behind the reflector, leaving a continuous lip.
  const bucket = 1 - smoothstep(Math.hypot(Math.abs(x) - 0.519, y - 0.661), 0.067, 0.117);
  const depth = z + f * (0.012 * flare - tuck - 0.063 * bucket * recess - 0.18 * (y - 0.55) ** 2) + r * tail;
  const waist = 0.01 * smoothstep(y, 0.55, 0.743) * (1 - smoothstep(y, 0.748, 0.817));
  const roll = 0.049 * (1 - smoothstep(y, 0.215, 0.362)) * smoothstep(Math.abs(z), 0.44, 0.716);
  const nose = smoothstep(z, 0.68, 1.24);
  const cheek = 0.017 * smoothstep(y, 0.54, 0.786);
  const chin = 0.043 * (1 - smoothstep(y, SILL, 0.36)) * smoothstep(z, 1.30, 1.38);
  const width = 1 - 0.43 * (y - 0.55) ** 2 + waist * (1 - nose) - roll - nose * cheek - chin;
  return v3(x * width * (1 - 0.015 * z * z), y, depth);
}
function deck(z: number) {
  const t = clamp((z - COWL) / (NOSE - COWL), 0, 1);
  return 0.85 - 0.048 * t - 0.066 * t ** 4 - 0.091 * smoothstep(-z, 1.145, 1.42);
}
function crown(x: number, z: number) {
  const t = smoothstep(z, 0.61, 1.36);
  const centre = 0.042 * (1 - Math.min(1, (x / 0.47) ** 2)) ** 2;
  const ridge = (offset: number, width: number) => Math.exp(-(((Math.abs(x) - offset) / width) ** 2));
  const pressed = (1 - smoothstep(Math.abs(x), 0.25, 0.408)) * 0.018;
  const trough = lerp(0.466, 0.355, smoothstep(z, COWL, NOSE));
  return smoothstep(z, 0.48, 0.695) * (centre + pressed) * 0.79 * (1 - 0.74 * t)
    + t * (0.044 * ridge(0.516, 0.094) - 0.034 * ridge(trough, 0.063)
      - 0.024 * smoothstep(z, 1.13, 1.41) * (1 - smoothstep(Math.abs(x), 0.29, 0.41)));
}
const shoulder = (z: number) => {
  const k = smoothstep(Math.abs(z), 0.9, 1.35);
  const side = smoothstep(z, 0.35, 0.78) * (1 - smoothstep(z, 1.2, 1.41));
  return { r: lerp(0.063, 0.116, k) + 0.048 * side, h: lerp(0.063, 0.084, k) + 0.037 * side };
};

const front: Surf = (a, b) => hull(a, endZ(a, true), b);
const rear: Surf = (a, b) => hull(-a, endZ(a, false), b);
const bonnet: Surf = (a, b) => v3(a, deck(-b) + crown(a, -b), -b);
/** Body side at +X; a = -z so that a runs from nose to tail. */
const flank: Surf = (a, b) => {
  const { r, h } = shoulder(-a);
  const top = deck(-a) - h;
  const p = hull(edgeX(-a), -a, Math.min(b, top));
  if (b > top) p.set(p.x - r * (1 - Math.sqrt(1 - Math.min(1, (b - top) / h) ** 2)), b, p.z);
  return p;
};
// A shallow transverse crown rolls down to the side rails. The front and
// rear hems keep some rise even where the longitudinal crown runs out.
const roofWidth = (z: number) => 0.534 - 0.033 * z * z;
const gutterY = (z: number) => 1.272 - 0.016 * Math.max(0, -z) ** 4;
function roofRise(s: number, t: number) {
  const crown = (1 - Math.abs(s) ** 2.25) ** 0.66;
  const roll = Math.max(0, 1 - Math.abs(t) ** 4.8) ** 0.52;
  return crown * (0.021 + 0.057 * roll);
}

/** Greenhouse: u 0-1 side (+X), 1-2 rear, 2-3 side (-X), 3-4 windscreen; v 0 belt to 1 gutter. */
const cabin: Surf = (u, v) => {
  const w = ((u % 4) + 4) % 4;
  const k = Math.floor(w);
  const f = w - k;
  const bow = Math.sin(Math.PI * v);
  const hw = (z: number) => lerp(0.625, roofWidth(z), v) + 0.006 * bow;
  const zf = lerp(0.715, 0.468, v) + 0.004 * bow;
  const zr = lerp(-1.255, -1.011, v) - 0.004 * bow;
  const y = (z: number) => lerp(0.842, gutterY(z), v);
  const [z0, z1] = [zf - 0.119, zr + 0.098];
  if (k === 0 || k === 2) {
    const z = lerp(z0, z1, k === 0 ? f : 1 - f);
    return v3(k === 0 ? hw(z) : -hw(z), y(z), z);
  }
  const s = Math.sin((f - 0.5) * Math.PI) * (k === 1 ? -1 : 1);
  const frontGlass = k === 3;
  const inset = frontGlass ? 0.119 * (1 - Math.sqrt(1 - s * s)) : 0.098 * (1 - sup(s));
  const z = frontGlass ? zf - inset : zr + inset;
  const header = roofRise(s, 1);
  const arch = frontGlass ? (1 - s * s) * (0.027 * (1 - v) + 0.016 * bow) * smoothstep(v, 0, 0.1) : 0;
  return v3(hw(z) * s, y(z) + header * v + arch, z);
};

// Roll the top of the wall into the deck. The bonnet seams and emblem use the
// same parameterisation as the sheet metal right down to the grille.
function rolledEdge(x: number, z: number, t: number) {
  const { r, h } = shoulder(z);
  const top = deck(z) - h;
  const p = hull(x, z, top, 1 - smoothstep(t, 0, 0.78));
  const inward = v3(0, top, z >= COWL ? COWL : Math.max(z, -1)).sub(p);
  // Above the lights the rolled lip travels back over the lamp axis.
  // Blend back into the radial deck inside the bonnet.
  const nose = smoothstep(z, 1.31, 1.40) * (1 - smoothstep(Math.abs(x), 0.49, HALF_W));
  const w = Math.min(1, t) * Math.PI / 2;
  const lip = inward.clone().normalize().lerp(v3(0, 0, -1), nose).normalize().multiplyScalar(r);
  p.add(t <= 1 ? lip.multiplyScalar(1 - Math.cos(w)) : lip.lerp(inward, t - 1));
  p.y = deck(p.z) + crown(p.x, p.z) * Math.sin(w) - h * (1 - Math.sin(w));
  return p;
}
const brow: Surf = (x, t) => rolledEdge(x, endZ(x, true), t);

function bodyShell(): THREE.BufferGeometry {
  type Col = { x: number; z: number; low: number };
  const right: Col[] = [];
  const faceX = [0, 0.07, 0.14, 0.21, 0.28, 0.315, 0.35, 0.378, 0.404, 0.423, 0.45, 0.48, 0.519, 0.56, 0.59, 0.612, 0.63, 0.65, 0.67, 0.688];
  const side = (z: number) => right.push({ x: edgeX(z), z, low: SILL });
  const arch = (zc: number) => {
    side(zc + ARCH + 0.003);
    for (let i = 0; i <= 18; i++) {
      const t = (i / 18) * Math.PI;
      const z = zc + ARCH * Math.cos(t);
      right.push({ x: edgeX(z), z, low: AXLE_Y + ARCH * Math.sin(t) });
    }
    side(zc - ARCH - 0.003);
  };
  faceX.forEach((x, i) => {
    right.push({ x, z: endZ(x, true), low: SILL });
    if (x >= 0.28 && x < 0.57) {
      const mid = (x + faceX[i + 1]) / 2;
      right.push({ x: mid, z: endZ(mid, true), low: SILL });
    }
  });
  side(1.339);
  side(1.32);
  arch(AXLES[0]);
  [0.64, COWL, 0.42, 0.25, 0.05, -0.15, -0.35, -0.52, -0.66].forEach(side);
  arch(AXLES[1]);
  side(-1.342);
  [...faceX].reverse().forEach((x) => right.push({ x, z: endZ(x, false), low: SILL }));
  const cols = [...right, ...right.slice(1, -1).reverse().map((c) => ({ ...c, x: -c.x }))];

  const [WALL, LIP, END] = [16, 26, 54];
  const point = (i: number, j: number) => {
    const c = cols[i];
    if (j <= WALL) {
      const top = deck(c.z) - shoulder(c.z).h;
      const corner = Math.max(0, (Math.abs(c.x) - 0.44) / (HALF_W - 0.44));
      const low = c.low + 0.053 * corner ** 4 * smoothstep(c.z, 1.302, 1.32);
      return hull(c.x, c.z, lerp(low, top, j / WALL));
    }
    const t = j <= LIP ? (j - WALL) / (LIP - WALL) : 1 + (j - LIP) / (END - LIP);
    return rolledEdge(c.x, c.z, t);
  };
  const isNose = (i: number) => cols[i % cols.length].z >= COWL;
  return grid(cols.length, END + 1, point, true, undefined, (i, j) => j < LIP || (isNose(i) && isNose(i + 1)));
}

// ---------------------------------------------------------------- materials

type Look = { color: number; rough: number; metal?: number; f0?: number; edge?: number };

function makeMaterials(sky: { value: number }) {
  /**
   * Standard material plus an analytic sky / horizon / ground reflection. Metals need something to
   * mirror; this gives them that without an environment map.
   */
  const make = (name: string, { color, rough, metal = 0, f0 = 0, edge = 0 }: Look, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
    m.name = name;
    if (!edge) return m;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uSky: sky, uF0: { value: f0 }, uEdge: { value: edge } });
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uSky;\nuniform float uF0;\nuniform float uEdge;")
        .replace(
          "#include <opaque_fragment>",
          /* glsl */ `{
            vec3 miniV = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
            vec3 miniR = normalize((vec4(reflect(-miniV, normal), 0.0) * viewMatrix).xyz);
            vec3 miniSky = mix(vec3(0.86, 0.91, 0.93), vec3(0.27, 0.43, 0.60), smoothstep(0.02, 0.85, miniR.y));
            miniSky += 0.55 * smoothstep(0.62, 0.95, sin(miniR.x * 3.1 + miniR.z * 2.3) * 0.5 + 0.5) * smoothstep(0.08, 0.5, miniR.y);
            vec3 miniGround = mix(vec3(0.30, 0.29, 0.26), vec3(0.045, 0.055, 0.05), smoothstep(-0.75, -0.04, miniR.y));
            vec3 miniEnv = mix(miniGround, miniSky, smoothstep(-0.035, 0.045, miniR.y));
            float miniF = uF0 + (uEdge - uF0) * pow(1.0 - clamp(dot(miniV, normal), 0.0, 1.0), 5.0);
            outgoingLight += miniEnv * miniF * uSky;
            diffuseColor.a = clamp(diffuseColor.a + miniF * 0.8, 0.0, 1.0);
          }
          #include <opaque_fragment>`,
        );
    };
    return m;
  };
  const both = { side: THREE.DoubleSide };
  return {
    sage: make("sage", { color: 0xa6b69d, rough: 0.29, f0: 0.053, edge: 0.4 }, both),
    green: make("roof", { color: 0x0c4532, rough: 0.26, f0: 0.05, edge: 0.45 }, both),
    chrome: make("chrome", { color: 0xe2e5e5, rough: 0.16, metal: 0.92, f0: 0.72, edge: 0.95 }),
    alloy: make("alloy", { color: 0xc3c7c4, rough: 0.36, metal: 0.65, f0: 0.26, edge: 0.6 }),
    glass: make("glass", { color: 0x9db8aa, rough: 0.06, f0: 0.05, edge: 0.75 }, { transparent: true, opacity: 0.2, depthWrite: false }),
    lens: make("lens", { color: 0xb0bcbc, rough: 0.12, f0: 0.16, edge: 0.64 }, { transparent: true, opacity: 0.22, depthWrite: false }),
    amber: make("amber", { color: 0xe07a16, rough: 0.2, f0: 0.06, edge: 0.4 }),
    red: make("red", { color: 0xa81612, rough: 0.22, f0: 0.06, edge: 0.4 }),
    rubber: make("rubber", { color: 0x161718, rough: 0.82 }),
    dark: make("dark", { color: 0x0c0e0d, rough: 0.92 }, both),
    seam: make("seam", { color: 0x465247, rough: 0.85 }),
    leather: make("leather", { color: 0x37291f, rough: 0.62 }),
    cream: make("cream", { color: 0xe9e3d1, rough: 0.55 }),
    blue: make("blue", { color: 0x1d3f86, rough: 0.3 }),
    gold: make("gold", { color: 0xd19a2a, rough: 0.35, metal: 0.3 }),
  };
}
type Mats = ReturnType<typeof makeMaterials>;

// ---------------------------------------------------------------- assemblies

/** Eight-spoke alloy wheel, axle along X, outer face toward +X. */
function makeWheel(m: Mats): THREE.Group {
  const b = new Batch();
  const spin = (pts: readonly P2[], seg = 40) =>
    new THREE.LatheGeometry(pts.map(([r, d]) => new THREE.Vector2(r, d)), seg).rotateZ(-Math.PI / 2);
  b.add(m.rubber, spin([
    [0.15, -0.066], [0.2, -0.078], [0.236, -0.073], [0.251, -0.058], [0.255, -0.04],
    [0.255, -0.026], [0.249, -0.024], [0.249, -0.018], [0.255, -0.016], [0.255, 0.016], [0.249, 0.018], [0.249, 0.024], [0.255, 0.026],
    [0.255, 0.04], [0.251, 0.058], [0.236, 0.073], [0.2, 0.078], [0.185, 0.075], [0.181, 0.078], [0.176, 0.075], [0.15, 0.066],
  ]));
  b.add(m.chrome, spin([[0.158, 0.056], [0.164, 0.07], [0.161, 0.078], [0.154, 0.078], [0.148, 0.07], [0.143, 0.048], [0.14, 0.008]]));
  b.add(m.dark, spin([[0.142, 0.008], [0, 0.008]]));
  b.add(m.dark, spin([[0, -0.06], [0.155, -0.06]]));
  b.add(m.alloy, spin([[0.056, 0.008], [0.052, 0.036], [0.046, 0.043], [0.027, 0.043], [0.025, 0.058], [0.02, 0.063], [0.018, 0.059]], 28));
  b.add(m.dark, spin([[0.021, 0.058], [0, 0.06]], 24));
  for (let i = 0; i < 8; i++) {
    const turn = new THREE.Matrix4().makeRotationX((i * Math.PI) / 4);
    b.add(m.alloy, pad(0.017, 0.052, 0.016, 0.5), turn.clone().multiply(move(0.03, 0.094, 0)));
    b.add(m.alloy, pad(0.015, 0.013, 0.023, 0.5), turn.clone().multiply(move(0.031, 0.134, 0)));
    if (i % 2 === 0) b.add(m.chrome, pad(0.008, 0.0065, 0.0065), turn.clone().multiply(move(0.046, 0.037, 0)));
  }
  const g = b.into(new THREE.Group());
  g.name = "mini-wheel";
  return g;
}

function addCabin(b: Batch, m: Mats) {
  const cell = (o: number[], h: number[], ra: number, rb: number, pair: boolean) => {
    const put = (mat: THREE.Material, g: THREE.BufferGeometry) => (pair ? b.both(mat, g) : b.add(mat, g));
    const { hole, outer } = opening(o, h, ra, rb);
    const uv = (i: number, j: number): P2 => [lerp(outer[i][0], hole[i][0], j / 5), lerp(outer[i][1], hole[i][1], j / 5)];
    put(m.sage, grid(hole.length, 6, (i, j) => cabin(...uv(i, j)), true, (i, j) => normalAt(cabin, ...uv(i, j))));
    put(m.glass, fill(cabin, hole, -0.006, 6));
    put(m.rubber, tube(trace(cabin, hole), 0.008, 0.011, true));
    put(m.chrome, tube(trace(cabin, hole, 0.007), 0.0035, pair ? 0.0025 : 0.005, true, 6));
  };
  cell([0, 0.53, 0, 1], [0.029, 0.513, 0.093, 0.918], 0.025, 0.124, true);
  cell([0.53, 1, 0, 1], [0.548, 0.963, 0.093, 0.918], 0.049, 0.193, true);
  cell([1, 2, 0, 1], [1.17, 1.83, 0.17, 0.86], 0.06, 0.2, false);
  cell([3, 4, 0, 1], [3.13, 3.87, 0.09, 0.928], 0.092, 0.195, false);
  b.both(m.seam, tube(trace(cabin, dense([[0.53, 0.03], [0.53, 0.97]], 0.1)), 0.003, 0.0035));

  // Sample between corresponding points on the two headers. Using the
  // actual cabin boundary also keeps the thin gutter seated at each corner.
  const steps = 48;
  const rim: P2[] = Array.from({ length: 4 * steps }, (_, i) => [i / steps, 1]);
  b.add(m.sage, tube(trace(cabin, rim, 0.004), 0.009, 0.004, true));
  const hem = trace(cabin, rim);
  hem.p.forEach((p) => { p.y += 0.004; });
  b.add(m.green, tube(hem, 0.004, 0.005, true));
  b.add(m.green, grid(steps + 1, 25, (i, j) => {
    const front = cabin(3 + i / steps, 1);
    const rear = cabin(2 - i / steps, 1);
    const t = Math.cos(Math.PI * j / 24);
    const z = lerp(rear.z, front.z, (1 + t) / 2);
    const s = Math.sin((i / steps - 0.5) * Math.PI);
    return v3(roofWidth(z) * s, gutterY(z) + roofRise(s, t), z);
  }));

  // Small unbranded shield sticker, low in the rear quarter glass as in the photo.
  const shield: P2[] = [[0, -1], [0.55, -0.6], [0.9, -0.05], [0.9, 0.8], [0.45, 0.86], [0, 1], [-0.45, 0.86], [-0.9, 0.8], [-0.9, -0.05], [-0.55, -0.6]];
  const at = (s: number): P2[] => shield.map(([x, y]) => [0.895 + x * 0.02 * s, 0.235 + y * 0.09 * s]);
  b.both(m.cream, fill(cabin, at(1), -0.002, 1));
  b.both(m.red, fill(cabin, at(0.8), 0.001, 1));
  b.both(m.cream, fill(cabin, at(0.34), 0.004, 1));

  // Parked wipers.
  ([[3.56, 3.3], [3.8, 3.54]] as const).forEach(([u0, u1]) => {
    b.add(m.chrome, tube(trace(cabin, dense([[u0, 0.13], [(u0 + u1) / 2, 0.2]], 0.04), 0.018), 0.004, 0.005));
    b.add(m.rubber, tube(trace(cabin, dense([[u0 - 0.02, 0.19], [u1, 0.21]], 0.04), 0.011), 0.006, 0.005));
  });

  // Close the rear scuttle under the rear window, following the rounded boot corners.
  b.add(m.sage, grid(49, 6, (i, j) => {
    const edge = cabin(1 + i / 48, 0);
    const v = j / 5;
    return v3(edge.x * (1 - 0.05 * v), edge.y - 0.067 * v, edge.z + 0.105 * v);
  }, false));
  // Bridge the foot of the sloping windscreen to the bonnet.
  b.add(m.sage, grid(55, 5, (i, j) => {
    const edge = cabin(3 + i / 54, 0);
    const v = j / 4;
    return v3(edge.x * (1 - 0.035 * v), edge.y - 0.06 * v, edge.z - 0.088 * v);
  }, false));
  // Drip seams around the pillars, and the belt line at the foot of the glass.
  for (const u of [0, 1]) {
    b.both(m.sage, tube(trace(cabin, dense([[u, 0.011], [u, 0.994]], 0.075), 0.004), 0.008, 0.007));
  }
  b.both(m.chrome, tube(trace(cabin, dense([[0.025, 0.073], [0.52, 0.073]], 0.045), 0.006), 0.004, 0.004));
  // Interior.
  b.add(m.dark, new THREE.BoxGeometry(1.24, 0.1, 1.25), move(0, 0.37, -0.06));
  b.add(m.dark, new THREE.BoxGeometry(0.84, 0.28, 2.5), move(0, 0.32, 0));
  b.add(m.dark, new THREE.BoxGeometry(1.0, 0.02, 0.2), move(0, 0.868, -1.1));
  b.add(m.dark, pad(0.57, 0.055, 0.1), move(0, 0.85, 0.44));
  b.add(m.chrome, new THREE.TorusGeometry(0.052, 0.005, 8, 28), move(0, 0.862, 0.335));
  b.add(m.cream, new THREE.CircleGeometry(0.05, 24).rotateY(Math.PI), move(0, 0.862, 0.336));
  b.both(m.leather, pad(0.2, 0.07, 0.22), move(0.28, 0.5, -0.12));
  b.both(m.leather, pad(0.19, 0.24, 0.05).rotateX(-0.2), move(0.28, 0.76, -0.37));
  b.both(m.leather, pad(0.1, 0.055, 0.032), move(0.28, 1.045, -0.435));
  b.add(m.leather, pad(0.52, 0.08, 0.2), move(0, 0.5, -0.8));
  b.add(m.leather, pad(0.52, 0.2, 0.05).rotateX(-0.2), move(0, 0.7, -1.0));
  const helm = move(0.28, 0.86, 0.2).multiply(new THREE.Matrix4().makeRotationX(0.85));
  b.add(m.rubber, new THREE.TorusGeometry(0.155, 0.01, 8, 36), helm);
  for (let i = 0; i < 3; i++) {
    const turn = new THREE.Matrix4().makeRotationZ(Math.PI / 2 + (i * Math.PI * 2) / 3);
    b.add(m.alloy, pad(0.075, 0.009, 0.003), helm.clone().multiply(turn).multiply(move(0.075, 0, 0)));
  }
  b.add(m.rubber, pad(0.03, 0.03, 0.012, 0.8), helm);
  b.add(m.rubber, pad(0.075, 0.022, 0.012), move(0, 1.17, 0.33));
}

/** Convex glass with vertical flutes over a silver reflector. Vary the normals
 * across each rib so reflected highlights move as the viewer orbits the car. */
function headlampGlass() {
  const point = (i: number, j: number) => {
    const t = Math.PI * (j / 12 - 0.5);
    const x = (i / 24 - 1) * Math.cos(t);
    const y = Math.sin(t);
    return v3(0.092 * x, 0.092 * y, 1.466 - 0.022 * (x * x + y * y));
  };
  return grid(49, 13, point, false, (i, j) => {
    const { x, y } = point(i, j);
    const rib = Math.sin((i * Math.PI) / 2) * Math.sin(j * Math.PI / 12);
    return v3(5.4 * x + 0.21 * rib, 5.4 * y + 0.012 * rib, 1).normalize();
  });
}

function addNose(b: Batch, m: Mats) {
  // The slat ends and the chrome moustache share one arch profile.
  const halfSpan = (t: number) => 0.461 * (1 - t ** 2.55) ** 0.43;
  const arch: P2[] = Array.from({ length: 41 }, (_, i) => {
    const angle = i * Math.PI / 40;
    const t = Math.sin(angle);
    return [Math.sign(Math.cos(angle)) * halfSpan(t), 0.405 + 0.239 * t];
  });
  const sill = dense([[-0.461, 0.405], [-0.447, 0.4], [0, 0.397], [0.447, 0.4], [0.461, 0.405]]);
  b.add(m.dark, fill(front, [...arch, ...sill.slice(1, -1)], 0.006, 6));
  b.add(m.chrome, tube(trace(front, arch, 0.014), 0.015, 0.012, false, 10));
  b.add(m.chrome, tube(trace(front, sill, 0.011), 0.008, 0.005));
  for (let i = 0; i < 8; i++) {
    const y = 0.421 + i * 0.028;
    const w = halfSpan((y - 0.405) / 0.239) - 0.007;
    b.add(m.chrome, tube(trace(front, dense([[-w, y], [w, y]]), 0.013), 0.005, 0.0033, false, 6));
  }
  const bonnetLip = arch.filter(([, y]) => y > 0.507);
  b.add(m.dark, tube(trace(front, bonnetLip.map(([x,y]): P2 => [x,y+0.022]), 0.009), 0.007, 0.005));
  // Gold and blue club medallions with contrasting enamel centres.
  ([[-0.159, m.gold, m.dark], [0.159, m.blue, m.cream]] as const).forEach(([x, mat, centre]) => {
    const at = seat(front, x, 0.522, 0.025);
    b.add(m.chrome, turned([[0.038, -0.011], [0.04, 0.002], [0.036, 0.006], [0, 0.006]], 24), at);
    b.add(mat, turned([[0.036, 0.006], [0.033, 0.01], [0, 0.011]], 24), at);
    b.add(centre, new THREE.CircleGeometry(0.021, 20).translate(0, 0, 0.012), at);
    b.add(mat, new THREE.CircleGeometry(0.01, 12).translate(0, 0, 0.013), at);
  });

  // Projecting headlamp buckets, rubber gaskets and rolled chrome bezels.
  const lamp = move(0.519, 0.662, 1.417)
    .multiply(new THREE.Matrix4().makeRotationX(-0.077))
    .multiply(new THREE.Matrix4().makeScale(1.015, 1.015, 0.90))
    .multiply(move(0, 0, -1.406));
  b.both(m.sage, turned([[0.13, 1.24], [0.131, 1.316], [0.125, 1.357], [0.115, 1.393], [0.11, 1.407]], 40), lamp);
  b.both(m.rubber, turned([[0.113, 1.394], [0.113, 1.411], [0.089, 1.416]], 40), lamp);
  b.both(m.chrome, turned([[0.111, 1.406], [0.114, 1.416], [0.109, 1.437], [0.101, 1.445], [0.095, 1.446], [0.09, 1.438]], 40), lamp);
  b.both(m.dark, turned([[0.096, 1.444], [0.091, 1.446], [0.086, 1.441]], 40), lamp);
  // The concave reflector and bulb sit behind the fluted lens.
  const bowl = turned([[0.091, 1.442], [0.072, 1.425], [0.05, 1.416], [0.021, 1.411], [0, 1.41]], 64);
  // Alternating facets scatter the horizon reflection around the bulb.
  const normals = bowl.getAttribute("normal");
  for (let i = 0; i < normals.count; i++) {
    const n = new THREE.Vector3().fromBufferAttribute(normals, i);
    const angle = Math.floor(i / 5) * Math.PI / 32;
    const facet = Math.cos(angle * 32) * 0.082;
    n.x += Math.cos(angle) * facet;
    n.y += Math.sin(angle) * facet;
    n.normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
  }
  b.both(m.chrome, bowl, lamp);
  b.both(m.alloy, turned([[0.02, 1.412], [0.018, 1.439], [0.012, 1.447], [0, 1.45]], 20), lamp);
  b.both(m.lens, headlampGlass(), lamp);
  const blink = seat(front, 0.551, 0.463);
  b.both(m.rubber, turned([[0.04, -0.01], [0.04, 0.008], [0, 0.009]], 24), blink);
  b.both(m.chrome, turned([[0.038, 0.004], [0.038, 0.015], [0.029, 0.02], [0, 0.017]], 24), blink);
  b.both(m.amber, turned([[0.03, 0.016], [0.029, 0.027], [0.018, 0.036], [0, 0.038]], 24), blink);

  const lip = brow(0.392, 1);
  const seam = (surface: Surf, path: P2[]) =>
    b.both(m.seam, tube(trace(surface, dense(path, 0.018), 0.003), 0.0024, 0.0029, false, 6));
  seam(bonnet, [[0.464, -0.62], [0.432, -0.88], [0.401, -1.1], [lip.x, -lip.z]]);
  seam(brow, [[0.392, 1], [0.376, 0.7], [0.36, 0.4], [0.349, 0]]);
  seam(front, [[0.349, brow(0.349, 0).y], [0.343, 0.59]]);
  const emblem = seat(brow, 0, 0.42, 0.003);
  b.add(m.chrome, pad(0.039, 0.019, 0.006, 0.7), emblem);
  b.add(m.blue, pad(0.028, 0.012, 0.004, 0.7).translate(0, 0, 0.005), emblem);

  // Recessed lower apron and bumper mounts visible through the gap under the blade.
  b.add(m.dark, pad(0.505, 0.04, 0.064), move(0, 0.232, 1.277));
  b.both(m.rubber, pad(0.035, 0.016, 0.076), move(0.352, 0.339, 1.382));
  // Blank plate angled back beneath the bumper.
  const plate = move(0, 0.25, 1.45).multiply(new THREE.Matrix4().makeRotationX(0.46));
  b.add(m.rubber, new THREE.BoxGeometry(0.27, 0.033, 0.05), move(0, 0.316, 1.444));
  b.add(m.rubber, new THREE.BoxGeometry(0.37, 0.14, 0.012), plate);
  b.add(m.cream, new THREE.BoxGeometry(0.358, 0.128, 0.004).translate(0, 0, 0.007), plate);
  b.both(m.chrome, new THREE.CircleGeometry(0.005, 10).translate(0.137, 0.042, 0.01), plate);
}

function addTail(b: Batch, m: Mats) {
  b.add(m.seam, tube(trace(rear, rounded(-0.41, 0.41, 0.45, 0.775, 0.07, 0.07)), 0.0025, 0.004, true, 6));
  b.add(m.chrome, pad(0.085, 0.011, 0.014), seat(rear, 0, 0.715, 0.014));
  b.add(m.chrome, pad(0.055, 0.018, 0.022), seat(rear, 0, 0.665, 0.012));
  b.add(m.rubber, pad(0.175, 0.062, 0.008, 0.25), seat(rear, 0, 0.535, 0.006));
  b.add(m.cream, pad(0.166, 0.054, 0.008, 0.25), seat(rear, 0, 0.535, 0.011)); // intentionally blank plate
  // Amber-over-red lamps, chrome framed.
  const lamp = (y: number, off: number) => seat(rear, -0.585, y, off);
  b.both(m.chrome, pad(0.043, 0.09, 0.022, 0.35), lamp(0.575, 0.004));
  b.both(m.red, pad(0.034, 0.05, 0.03, 0.4), lamp(0.545, 0.01));
  b.both(m.amber, pad(0.034, 0.028, 0.03, 0.4), lamp(0.628, 0.01));
  const pipe: Line = { p: [v3(0.2, 0.2, -1.1), v3(0.2, 0.2, -1.47)], n: [v3(1, 0, 0), v3(1, 0, 0)] };
  b.add(m.chrome, tube(pipe, 0.02, 0.02, false, 14));
  b.add(m.dark, new THREE.CircleGeometry(0.015, 14).rotateY(Math.PI), move(0.2, 0.2, -1.471));
}

function addTrim(b: Batch, m: Mats) {
  // Slim wrap-around bumpers; short overhangs keep the wheels near the corners.
  [front, rear].forEach((s) => {
    const y = s === front ? 0.351 : 0.335;
    const bar: Line = { p: [], n: [] };
    for (let i = 0; i <= 36; i++) {
      const t = Math.sin(lerp(-1.27, 1.27, i / 36));
      const n = normalAt(s, HALF_W * t, y);
      const reach = s === front ? 0.084 : 0.09;
      bar.n.push(n);
      const point = s(HALF_W * t, y).addScaledVector(n, (s === front ? 0.082 : 0.06) - reach * Math.pow(Math.abs(t), 6));
      point.y = y;
      bar.p.push(point);
    }
    const height = s === front ? 0.021 : 0.029;
    b.add(m.chrome, tube(bar, 0.025, height, false, 14));
    b.add(m.chrome, tube({ n: bar.n, p: bar.p.map((p, i) => p.clone().addScaledVector(bar.n[i], 0.004).setY(p.y - height + 0.008)) }, 0.018, 0.012, false, 8));
  });

  // Doors, exposed body flanges, wheel-arch lips and inner wells.
  const door: P2[] = [[-0.563, 0.838], [-0.568, 0.4], [-0.556, 0.323], [-0.532, 0.293], [-0.502, 0.28], [-0.469, 0.277], [0.235, 0.277], [0.272, 0.284], [0.3, 0.306], [0.315, 0.334], [0.319, 0.394], [0.319, 0.833]];
  b.both(m.seam, tube(trace(flank, dense(door)), 0.0032, 0.004, false, 6));
  // External welded flanges continue the rake of both pillars down to the arches.
  for (const path of [
    [[-0.598, 0.823], [-0.646, 0.752], [-0.729, 0.627], [-0.817, 0.493]],
    [[1.158, 0.837], [1.201, 0.751], [1.276, 0.611], [1.315, 0.46], [1.34, 0.376]],
  ] as P2[][]) {
    b.both(m.seam, tube(trace(flank, dense(path)), 0.008, 0.006, false, 8));
    b.both(m.sage, tube(trace(flank, dense(path), 0.006), 0.006, 0.008, false, 8));
  }
  // Rolled sill and a narrow highlight at the fold below the side windows.
  b.both(m.sage, tube(trace(flank, dense([[-0.62, 0.819], [1.155, 0.819]]), 0.002), 0.004, 0.004));
  b.both(m.sage, tube(trace(flank, dense([[-0.7, 0.236], [0.73, 0.236]])), 0.007, 0.009, false, 6));
  b.both(m.dark, pad(0.023, 0.018, 0.731), move(0.617, 0.218, 0));
  b.add(m.dark, pad(0.56, 0.043, 1.34), move(0, 0.224, 0));
  AXLES.forEach((zc) => {
    const lip: P2[] = Array.from({ length: 29 }, (_, i) => {
      const t = (i / 28) * Math.PI;
      return [-(zc + ARCH * Math.cos(t)), AXLE_Y + ARCH * Math.sin(t)];
    });
    b.both(m.sage, tube(trace(flank, lip), 0.011, 0.009));
    b.both(m.dark, new THREE.CylinderGeometry(ARCH, ARCH, 0.245, 32, 1, true, 0, Math.PI).rotateZ(Math.PI / 2), move(0.55, AXLE_Y, zc));
    b.both(m.dark, new THREE.CircleGeometry(ARCH, 40, 0, Math.PI).rotateY(Math.PI / 2), move(0.447, AXLE_Y, zc));
  });

  b.both(m.dark, pad(0.049, 0.016, 0.003, 0.84), seat(flank, 0.213, 0.785, 0.001));
  b.both(m.chrome, pad(0.058, 0.01, 0.009), seat(flank, 0.213, 0.785, 0.022));
  b.both(m.chrome, pad(0.014, 0.014, 0.014, 0.8), seat(flank, 0.258, 0.785, 0.008));
  b.both(m.chrome, turned([[0.012, 0], [0.012, 0.004], [0, 0.005]], 16), seat(flank, 0.257, 0.738));
  const repeater = seat(flank, -1.133, 0.663, 0.002);
  b.both(m.chrome, turned([[0.023, -0.005], [0.023, 0.006], [0, 0.007]], 16), repeater);
  b.both(m.amber, turned([[0.02, 0.006], [0.018, 0.014], [0, 0.018]], 16), repeater);

  // Chrome door mirrors.
  const stalk: Line = { p: [v3(0.645, 0.826, 0.512), v3(0.69, 0.882, 0.512), v3(0.735, 0.91, 0.51)], n: [v3(0, 0, 1), v3(0, 0, 1), v3(0, 0, 1)] };
  b.both(m.chrome, tube(stalk, 0.007, 0.007));
  const shell = turned([[0.052, -0.008], [0.053, 0], [0.046, 0.022], [0.028, 0.036], [0, 0.041]], 28).scale(1.18, 0.9, 1);
  b.both(m.chrome, shell, move(0.755, 0.911, 0.505));
  b.both(m.alloy, new THREE.CircleGeometry(0.05, 28).rotateY(Math.PI).scale(1.18, 0.9, 1), move(0.755, 0.911, 0.498));
}

export function makeMini(): THREE.Group {
  const sky = { value: 1 };
  const m = makeMaterials(sky);
  const car = new THREE.Group();
  car.name = "austin-mini";

  const b = new Batch();
  b.add(m.sage, bodyShell());
  addCabin(b, m);
  addNose(b, m);
  addTail(b, m);
  addTrim(b, m);
  b.into(car);

  const wheel = makeWheel(m);
  const wheels = AXLES.flatMap((z) => [1, -1].map((side) => {
    const hub = new THREE.Group();
    hub.add(wheel.clone());
    hub.position.set(side * 0.605, AXLE_Y, z);
    hub.rotation.y = side > 0 ? 0 : Math.PI;
    car.add(hub);
    return hub;
  }));
  car.userData = { sky, wheels };
  return car;
}
