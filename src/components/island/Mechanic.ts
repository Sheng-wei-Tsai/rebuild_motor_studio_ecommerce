import * as THREE from "three";
import { assemble, ball, Kit, rbox, skin, tube, type Station, type Vec } from "./Scooter";

/**
 * Articulated workshop mechanic for the Phase 11 island.
 *
 * The skeleton is flat: every bone is a direct child of root and is posed in
 * root space each frame. Footsteps are planned in shop space, and two-bone IK
 * then solves the legs, so a planted foot never slides.
 *
 * Model frame: faces +Z, own left side is +X, ground at y = 0, metres.
 *
 * 12 s loop: tool bench (x -1.7) -> walk -> work on the scooter (x 0.35)
 * -> walk back to the tool bench.
 */

const LOOP = 12;
const BENCH_X = -1.7;
const WORK_X = 0.35;
const LANE_Z = 1.3;
const HALF_PI = Math.PI / 2;

const TURN_OUT = 1.4;
const WALK_OUT = 2.3;
const TURN_IN = 4.9;
const WORK_START = 5.45;
const WORK_END = 8.85;
const WALK_BACK = 9.4;
const STEP_TIME = 0.52;
const STEPS = 5;

const THIGH = 0.41;
const SHIN = 0.39;
const ANKLE = 0.07;
const UPPER_ARM = 0.27;
const FOREARM = 0.3; // elbow to the centre of the fist
const STANCE = 0.105;
const BALL_OF_FOOT = 0.13;
const HEEL = 0.08;
const WRENCH_REACH = 0.17; // fist to the centre of the open jaw

// ---------------------------------------------------------------------------
// Small maths helpers
// ---------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Minimum with a rounded corner, so the hips never change speed abruptly. */
const softMin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};

// ---------------------------------------------------------------------------
// Motion plan
// ---------------------------------------------------------------------------

interface Step {
  start: number;
  end: number;
  x: number;
  yaw: number;
  /** 1 for a full stride, smaller for a shuffle while turning. */
  size: number;
}

interface FootPose {
  x: number;
  z: number;
  yaw: number;
  lift: number;
  pitch: number;
}

const LEFT = 0;
const RIGHT = 1;

function planSteps(): readonly [Step[], Step[]] {
  const feet: [Step[], Step[]] = [[], []];
  const turn = (start: number, duration: number, x: number, moves: readonly (readonly [number, number])[]): void => {
    const each = duration / moves.length;
    moves.forEach(([foot, yaw], i) => {
      feet[foot].push({ start: start + i * each, end: start + (i + 1) * each, x, yaw, size: 0.4 });
    });
  };
  const walk = (start: number, from: number, to: number, yaw: number): void => {
    for (let i = 0; i < STEPS; i++) {
      feet[i % 2 === 0 ? RIGHT : LEFT].push({
        start: start + i * STEP_TIME,
        end: start + (i + 1) * STEP_TIME,
        x: lerp(from, to, Math.min(i + 1, STEPS - 1) / (STEPS - 1)),
        yaw,
        size: 1,
      });
    }
  };
  turn(TURN_OUT, WALK_OUT - TURN_OUT, BENCH_X, [[LEFT, 0], [RIGHT, HALF_PI], [LEFT, HALF_PI]]);
  walk(WALK_OUT, BENCH_X, WORK_X, HALF_PI);
  turn(TURN_IN, WORK_START - TURN_IN, WORK_X, [[LEFT, 0], [RIGHT, 0]]);
  turn(WORK_END, WALK_BACK - WORK_END, WORK_X, [[RIGHT, -HALF_PI], [LEFT, -HALF_PI]]);
  walk(WALK_BACK, WORK_X, BENCH_X, -HALF_PI);
  return feet;
}

/** Fraction of a walk covered; the body stays midway between the two feet. */
function walkProgress(time: number): number {
  const u = clamp(time / STEP_TIME, 0, STEPS);
  const strides = STEPS - 1;
  if (u < 1) return (0.5 * u * u) / strides;
  if (u > strides) return (strides - 0.5 * (STEPS - u) ** 2) / strides;
  return (u - 0.5) / strides;
}

const wrap = (t: number): number => ((t % LOOP) + LOOP) % LOOP;

function bodyX(c: number): number {
  return c < TURN_IN
    ? lerp(BENCH_X, WORK_X, walkProgress(c - WALK_OUT))
    : lerp(WORK_X, BENCH_X, walkProgress(c - WALK_BACK));
}

function bodyYaw(c: number): number {
  if (c < TURN_IN) return lerp(-HALF_PI, HALF_PI, ease(TURN_OUT, WALK_OUT, c));
  if (c < WORK_END) return lerp(HALF_PI, 0, ease(TURN_IN, WORK_START, c));
  return lerp(0, -HALF_PI, ease(WORK_END, WALK_BACK, c));
}

function footPose(steps: readonly Step[], side: number, c: number, out: FootPose): void {
  const last = steps[steps.length - 1];
  let x = last.x;
  let yaw = last.yaw;
  let lift = 0;
  let pitch = 0;

  for (const step of steps) {
    const margin = (step.end - step.start) * 0.06;
    const from = step.start + margin;
    const to = step.end - margin;
    if (c >= from) {
      const u = clamp((c - from) / (to - from), 0, 1);
      const e = u * u * (3 - 2 * u);
      x = lerp(x, step.x, e);
      yaw = lerp(yaw, step.yaw, e);
      if (u < 1) lift = Math.sin(Math.PI * u) ** 1.5 * lerp(0.03, 0.08, step.size);
    }
    // Heel peels off before the swing; the foot lands heel first, then rolls flat.
    for (const time of [c, c + LOOP]) {
      const before = 0.28;
      const after = 0.13;
      if (time <= from - before || time >= to + after) continue;
      if (time < from) pitch += 0.55 * step.size * ease(from - before, from, time);
      else if (time <= to) pitch += lerp(0.55, -0.27, ease(from, to, time)) * step.size;
      else pitch -= 0.27 * step.size * (1 - ease(to, to + after, time));
    }
  }

  out.x = x + side * STANCE * Math.cos(yaw);
  out.z = LANE_Z - side * STANCE * Math.sin(yaw);
  out.yaw = yaw;
  out.lift = lift;
  out.pitch = pitch;
}

// ---------------------------------------------------------------------------
// Bone posing
// ---------------------------------------------------------------------------

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _hinge = new THREE.Vector3();
const _elbow = new THREE.Vector3();
const _basis = new THREE.Matrix4();

/** Places a bone at `from`, its -Y axis running to `to`, bending about `hinge`. */
function aim(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, hinge: THREE.Vector3): void {
  _y.subVectors(from, to).normalize();
  _z.crossVectors(hinge, _y).normalize();
  _x.crossVectors(_y, _z);
  bone.quaternion.setFromRotationMatrix(_basis.makeBasis(_x, _y, _z));
  bone.position.copy(from);
}

/** Two-bone IK. `flip` keeps the front of an arm forward although it bends back. */
function solveLimb(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  origin: THREE.Vector3,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  a: number,
  b: number,
  flip: 1 | -1,
  end: THREE.Vector3,
): void {
  _dir.subVectors(target, origin);
  const length = Math.max(_dir.length(), 1e-4);
  _dir.divideScalar(length);
  const reach = clamp(length, Math.abs(a - b) + 0.05, a + b - 0.002);
  const cos = clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1);
  _bend.copy(pole).addScaledVector(_dir, -pole.dot(_dir)).normalize();
  _elbow
    .copy(origin)
    .addScaledVector(_dir, a * cos)
    .addScaledVector(_bend, a * Math.sqrt(1 - cos * cos));
  end.copy(origin).addScaledVector(_dir, reach);
  _hinge.crossVectors(_bend, _dir).multiplyScalar(flip);
  aim(upper, origin, _elbow, _hinge);
  aim(lower, _elbow, end, _hinge);
}

// ---------------------------------------------------------------------------
// Sculpting
// ---------------------------------------------------------------------------

type Cloth =
  | "skin"
  | "lip"
  | "hair"
  | "eye"
  | "shirt"
  | "red"
  | "white"
  | "pants"
  | "patch"
  | "leather"
  | "boot"
  | "sole"
  | "steel";

let materials: Record<Cloth, THREE.Material> | undefined;

function wardrobe(): Record<Cloth, THREE.Material> {
  const matte = (color: number, roughness: number, metalness = 0): THREE.Material =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  materials ??= {
    skin: matte(0xd9a27c, 0.62),
    lip: matte(0xa8624f, 0.65),
    hair: matte(0x14120f, 0.42),
    eye: matte(0x120d0b, 0.18),
    shirt: matte(0x1d1f24, 0.78),
    red: matte(0xcf1b2e, 0.5),
    white: matte(0xf4f1ea, 0.55),
    pants: matte(0x3d434b, 0.86),
    patch: matte(0x2b3037, 0.9),
    leather: matte(0x5b3a24, 0.6),
    boot: matte(0x4a3222, 0.55),
    sole: matte(0x15151a, 0.9),
    steel: matte(0xd5dbe2, 0.24, 0.7),
  };
  return materials;
}

type Placed = readonly [Cloth, THREE.BufferGeometry];

/** The shop's hexagonal shield with a red band and HFD, one unit in radius. */
function shield(): Placed[] {
  const hexagon = (r: number, depth: number): THREE.BufferGeometry => {
    const shape = new THREE.Shape(
      [[0, 1], [-0.88, 0.5], [-0.88, -0.5], [0, -1], [0.88, -0.5], [0.88, 0.5]].map(
        ([x, y]) => new THREE.Vector2(x * r, y * r),
      ),
    );
    return new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 2,
    });
  };
  const parts: Placed[] = [
    ["red", hexagon(1, 0.16)],
    ["white", hexagon(0.82, 0.21)],
    ["red", rbox(1.28, 0.17, 0.08, 0.02).translate(0, 0.36, 0.24)],
  ];
  const strokes: readonly (readonly [number, number, number, number])[] = [
    // H
    [-0.59, 0, 0.1, 0.5],
    [-0.33, 0, 0.1, 0.5],
    [-0.46, 0, 0.2, 0.09],
    // F
    [-0.11, 0, 0.1, 0.5],
    [0.02, 0.205, 0.26, 0.09],
    [-0.01, 0.01, 0.2, 0.085],
    // D
    [0.31, 0, 0.1, 0.5],
    [0.41, 0.205, 0.2, 0.09],
    [0.41, -0.205, 0.2, 0.09],
    [0.54, 0, 0.1, 0.36],
  ];
  for (const [x, y, w, h] of strokes) {
    parts.push(["shirt", rbox(w, h, 0.08, 0.02).translate(x, y - 0.1, 0.25)]);
  }
  return parts;
}

function pinShield(kit: Kit<Cloth>, at: Vec, turn: Vec, size: number): void {
  for (const [key, geometry] of shield()) kit.add(key, geometry, at, turn, size);
}

function sculptPelvis(): Kit<Cloth> {
  const kit = new Kit<Cloth>()
    .add("pants", skin("y", [
      [-0.125, 0, -0.004, 0.05, 0.05, 2.2],
      [-0.1, 0, -0.004, 0.115, 0.09, 2.4],
      [-0.04, 0, -0.006, 0.158, 0.116, 2.5],
      [0.03, 0, -0.004, 0.16, 0.118, 2.5],
      [0.085, 0, 0, 0.15, 0.11, 2.4],
      [0.115, 0, 0, 0.14, 0.1, 2.4],
    ], 26))
    .add("leather", skin("y", [
      [0.066, 0, 0, 0.14, 0.1, 2.4],
      [0.07, 0, 0, 0.157, 0.117, 2.4],
      [0.1, 0, 0, 0.155, 0.115, 2.4],
      [0.104, 0, 0, 0.14, 0.1, 2.4],
    ], 28))
    .add("steel", rbox(0.046, 0.036, 0.01, 0.005), [0, 0.085, 0.117])
    .add("leather", rbox(0.028, 0.018, 0.012, 0.004), [0, 0.085, 0.119])
    // Tool pouch with screwdriver and spanner on the left hip.
    .add("leather", rbox(0.042, 0.11, 0.092, 0.014, 2), [0.172, 0.022, -0.012], [0, 0, 0.08])
    .add("red", new THREE.CapsuleGeometry(0.0095, 0.04, 4, 10), [0.17, 0.105, 0.01])
    .add("steel", rbox(0.007, 0.08, 0.016, 0.003), [0.172, 0.09, -0.032])
    // Shop rag hanging from the back pocket.
    .add("red", rbox(0.075, 0.15, 0.014, 0.006, 2), [-0.082, -0.02, -0.126], [0.07, 0.15, 0.06])
    .add("red", rbox(0.05, 0.13, 0.012, 0.005, 2), [-0.07, -0.035, -0.135], [0.09, 0.1, -0.1]);
  for (const x of [-0.105, -0.055, 0.055, 0.105]) {
    kit.add("pants", rbox(0.013, 0.045, 0.01, 0.004), [x, 0.085, 0.119 * (1 - (Math.abs(x) / 0.157) ** 2.4) ** (1 / 2.4)]);
  }
  return kit;
}

function sculptChest(): Kit<Cloth> {
  const torso: readonly Station[] = [
    [-0.055, 0, 0, 0.13, 0.092, 2.4],
    [-0.045, 0, 0, 0.152, 0.112, 2.4],
    [0.01, 0, 0.002, 0.153, 0.113, 2.4],
    [0.13, 0, 0.004, 0.17, 0.122, 2.4],
    [0.26, 0, 0.005, 0.19, 0.128, 2.4],
    [0.345, 0, 0.002, 0.196, 0.12, 2.4],
    [0.41, 0, -0.004, 0.168, 0.1, 2.3],
    [0.45, 0, -0.008, 0.108, 0.078, 2.2],
    [0.478, 0, -0.008, 0.068, 0.064, 2],
  ];
  /** Point on the shirt surface at height row `i`; front is 1, back is -1. */
  const onShirt = (i: number, x: number, front: 1 | -1): Vec => {
    const [y, , cz, hx, hz, e] = torso[i];
    return [x, y, cz + front * hz * (1 - Math.min(0.98, Math.abs(x) / hx) ** e) ** (1 / e)];
  };

  const kit = new Kit<Cloth>()
    .add("shirt", skin("y", torso, 30))
    // Red placket and yoke piping.
    .add("red", tube([1, 2, 3, 4, 5, 6, 7].map((i) => onShirt(i, 0, 1)), 0.0058, 34))
    .add("red", tube([-0.165, -0.11, -0.055, 0, 0.055, 0.11, 0.165].map((x) => onShirt(5, x, 1)), 0.0046, 34))
    .add("red", tube([-0.165, -0.11, -0.055, 0, 0.055, 0.11, 0.165].map((x) => onShirt(5, x, -1)), 0.0046, 34))
    // Collar band and open lapels.
    .add("red", new THREE.TorusGeometry(0.062, 0.009, 8, 30), [0, 0.474, -0.006], [HALF_PI + 0.12, 0, 0])
    .add("shirt", rbox(0.062, 0.042, 0.014, 0.006, 2), [0.036, 0.452, 0.062], [-0.55, 0.35, -0.62])
    .add("shirt", rbox(0.062, 0.042, 0.014, 0.006, 2), [-0.036, 0.452, 0.062], [-0.55, -0.35, 0.62])
    // Chest pocket with a pen, opposite the shield.
    .add("shirt", rbox(0.074, 0.078, 0.014, 0.006, 2), [-0.092, 0.255, 0.118], [0, -0.27, 0])
    .add("red", rbox(0.076, 0.009, 0.017, 0.004), [-0.092, 0.292, 0.118], [0, -0.27, 0])
    .add("steel", new THREE.CapsuleGeometry(0.0042, 0.034, 3, 8), [-0.108, 0.305, 0.117]);
  for (const i of [2, 3, 4]) {
    const [x, y, z] = onShirt(i, 0, 1);
    kit.add("white", ball(1, 10, 6), [x + 0.015, y + 0.03, z + 0.001], [0, 0, 0], [0.0065, 0.0065, 0.004]);
  }
  pinShield(kit, [0.092, 0.268, 0.114], [0, 0.27, 0], 0.044);
  pinShield(kit, [0, 0.235, -0.104], [0, Math.PI, 0], 0.1);
  return kit;
}

function sculptHead(): Kit<Cloth> {
  const kit = new Kit<Cloth>()
    .add("skin", skin("y", [
      [-0.045, 0, -0.008, 0.05, 0.05, 2],
      [0.02, 0, -0.004, 0.05, 0.051, 2],
      [0.07, 0, 0.004, 0.052, 0.056, 2],
      [0.1, 0, 0.006, 0.04, 0.045, 2],
    ], 20))
    .add("skin", skin("y", [
      [0.02, 0, 0.042, 0.014, 0.014, 2],
      [0.03, 0, 0.036, 0.042, 0.044, 2.1],
      [0.06, 0, 0.022, 0.066, 0.076, 2.2],
      [0.1, 0, 0.012, 0.08, 0.092, 2.2],
      [0.14, 0, 0.006, 0.086, 0.099, 2.2],
      [0.18, 0, 0, 0.086, 0.1, 2.2],
      [0.215, 0, -0.002, 0.074, 0.088, 2.1],
      [0.24, 0, -0.004, 0.044, 0.054, 2],
      [0.247, 0, -0.004, 0.014, 0.018, 2],
    ], 30))
    // Nose, mouth.
    .add("skin", ball(1, 14, 10), [0, 0.113, 0.106], [0.2, 0, 0], [0.0155, 0.0135, 0.0145])
    .add("skin", ball(1, 12, 8), [0, 0.13, 0.1025], [-0.16, 0, 0], [0.009, 0.026, 0.0095])
    .add("lip", tube([[-0.022, 0.0785, 0.095], [-0.01, 0.0745, 0.1005], [0, 0.0735, 0.102], [0.01, 0.0745, 0.1005], [0.022, 0.0785, 0.095]], 0.003, 16))
    // Black crop: a soft cap with layered tufts swept to one side.
    .add("hair", skin("y", [
      [0.062, 0, -0.058, 0.038, 0.022, 2],
      [0.085, 0, -0.05, 0.074, 0.05, 2.1],
      [0.125, 0, -0.038, 0.09, 0.07, 2.2],
      [0.165, 0, -0.026, 0.0955, 0.084, 2.2],
      [0.2, 0, -0.013, 0.096, 0.097, 2.2],
      [0.228, 0, -0.005, 0.088, 0.1, 2.2],
      [0.252, 0, -0.004, 0.066, 0.078, 2.1],
      [0.266, 0, -0.004, 0.034, 0.042, 2],
      [0.271, 0, -0.004, 0.01, 0.014, 2],
    ], 28));

  for (const s of [-1, 1]) {
    kit
      .add("skin", ball(1, 12, 10), [s * 0.09, 0.128, 0.004], [0, s * 0.35, s * -0.1], [0.0125, 0.027, 0.019])
      .add("eye", ball(1, 12, 10), [s * 0.0335, 0.142, 0.0985], [0, s * 0.3, 0], [0.0088, 0.0122, 0.0055])
      .add("white", ball(0.0026, 6, 5), [s * 0.0335 + 0.003, 0.1465, 0.1035])
      .add("hair", rbox(0.034, 0.0082, 0.009, 0.004, 2), [s * 0.0345, 0.1665, 0.0985], [0, s * 0.33, s * -0.1])
      // Sideburns.
      .add("hair", rbox(0.012, 0.046, 0.024, 0.005, 2), [s * 0.0835, 0.146, 0.026], [0, 0, s * 0.03]);
  }

  const tuft = ball(1, 9, 7);
  const rows: readonly (readonly [number, number, number, number, number, number])[] = [
    // z, height, tufts, spacing, lean, length
    [0.081, 0.222, 7, 0.0225, 0.75, 0.034],
    [0.05, 0.25, 6, 0.025, 0.25, 0.04],
    [0.012, 0.264, 6, 0.025, 0, 0.042],
    [-0.03, 0.259, 6, 0.026, -0.35, 0.042],
    [-0.066, 0.234, 6, 0.026, -0.8, 0.04],
  ];
  rows.forEach(([z, y, count, gap, lean, length], row) => {
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * gap;
      const vary = Math.sin(row * 12.7 + i * 4.1);
      const fall = (x / 0.09) ** 2;
      kit.add(
        "hair",
        tuft,
        [x, y - fall * 0.034 + vary * 0.003, z - fall * Math.sign(z) * 0.02],
        [lean + vary * 0.14, 0.42 + vary * 0.2, -x * 7],
        [0.0145, 0.0125 + vary * 0.002, length],
      );
    }
  });
  return kit;
}

function sculptUpperArm(side: number): Kit<Cloth> {
  return new Kit<Cloth>()
    .add("shirt", skin("y", [
      [0.058, side * -0.012, 0, 0.018, 0.022, 2],
      [0.045, side * -0.008, 0, 0.046, 0.052, 2],
      [0, 0, 0, 0.064, 0.071, 2.1],
      [-0.08, 0, 0, 0.06, 0.066, 2.1],
      [-0.158, 0, 0, 0.062, 0.067, 2.1],
      [-0.176, 0, 0, 0.055, 0.06, 2],
    ], 22))
    .add("red", new THREE.TorusGeometry(0.0605, 0.0068, 8, 28), [0, -0.163, 0], [HALF_PI, 0, 0], [1, 1.08, 1])
    .add("skin", skin("y", [
      [-0.13, 0, 0, 0.04, 0.043, 2],
      [-0.2, 0, 0, 0.042, 0.046, 2],
      [-0.27, 0, 0, 0.0385, 0.041, 2],
      [-0.298, 0, 0, 0.022, 0.024, 2],
    ], 18));
}

function sculptForearm(side: number): Kit<Cloth> {
  const palm = -side; // the palm faces the body
  const kit = new Kit<Cloth>()
    .add("skin", skin("y", [
      [0.034, 0, 0, 0.02, 0.022, 2],
      [0.018, 0, 0, 0.037, 0.039, 2],
      [-0.06, 0, 0.002, 0.042, 0.045, 2.1],
      [-0.15, 0, 0.002, 0.034, 0.038, 2.1],
      [-0.222, 0, 0, 0.0245, 0.03, 2.1],
      [-0.255, 0, 0, 0.025, 0.033, 2.1],
      [-0.275, 0, 0, 0.018, 0.026, 2],
    ], 18))
    .add("skin", rbox(0.046, 0.072, 0.082, 0.02, 2), [side * 0.006, -0.292, 0]);
  const finger = new THREE.CapsuleGeometry(0.0108, 0.03, 4, 8);
  for (let i = 0; i < 4; i++) {
    const z = 0.0305 - i * 0.0203;
    const drop = i === 3 ? 0.005 : i === 1 ? -0.003 : 0;
    kit
      .add("skin", finger, [palm * 0.003, -0.327 + drop, z], [0, 0, HALF_PI])
      .add("skin", finger, [palm * 0.0275, -0.308 + drop, z], [0, 0, palm * 0.12]);
  }
  kit.add("skin", new THREE.CapsuleGeometry(0.0122, 0.036, 4, 8), [palm * 0.028, -0.279, 0.034], [0.75, 0, palm * 0.35]);
  if (side > 0) {
    // Watch on the left wrist.
    kit
      .add("sole", new THREE.TorusGeometry(0.029, 0.0072, 8, 24), [0, -0.222, 0], [HALF_PI, 0, 0], [0.9, 1.08, 1.5])
      .add("steel", new THREE.CylinderGeometry(0.0165, 0.0175, 0.01, 20), [side * 0.031, -0.222, 0], [0, 0, HALF_PI]);
  }
  return kit;
}

function sculptThigh(side: number): Kit<Cloth> {
  return new Kit<Cloth>()
    .add("pants", skin("y", [
      [0.07, 0, -0.004, 0.04, 0.05, 2],
      [0.04, 0, -0.004, 0.074, 0.088, 2.1],
      [-0.05, 0, -0.002, 0.085, 0.098, 2.2],
      [-0.2, 0, 0, 0.077, 0.088, 2.2],
      [-0.34, 0, 0.002, 0.066, 0.073, 2.2],
      [-0.41, 0, 0.002, 0.062, 0.067, 2.1],
      [-0.455, 0, 0, 0.036, 0.04, 2],
    ], 24))
    .add("patch", rbox(0.022, 0.125, 0.098, 0.009, 2), [side * 0.076, -0.23, -0.004], [0, 0, side * 0.06])
    .add("pants", rbox(0.026, 0.036, 0.104, 0.009, 2), [side * 0.079, -0.178, -0.004], [0, 0, side * 0.06]);
}

function sculptShin(): Kit<Cloth> {
  return new Kit<Cloth>()
    .add("pants", skin("y", [
      [0.046, 0, 0.002, 0.034, 0.036, 2],
      [0.02, 0, 0.002, 0.061, 0.066, 2.1],
      [-0.08, 0, -0.006, 0.062, 0.07, 2.2],
      [-0.2, 0, -0.004, 0.057, 0.063, 2.2],
      [-0.3, 0, 0, 0.058, 0.064, 2.2],
      [-0.336, 0, 0.002, 0.062, 0.069, 2.2],
      [-0.35, 0, 0.002, 0.054, 0.06, 2.1],
    ], 22))
    .add("patch", rbox(0.088, 0.125, 0.03, 0.014, 2), [0, -0.03, 0.053], [0.05, 0, 0])
    // Turn-up at the hem.
    .add("patch", new THREE.TorusGeometry(0.0595, 0.0075, 8, 26), [0, -0.327, 0.002], [HALF_PI, 0, 0], [1, 1.1, 1.3]);
}

function sculptBoot(): Kit<Cloth> {
  const kit = new Kit<Cloth>()
    .add("boot", skin("y", [
      [0.115, 0, -0.002, 0.04, 0.045, 2],
      [0.1, 0, -0.002, 0.049, 0.055, 2.1],
      [0.03, 0, 0, 0.046, 0.054, 2.1],
      [-0.03, 0, 0.004, 0.044, 0.06, 2.1],
    ], 20))
    .add("boot", skin("z", [
      [-0.088, 0, -0.022, 0.024, 0.018, 2],
      [-0.077, 0, -0.016, 0.042, 0.038, 2.3],
      [-0.02, 0, -0.008, 0.047, 0.046, 2.4],
      [0.05, 0, -0.016, 0.049, 0.04, 2.4],
      [0.12, 0, -0.026, 0.054, 0.032, 2.4],
      [0.165, 0, -0.031, 0.046, 0.026, 2.3],
      [0.186, 0, -0.036, 0.022, 0.014, 2],
    ], 22))
    .add("sole", skin("z", [
      [-0.095, 0, -0.058, 0.03, 0.008, 3],
      [-0.082, 0, -0.058, 0.047, 0.012, 4],
      [0.0, 0, -0.058, 0.047, 0.012, 4],
      [0.11, 0, -0.058, 0.059, 0.012, 4],
      [0.17, 0, -0.058, 0.049, 0.012, 4],
      [0.194, 0, -0.057, 0.024, 0.008, 3],
    ], 24))
    .add("red", rbox(0.018, 0.04, 0.01, 0.004), [0, 0.098, -0.056]);
  for (let i = 0; i < 4; i++) {
    kit.add("white", rbox(0.046, 0.0065, 0.009, 0.003), [0, 0.066 - i * 0.021, 0.0535 + i * i * 0.0036], [-0.25 - i * 0.17, 0, 0]);
  }
  return kit;
}

/** Combination spanner: fist at the origin, open jaw centred at WRENCH_REACH. */
function sculptWrench(): Kit<Cloth> {
  const bevel = { bevelEnabled: true, bevelSize: 0.0018, bevelThickness: 0.0018, bevelSegments: 2 };
  const jaw = new THREE.Shape();
  const gape = 0.66;
  jaw.absarc(0, 0, 0.034, HALF_PI + gape, HALF_PI - gape + Math.PI * 2, false);
  jaw.lineTo(0.0135, 0.004);
  jaw.lineTo(0.007, -0.006);
  jaw.lineTo(-0.007, -0.006);
  jaw.lineTo(-0.0135, 0.004);
  jaw.closePath();

  const ring = new THREE.Shape();
  ring.absarc(0, 0, 0.026, 0, Math.PI * 2, false);
  const socket = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    const a = (-i / 6) * Math.PI * 2;
    const x = Math.cos(a) * 0.0145;
    const y = Math.sin(a) * 0.0145;
    if (i === 0) socket.moveTo(x, y);
    else socket.lineTo(x, y);
  }
  socket.closePath();
  ring.holes.push(socket);

  return new Kit<Cloth>()
    .add("steel", new THREE.ExtrudeGeometry(jaw, { depth: 0.009, curveSegments: 24, ...bevel }), [0, WRENCH_REACH, -0.0045], [0, 0, 0.18])
    .add("steel", new THREE.ExtrudeGeometry(ring, { depth: 0.01, curveSegments: 24, ...bevel }), [0, -0.09, -0.005])
    .add("steel", rbox(0.019, 0.214, 0.0085, 0.004, 2), [0, 0.037, 0])
    .add("patch", rbox(0.0105, 0.1, 0.0105, 0.003), [0, 0.085, 0]);
}

// ---------------------------------------------------------------------------
// Public factory
// ---------------------------------------------------------------------------

export function makeMechanic(): { root: THREE.Group; update: (t: number) => void } {
  const root = new THREE.Group();
  root.name = "mechanic";
  const bone = (name: string, kit: Kit<Cloth>): THREE.Group => {
    const group = assemble(kit.bake(), wardrobe());
    group.name = name;
    root.add(group);
    return group;
  };

  const pelvis = bone("pelvis", sculptPelvis());
  const chest = bone("chest", sculptChest());
  const head = bone("head", sculptHead());
  const wrench = bone("wrench", sculptWrench());
  // Index 0 is the mechanic's left (+X), index 1 the right (-X).
  const sides = [1, -1] as const;
  const upperArms = sides.map((s) => bone("upper-arm", sculptUpperArm(s)));
  const forearms = sides.map((s) => bone("forearm", sculptForearm(s)));
  const thighs = sides.map((s) => bone("thigh", sculptThigh(s)));
  const shins = sides.map(() => bone("shin", sculptShin()));
  const boots = sides.map(() => bone("boot", sculptBoot()));

  const steps = planSteps();
  const feet: FootPose[] = sides.map(() => ({ x: 0, z: 0, yaw: 0, lift: 0, pitch: 0 }));
  const flat = sides.map(() => new THREE.Vector3());
  const ankles = sides.map(() => new THREE.Vector3());
  const fists = sides.map(() => new THREE.Vector3());

  const joint = new THREE.Vector3();
  const target = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const reached = new THREE.Vector3();
  const bolt = new THREE.Vector3();
  const toBolt = new THREE.Vector3();
  const across = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const working = new THREE.Quaternion();
  const holdForward = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), HALF_PI);

  const update = (t: number): void => {
    const c = wrap(t);
    const yaw = bodyYaw(c);
    const x = bodyX(c);
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    root.position.set(x, 0, LANE_Z);
    root.rotation.set(0, yaw, 0);

    // Activity weights.
    const work = ease(5.15, 6.05, c) * (1 - ease(8.2, 8.95, c));
    const bench = c < 6 ? ease(11.55, 12.35, c + LOOP) * (1 - ease(1.05, 1.75, c)) : ease(11.55, 12.35, c);
    const walking =
      ease(WALK_OUT, WALK_OUT + 0.45, c) * (1 - ease(TURN_IN - 0.45, TURN_IN, c)) +
      ease(WALK_BACK, WALK_BACK + 0.45, c) * (1 - ease(LOOP - 0.45, LOOP, c));

    // Ratcheting rhythm: a slow pull and a quicker return.
    const cycle = (Math.max(0, c - WORK_START) / 0.85) % 1;
    const pull = cycle < 0.62 ? ease(0, 0.62, cycle) : 1 - ease(0.62, 1, cycle);
    const benchTime = c > 6 ? c - LOOP : c;
    const breath = Math.sin((c / LOOP) * Math.PI * 2 * 4);

    // Feet, converted from shop space to root space.
    for (let i = 0; i < 2; i++) {
      const foot = feet[i];
      footPose(steps[i], sides[i], c, foot);
      const dx = foot.x - x;
      const dz = foot.z - LANE_Z;
      flat[i].set(dx * cos - dz * sin, 0, dx * sin + dz * cos);

      // Roll about the ball of the foot or the heel, keeping contact with the floor.
      const sp = Math.sin(foot.pitch);
      const cp = Math.cos(foot.pitch);
      const pivot = foot.pitch > 0 ? BALL_OF_FOOT : -HEEL;
      const ahead = pivot - pivot * cp + ANKLE * sp;
      const height = ANKLE * cp + pivot * sp;
      const turn = foot.yaw - yaw;
      ankles[i].set(flat[i].x + ahead * Math.sin(turn), height + foot.lift, flat[i].z + ahead * Math.cos(turn));
      boots[i].position.copy(ankles[i]);
      boots[i].rotation.set(foot.pitch, turn, 0, "YXZ");
    }

    // Positive when the right foot leads.
    const stride = clamp((flat[RIGHT].z - flat[LEFT].z) / 0.5, -1.15, 1.15);

    // Hips: sink exactly as far as the longest leg needs, and shift over the planted foot.
    const hipZ = -0.085 * work - 0.02 * bench + 0.012 * walking;
    let hipY = 0.85 - 0.062 * work - 0.008 * bench + 0.002 * breath;
    for (const ankle of ankles) {
      const lateral = Math.max(0, Math.abs(ankle.x) - 0.09);
      const span = 0.792 * 0.792 - (ankle.z - hipZ) ** 2 - lateral ** 2;
      hipY = softMin(hipY, ankle.y + Math.sqrt(Math.max(span, 0.2)), 0.02);
    }
    const shift = clamp((feet[RIGHT].lift - feet[LEFT].lift) / 0.08, -1, 1);
    const sway = shift * 0.02 + 0.008 * work * Math.sin(c * Math.PI);
    pelvis.position.set(sway, hipY, hipZ);
    pelvis.rotation.set(0.03 * walking + 0.25 * work + 0.05 * bench, 0.12 * stride, shift * 0.035, "YXZ");

    // Spine: counter-rotates against the hips and leans towards the job.
    chest.position.set(0, 0.1, 0).applyQuaternion(pelvis.quaternion).add(pelvis.position);
    chest.rotation.set(
      0.02 + 0.045 * walking + (0.73 + 0.03 * pull) * work + 0.2 * bench + 0.008 * breath,
      -0.13 * stride + (0.05 - 0.05 * pull) * work,
      -shift * 0.02,
      "YXZ",
    );

    // Head looks into each turn, then down at the hands.
    const glance = clamp((bodyYaw(wrap(c + 0.28)) - yaw) * 0.7, -0.75, 0.75);
    head.position.set(0, 0.478, -0.004).applyQuaternion(chest.quaternion).add(chest.position);
    head.rotation.set(
      0.02 + 0.56 * work + 0.3 * bench + 0.02 * pull * work + 0.012 * Math.abs(stride) * walking,
      glance - 0.06 * stride * walking + 0.16 * bench * Math.sin(benchTime * 2.6) - 0.08 * work,
      0.05 * work,
      "YXZ",
    );

    // Legs.
    for (let i = 0; i < 2; i++) {
      const turn = (feet[i].yaw - yaw) * 0.5 + sides[i] * 0.08;
      joint.set(sides[i] * 0.09, -0.01, 0).applyQuaternion(pelvis.quaternion).add(pelvis.position);
      pole.set(Math.sin(turn), 0, Math.cos(turn));
      solveLimb(thighs[i], shins[i], joint, ankles[i], pole, THIGH, SHIN, 1, reached);
    }

    // Arms. The bolt sits just short of the scooter's side cover.
    const angle = lerp(3.05, 3.93, pull);
    bolt.set(-0.06, 0.86, 0.49);
    for (let i = 0; i < 2; i++) {
      const s = sides[i];
      joint.set(s * 0.184, 0.392, 0).applyQuaternion(chest.quaternion).add(chest.position);

      // Walking: each arm swings with the opposite foot.
      const swing = (i === LEFT ? stride : -stride) * (i === LEFT ? 1 : 0.78);
      target.set(joint.x + s * 0.05, joint.y - 0.505 + 0.075 * Math.max(0, swing), joint.z + 0.055 + 0.2 * swing);

      // Tool bench: the left hand sorts, the right hand checks the spanner.
      if (i === LEFT) {
        goal.set(0.15 + 0.05 * Math.sin(benchTime * 4.2), 1.0, 0.37 + 0.035 * Math.cos(benchTime * 4.2));
      } else {
        goal.set(-0.14, 1.05 + 0.03 * Math.sin(benchTime * 3.1), 0.36);
      }
      target.lerp(goal, bench);

      // Scooter: the left hand steadies the saddle, the right hand turns the bolt.
      if (i === LEFT) {
        goal.set(0.09, 1.135, 0.675);
      } else {
        goal.set(bolt.x + Math.cos(angle) * WRENCH_REACH, bolt.y + Math.sin(angle) * WRENCH_REACH, bolt.z - 0.02);
      }
      target.lerp(goal, work);

      const busy = Math.max(work, bench * 0.7);
      pole.set(s * lerp(0.3, 0.75, busy), lerp(0, -0.6, busy), lerp(-1, -0.55, busy));
      solveLimb(upperArms[i], forearms[i], joint, target, pole, UPPER_ARM, FOREARM, -1, fists[i]);
    }

    // The spanner is carried in the fist, then locks onto the bolt while working.
    wrench.position.copy(fists[RIGHT]);
    wrench.quaternion.copy(forearms[RIGHT].quaternion).multiply(holdForward);
    if (work > 0) {
      toBolt.subVectors(bolt, fists[RIGHT]).normalize();
      facing.set(0, 0, 1).addScaledVector(toBolt, -toBolt.z).normalize();
      across.crossVectors(toBolt, facing);
      working.setFromRotationMatrix(matrix.makeBasis(across, toBolt, facing));
      wrench.quaternion.slerp(working, work);
    }
  };

  update(0);
  return { root, update };
}
