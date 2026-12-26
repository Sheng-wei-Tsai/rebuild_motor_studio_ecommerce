import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ball, Kit, loft, sample, rbox, skin, tube, type Station, type Vec } from "./Scooter";
import { makeHead, mechanicSkin } from "./MechanicHead";
import { footplate, serviceLift } from "./ServiceBay";
import { makeToolChest } from "./ToolChest";

export const mechanicPeriod = 30;
const HALF_PI = Math.PI / 2;
const THIGH = 0.41;
const SHIN = 0.39;
const ANKLE = 0.07;
function plateHeight(z: number) {
  return (
    footplate.y +
    (0.5 * footplate.height) / Math.cos(footplate.pitch) -
    (z - footplate.z) * Math.tan(footplate.pitch)
  );
}
const UPPER_ARM = 0.3;
const FOREARM = 0.32;
const WRENCH_REACH = 0.17;
const LEFT = 0,
  RIGHT = 1;
const PICKUP = 6.64,
  RETURN = 28.42;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const ease = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);
const wrap = (t: number) => THREE.MathUtils.euclideanModulo(t, mechanicPeriod);

// Alternating footprints, specified by stance centre and facing in quarter turns.
// The exhaust is on +Z. Round the rear of the lift through the gap to the red bike.
type Step = [time: number, foot: number, x: number, z: number, turns: number, torsoTurns?: number];
const bayX = serviceLift.x;
const steps: Step[] = [
  [9.98, LEFT, -1.27, -0.91, -0.92],
  [10.28, RIGHT, -1.34, -0.79, -0.15],
  [10.58, LEFT, -1.23, -0.35, 0],
  [10.88, RIGHT, -1.28, 0.21, 0],
  [11.18, LEFT, -1.39, 0.78, 0],
  [11.48, RIGHT, bayX - 1.66, 1.34, 0],
  [11.78, LEFT, bayX - 1.62, 1.91, 0],
  [12.08, RIGHT, bayX - 1.62, 2.4, 0.05],
  [12.4, LEFT, bayX - 1.32, 2.87, 0.89],
  [12.8, RIGHT, bayX - 1.18, 3.01, 0.95],
  [13.2, LEFT, bayX - 0.81, 2.91, 1.1],
  [13.6, RIGHT, bayX - 0.62, 2.91, 1.7],
  [14, LEFT, bayX - 0.64, 2.94, 2.22, 2],
  [14.4, RIGHT, bayX - 0.6, 2.86, 1.78, 2],
  [22.6, RIGHT, bayX - 0.535, 2.98, 2.57],
  [23, LEFT, bayX - 0.88, 2.9, 3],
  [23.4, RIGHT, bayX - 1.14, 2.87, 3],
  [23.8, LEFT, bayX - 1.58, 2.89, 2.37],
  [24.2, RIGHT, bayX - 1.62, 2.19, 2],
  [24.55, LEFT, bayX - 1.65, 1.62, 2],
  [24.85, RIGHT, -1.45, 1.07, 2],
  [25.15, LEFT, -1.34, 0.5, 2],
  [25.45, RIGHT, -1.25, -0.07, 2],
  [25.75, LEFT, -1.32, -0.64, 2],
  [26.05, RIGHT, -1.34, -1.23, 2],
  [26.35, LEFT, -1.34, -1.23, 2],
];

function footprint(side: number, t: number, out: THREE.Vector3) {
  let yaw = -Math.PI;
  out.set(-1.34 - side * 0.115, 0, -1.23);
  for (const [time, foot, x, z, q] of steps) {
    if (time > t) break;
    if (foot !== (side > 0 ? LEFT : RIGHT)) continue;
    // Shorter cadence along the aisle. Keep a double-support phase
    // between footfalls, including the transition to the entry plate.
    const duration = time < 12.4 || time >= 24.2 ? 0.28 : 0.38;
    const u = clamp((t - time) / duration, 0, 1);
    const blend = ease(0, 1, u);
    const angle = q * HALF_PI;
    out.x = lerp(out.x, x + side * 0.115 * Math.cos(angle), blend);
    out.z = lerp(out.z, z - side * 0.115 * Math.sin(angle), blend);
    out.y = 0.076 * Math.sin(Math.PI * u) ** 2;
    yaw = lerp(yaw, angle, blend);
  }
  return yaw;
}

function bodyYaw(t: number) {
  let yaw = -Math.PI;
  for (const [time, , , , q, torso = q] of steps) {
    if (t < time - 0.23) break;
    yaw = lerp(yaw, torso * HALF_PI, ease(time - 0.23, time + 0.48, t));
  }
  return yaw;
}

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

const palette = {
  skin: mechanicSkin,
  shirt: 0x16274c,
  seam: 0x213250,
  stitching: 0x465674,
  nail: 0xd19a79,
  trim: 0xebe1c7,
  red: 0xcf1b2e,
  white: 0xf4f1ea,
  pants: 0x222938,
  patch: 0x2b3037,
  leather: 0x131c2a,
  boot: 0x757982,
  sole: 0xe7e6df,
  steel: 0xd5dbe2,
};
type Cloth = keyof typeof palette;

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
      [-.06,0,0,.168,.129,2.6], [.082,0,0,.163,.127,2.6],
      [.107,0,0,.152,.119,2.5]
    ],24))
    .add("trim",skin("y",[[.066,0,0,.165,.13,2.6],[.086,0,0,.165,.13,2.6]],24))
    .add("trim",ball(.018),[0,.075,-.137]);
  for (const s of [-1,1]) {
    kit.add("trim",tube([[0,.075,-.14],[s*.063,.095,-.15],[s*.081,.035,-.155],
      [s*.037,.034,-.156],[0,.075,-.14],[s*.026,-.06,-.158],[s*.04,-.21+s*.036,-.16]],.008));
    kit.add("steel",new THREE.TorusGeometry(.018,.004,5,12),[s*.152,.078,-.059],[0,-s*1.22,0]);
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
    [0.345, 0, 0.002, 0.211, 0.124, 2.5],
    [0.406, 0, -0.004, 0.218, 0.105, 2.65],
    [0.434, 0, -0.005, 0.199, 0.088, 2.4],
    [0.453, 0, -0.008, 0.138, 0.078, 2.2],
    [0.478, 0, -0.008, 0.068, 0.064, 2],
  ];
  const fabric = skin("y", torso, 40, 54);
  const pos = fabric.attributes.position;
  // Shallow diagonal tension folds where the apron gathers the knit.
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const weight = Math.exp(-(((y - 0.095) / 0.095) ** 2)) * Math.min(1, Math.abs(x) * 10);
    pos.setZ(i, z + weight * z * 0.035 * Math.sin(92 * y + 29 * x + 2 * Math.sin(14 * x)));
  }
  fabric.computeVertexNormals();
  const kit = new Kit<Cloth>().add("shirt", fabric);
  // Follow the same stations as the shirt so the short button stand bends
  // with the chest. The folded collar overlaps its top corners.
  const stand: Station[] = [];
  for (let i = 0; i <= 16; i++) {
    const [y, , z, , radius] = sample(torso, (5 + (4 * i) / 16) / 9);
    stand.push([y, 0, z + radius, 0.014, 0.003, 5]);
    if (i === 2 || i === 5 || i === 9)
      kit.add(
        "patch",
        new THREE.CylinderGeometry(0.005, 0.005, 0.004, 12),
        [0, y, z + radius + 0.004],
        [HALF_PI - (i === 2 ? 0.22 : 0.5), 0, 0],
      );
  }
  kit.add("seam", skin("y", stand, 12, 24));

  // From the point at centre front around the shoulder to mid-back.
  // Each station pairs the roll at the neck with the free edge (mm).
  const collar = [
    [10, 465, 66, 49, 415, 100],
    [31, 478, 52, 67, 431, 90],
    [53, 489, 34, 89, 447, 76],
    [62, 494, 9, 103, 461, 40],
    [62, 496, -17, 104, 462, -18],
    [51, 498, -44, 86, 459, -64],
    [31, 499, -61, 53, 456, -85],
    [0, 499, -69, 0, 453, -91],
  ];
  const folds: THREE.Vector3[][] = [],
    hem: Vec[] = [];
  for (let i = -28; i <= 28; i++) {
    const side = i < 0 ? -1 : 1;
    const [x, y, z, X, Y, Z] = sample(collar, 1 - Math.abs(i) / 28);
    const start = new THREE.Vector3(side * x, y, z);
    const end = new THREE.Vector3(side * X, Y, Z);
    const normal = new THREE.Vector3(side * x, 30, z + 7).normalize();
    const point = (u: number, h: number) =>
      start
        .clone()
        .lerp(end, u)
        .addScaledVector(normal, h + 4 * Math.sin(Math.PI * u))
        .multiplyScalar(0.001);
    folds.push(
      [
        [0, -2],
        [0, 1],
        [0.12, 2],
        [0.5, 2],
        [1, 1],
        [1, -1],
        [0.5, -2],
        [0.12, -2],
      ].map(([u, h]) => point(u, h)),
    );
    hem.push(point(0.93, 1.4).toArray());
  }
  kit.add("seam", loft(folds));
  kit.add("stitching", tube(hem, 0.00085, 60, false, 5));
  for (const side of [-1, 1]) {
    kit.add(
      "seam",
      tube(
        [
          [side * 0.074, 0.472, -0.027],
          [side * 0.142, 0.45, -0.027],
          [side * 0.205, 0.425, -0.031],
        ],
        0.0025,
        9,
      ),
    );
    kit.add(
      "shirt",
      tube(
        [
          [side * 0.146, 0.052, -0.057],
          [side * 0.108, 0.107, -0.104],
          [side * 0.071, 0.162, -0.11],
        ],
        0.009,
        10,
      ),
    );
    kit.add(
      "shirt",
      tube(
        [
          [side * 0.13, 0.024, -0.074],
          [side * 0.1, 0.051, -0.094],
          [side * 0.063, 0.082, -0.112],
        ],
        0.007,
        9,
      ),
    );
  }

  pinShield(kit, [0.092, 0.268, 0.114], [0, 0.27, 0], 0.044);

  return kit;
}

function sculptUpperArm(side: number): Kit<Cloth> {
  return new Kit<Cloth>()
    .add(
      "shirt",
      skin(
        "y",
        [
          [0.046, side * -0.029, 0, 0.035, 0.042, 2],
          [0.026, side * -0.012, 0, 0.061, 0.065, 2],
          [0, 0, 0, 0.067, 0.075, 2.1],
          [-0.066, 0, 0, 0.064, 0.069, 2.1],
          [-0.1, side * 0.003, 0.002, 0.061, 0.067, 2.2],
          [-0.119, 0, 0, 0.064, 0.068, 2.1],
          [-0.158, 0, 0, 0.062, 0.067, 2.1],
          [-0.176, 0, 0, 0.055, 0.06, 2],
        ],
        22,
      ),
    )
    .add(
      "seam",
      skin(
        "y",
        [
          [-0.148, 0, 0, 0.062, 0.067, 2.1],
          [-0.151, 0, 0, 0.064, 0.069, 2.1],
          [-0.171, 0, 0, 0.061, 0.066, 2.1],
          [-0.175, 0, 0, 0.056, 0.061, 2.1],
        ],
        22,
        8,
      ),
    )
    .add(
      "skin",
      skin(
        "y",
        [
          [-0.13, 0, 0, 0.04, 0.043, 2],
          [-0.2, 0, 0, 0.048, 0.052, 2],
          [-0.27, 0, 0, 0.0385, 0.041, 2],
          [-0.298, 0, 0, 0.022, 0.024, 2],
        ],
        18,
      ),
    );
}

function sculptForearm(side: number): Kit<Cloth> {
  const palm = -side; // the palm faces the body
  const kit = new Kit<Cloth>()
    .add(
      "skin",
      skin(
        "y",
        [
          [0.034, 0, 0, 0.02, 0.022, 2],
          [0.018, 0, 0, 0.037, 0.039, 2],
          [-0.06, 0, 0.002, 0.046, 0.049, 2.1],
          [-0.15, 0, 0.002, 0.034, 0.038, 2.1],
          [-0.222, 0, 0, 0.0245, 0.03, 2.1],
          [-0.255, 0, 0, 0.025, 0.033, 2.1],
          [-0.275, 0, 0, 0.018, 0.026, 2],
        ],
        18,
      ),
    )
    .add(
      "skin",
      skin(
        "y",
        [
          [-0.252, 0, 0, 0.025, 0.031, 2.1],
          [-0.276, side * 0.004, 0.003, 0.026, 0.04, 2.4],
          [-0.302, side * 0.006, 0, 0.022, 0.041, 2.8],
          [-0.321, side * 0.006, 0, 0.018, 0.039, 2.4],
          [-0.328, side * 0.006, 0, 0.012, 0.033, 2.1],
        ],
        14,
        10,
      ),
    );
  const finger = new THREE.CapsuleGeometry(0.0108, 0.03, 4, 8);
  for (let i = 0; i < 4; i++) {
    const z = 0.0305 - i * 0.0203;
    const drop = i === 3 ? 0.005 : i === 1 ? -0.003 : 0;
    kit
      .add("skin", ball(1, 8, 6), [side * 0.022, -0.308 + drop, z], [0, 0, 0], [0.009, 0.016, 0.009])
      .add("nail", ball(1, 8, 5), [palm * 0.038, -0.298 + drop, z], [0, 0, 0], [0.0016, 0.007, 0.006])
      .add("skin", finger, [palm * 0.003, -0.327 + drop, z], [0, 0, HALF_PI])
      .add("skin", finger, [palm * 0.0275, -0.308 + drop, z], [0, 0, palm * 0.12]);
  }
  kit.add(
    "skin",
    new THREE.CapsuleGeometry(0.0122, 0.036, 4, 8),
    [palm * 0.028, -0.279, 0.034],
    [0.75, 0, palm * 0.35],
  );
  if (side > 0) {
    // Watch on the left wrist.
    kit
      .add(
        "patch",
        new THREE.TorusGeometry(0.029, 0.0072, 8, 24),
        [0, -0.222, 0],
        [HALF_PI, 0, 0],
        [0.9, 1.08, 1.5],
      )
      .add(
        "steel",
        new THREE.CylinderGeometry(0.0165, 0.0175, 0.01, 20),
        [side * 0.031, -0.222, 0],
        [0, 0, HALF_PI],
      )
      .add(
        "leather",
        new THREE.CylinderGeometry(0.013, 0.013, 0.002, 16),
        [side * 0.037, -0.222, 0],
        [0, 0, HALF_PI],
      )
      .add("sole", rbox(0.002, 0.018, 0.0015, 0.0005), [side * 0.039, -0.222, 0], [0.68, 0, 0]);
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
    // Split apron panels travel with the thighs when he kneels.
    .add("leather",skin("y",[
      [.057,-side*.006,.09,.092,.04,3],
      [-.14,-side*.006,.087,.096,.032,3],
      [-.32,-side*.006,.076,.096,.023,3]
    ],16))
    .add("patch", rbox(.18,.008,.006,.002), [0,-.3,.099])
    .add("patch",tube([[side*.083,.013,.127],[side*.085,-.14,.113],[side*.087,-.304,.093]],.003,10))
    .add("leather",rbox(.12,.138,.013,.006),[side*.009,-.11,.121])
    .add("patch",rbox(.123,.009,.016,.003),[side*.009,-.048,.124]);
}

function sculptShin(): Kit<Cloth> {
  return new Kit<Cloth>()
    .add("pants", skin("y", [
      [0.046, 0, 0.002, 0.034, 0.036, 2],
      [0.02, 0, 0.002, 0.061, 0.066, 2.1],
      [-0.08, 0, -0.006, 0.062, 0.07, 2.2],
      [-0.2, 0, -0.004, 0.057, 0.063, 2.2],
      [-0.253, 0, 0, 0.053, 0.056, 2.2],
      [-0.287, 0, 0.002, 0.056, 0.059, 2.2],
      [-0.296, 0, 0.002, 0.05, 0.052, 2.1],
    ], 22))
    // Socks follow the lower leg as the ankle flexes.
    .add("white",skin("y",[
      [-.258,0,0,.045,.046,2],[-.35,0,0,.043,.044,2],
      [-.383,0,0,.039,.04,2],[-.41,0,0,.03,.032,2]
    ],18))
    .add("pants",new THREE.TorusGeometry(.053,.006,6,18),[0,-.247,0],[HALF_PI+.12,0,.2])
    // Turn-up at the hem.
    .add("patch", new THREE.TorusGeometry(0.053, 0.006, 8, 26), [0, -0.28, 0.002], [HALF_PI, 0, 0], [1, 1.1, 1.3]);
}

function sculptBoot(): Kit<Cloth> {
  const kit = new Kit<Cloth>()
    .add("patch",new THREE.TorusGeometry(.041,.008,6,20),[0,.022,-.014],[HALF_PI+.1,0,0],[1,1.22,1])
    .add("boot", skin("z", [
      [-0.088, 0, -0.022, 0.024, 0.018, 2],
      [-0.077, 0, -0.016, 0.042, 0.038, 2.3],
      [-0.02, 0, -0.008, 0.047, 0.046, 2.4],
      [0.05, 0, -0.016, 0.049, 0.04, 2.4],
      [0.12, 0, -0.027, 0.052, 0.03, 2.4],
      [0.165, 0, -0.032, 0.042, 0.024, 2.3],
      [0.186, 0, -0.037, 0.02, 0.014, 2],
    ], 22))
    .add("sole", skin("z", [
      [-0.095, 0, -0.058, 0.03, 0.008, 3],
      [-0.082, 0, -0.058, 0.047, 0.012, 4],
      [0.0, 0, -0.058, 0.047, 0.012, 4],
      [0.11, 0, -0.058, 0.059, 0.012, 4],
      [0.17, 0, -0.058, 0.049, 0.012, 4],
      [0.194, 0, -0.057, 0.024, 0.008, 3],
    ], 24))
    .add("patch", rbox(.06,.038,.014,.006),[0,-.017,-.079]);
  kit.add("boot",rbox(.059,.014,.096,.006),[0,.011,.078],[.32,0,0]);
  // Layered rubber tread, suede toe, padded heel and crossed laces.
  kit.add("patch",skin("z",[
    [-.091,0,-.063,.031,.006,4],[-.077,0,-.066,.046,.004,5],
    [.04,0,-.066,.049,.004,5],[.115,0,-.066,.058,.004,5],
    [.166,0,-.066,.048,.004,5],[.19,0,-.06,.028,.005,4]
  ],16));
  kit.add("patch",skin("z",[
    [.122,0,-.026,.054,.031,2],[.144,0,-.029,.053,.031,2],
    [.173,0,-.033,.043,.025,2],[.19,0,-.037,.022,.014,2]
  ],16));
  for (const side of [-1,1]) {
    for(const z of [.007,.029,.051])
      kit.add("white",rbox(.008,.046,.012,.002),[.047*side,-.016,z],[.48,0,0]);
    kit.add("patch",tube([[side*.044,.012,-.034],[side*.05,-.023,-.028],[side*.046,-.04,.016]],.007,8));
    for(let i=0;i<4;i++) {
      const z=.055+i*.016, y=.026-i*.005;
      kit.add("white",tube([[side*.026,y-.009,z],[0,y+.003,z+.007],[-side*.026,y-.014,z+.015]],.0028,6));
    }
  }
  return kit;
}

/** Combination spanner: fist at the origin, ratchet centred at WRENCH_REACH. */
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
    .add("steel", new THREE.ExtrudeGeometry(jaw, { depth: 0.009, curveSegments: 24, ...bevel }), [0, -.09, -.0045], [0, 0, Math.PI + .18])
    .add("steel", new THREE.ExtrudeGeometry(ring, { depth: 0.01, curveSegments: 24, ...bevel }), [0, WRENCH_REACH, -.005])
    .add("steel", new THREE.CylinderGeometry(.017,.017,.05,12), [0,WRENCH_REACH,-.028],[HALF_PI,0,0])
    .add("steel", rbox(0.019, 0.224, 0.0085, 0.004, 2), [0, 0.037, 0])
    .add("patch", rbox(0.0105, 0.1, 0.0105, 0.003), [0, 0.085, 0]);
}

// ---------------------------------------------------------------------------
// Public factory
// ---------------------------------------------------------------------------

export function makeMechanic() {
  const root = new THREE.Group();
  root.name = "mechanic";
  // Batch the matte surfaces per moving bone. Keep polished hardware separate.
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  const hardware = new THREE.MeshStandardMaterial({ color: palette.steel, roughness: 0.24, metalness: 0.7 });
  const bone = (name: string, kit: Kit<Cloth>): THREE.Group => {
    const group = new THREE.Group();
    const pieces: THREE.BufferGeometry[] = [];
    for (const [key, g] of kit.bake()) {
      if (key === "steel") {
        group.add(new THREE.Mesh(g, hardware));
        continue;
      }
      const color = new THREE.Color(palette[key]);
      const colors = new Uint8Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) {
        colors[i] = Math.round(255 * color.r);
        colors[i + 1] = Math.round(255 * color.g);
        colors[i + 2] = Math.round(255 * color.b);
      }
      g.setAttribute("color", new THREE.BufferAttribute(colors, 3, true));
      pieces.push(g);
    }
    if (pieces.length) group.add(new THREE.Mesh(mergeGeometries(pieces), cloth));
    for (const g of pieces) g.dispose();
    group.name = name;
    // The page caches the sun map. Only contact shadows follow the feet.
    group.traverse((o) => {
      o.receiveShadow = true;
    });
    root.add(group);
    return group;
  };

  const pelvis = bone("pelvis", sculptPelvis());
  const chest = bone("chest", sculptChest());
  const { head, expression } = makeHead(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }),
  );
  root.add(head);
  const wrench = bone("wrench", sculptWrench());
  // Index 0 is the mechanic's left (+X), index 1 the right (-X).
  const sides = [1, -1] as const;
  const upperArms = sides.map((s) => bone("upper-arm", sculptUpperArm(s)));
  const forearms = sides.map((s) => bone("forearm", sculptForearm(s)));
  const thighs = sides.map((s) => bone("thigh", sculptThigh(s)));
  const shins = sides.map(() => bone("shin", sculptShin()));
  const boots = sides.map(() => bone("boot", sculptBoot()));
  const contacts = boots.map((boot) => {
    const contact = new THREE.Group();
    boot.add(contact);
    return contact;
  });

  const station = makeToolChest();
  // The heat shield on the service scooter ends at z=2.259.
  const bolt = new THREE.Vector3(bayX - 0.628, serviceLift.y + 0.203, serviceLift.z + 0.217);
  const fastener = bone(
    "exhaust-bolt",
    new Kit<Cloth>().add(
      "steel",
      new THREE.CylinderGeometry(0.013, 0.013, 0.019, 6),
      [0, 0, 0],
      [HALF_PI, 0, 0],
    ),
  );
  const preview = new THREE.Vector3();
  const feet = sides.map(() => new THREE.Vector3());
  const ankles = sides.map(() => new THREE.Vector3());
  const fists = sides.map(() => new THREE.Vector3());
  const joint = new THREE.Vector3(),
    target = new THREE.Vector3(),
    pole = new THREE.Vector3();
  const goal = new THREE.Vector3(),
    reached = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0);
  const shaft = new THREE.Vector3();
  const toolRotation = new THREE.Quaternion(),
    storage = new THREE.Quaternion();
  storage.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -HALF_PI).premultiply(station.root.quaternion);
  const toolAxis = new THREE.Vector3(0, 0, 1);
  upperArms.forEach((arm) => (arm.scale.y = UPPER_ARM / 0.27));
  forearms.forEach((arm) => (arm.scale.y = FOREARM / 0.3));

  const update = (time: number) => {
    const c = wrap(time);
    const during = (a: number, b: number, d: number, e: number) => ease(a, b, c) * (1 - ease(d, e, c));
    const open = during(2, 3, 8.65, 9.4);
    const slide = during(5.4, 6, 7.45, 8) + during(27.25, 27.8, 29, 29.55);
    station.pose(open, slide);
    const squat = during(15.05, 16.48, 20.42, 21.65);
    const brace = during(16.1, 16.8, 20.25, 20.75);
    const work = during(16.35, 17, 20.2, 20.66);
    const inspect = during(21, 21.7, 22.16, 22.65);
    const search = during(2.8, 3.51, 4.54, 5.08);
    const drawer = during(4.97, 5.36, 8, 8.33) + during(26.4, 27.22, 29.55, 30);
    const lid = during(1.15, 1.97, 4.54, 4.97) + during(8.33, 8.61, 9.44, 9.97);
    const grasp = during(6.14, PICKUP, 6.68, 7.23) + during(27.89, 28.34, RETURN, 28.91);
    const carry = during(6.68, 7.39, 27.81, 28.34);
    const walk = during(9.8, 10.35, 14.48, 14.9) + during(22.37, 22.94, 26.16, 26.66);
    const breath = Math.sin((c * Math.PI) / 3);
    const yaw = bodyYaw(c);
    const local = (point: THREE.Vector3, out = goal) =>
      out.copy(point).sub(root.position).applyAxisAngle(axis, -yaw);
    const leftYaw = footprint(1, c, feet[LEFT]),
      rightYaw = footprint(-1, c, feet[RIGHT]);
    root.position.lerpVectors(feet[LEFT], feet[RIGHT], 0.5).setY(0);
    // Smooth the centre of mass across double support without moving either shoe.
    root.position.multiplyScalar(0.5);
    for (const dt of [-0.19, 0.19])
      for (const side of sides) {
        footprint(side, c + dt, preview);
        root.position.addScaledVector(preview, 0.125);
      }
    root.position.y = 0;
    root.rotation.y = yaw;
    local(bolt, fastener.position);
    fastener.rotation.y = -yaw;

    // Each foot steps onto the entry plate separately. Blend only in mid-air.
    const onPlate = [during(12.4, 12.71, 23.83, 24.18), during(12.8, 13.11, 24.22, 24.48)];
    const ground = (plateHeight(root.position.z) * (onPlate[LEFT] + onPlate[RIGHT])) / 2;
    let shift = 0;
    for (const [time, foot] of steps) {
      shift += (foot === LEFT ? -1 : 1) * during(time - 0.16, time + 0.09, time + 0.24, time + 0.46);
    }
    const prep = during(14.7, 15.04, 15.04, 15.48) + during(20, 20.38, 20.38, 20.86);
    const hipZ = -0.125 * squat - 0.04 * drawer + 0.012 * prep;
    const sway = 0.042 * shift + 0.006 * brace * Math.sin(c * 4);
    let hipY = ground + 0.85 - 0.515 * squat - 0.075 * drawer - 0.026 * prep + 0.003 * breath;
    for (let i = 0; i < 2; i++) {
      const facing = i === LEFT ? leftYaw : rightYaw;
      const incline = footplate.pitch * onPlate[i];
      const ankle = local(feet[i], ankles[i]);
      ankle.y += ANKLE / Math.cos(incline) + onPlate[i] * plateHeight(feet[i].z);
      boots[i].position.copy(ankle);
      // Undo body yaw, align the entire outsole to the plate, then turn on it.
      boots[i].rotation.set(incline, -yaw, 0, "YXZ");
      boots[i].rotateY(facing);
      contacts[i].position.set(0, -ANKLE + 0.002 - feet[i].y, 0.045);
      contacts[i].scale.setScalar(1 - (0.6 * feet[i].y) / 0.076);
      const span = 0.792 ** 2 - (ankle.x - sway - sides[i] * 0.09) ** 2 - (ankle.z - hipZ) ** 2;
      hipY = Math.min(hipY, ankle.y + Math.sqrt(Math.max(0, span)));
    }
    const stride = (ankles[RIGHT].z - ankles[LEFT].z) * 2;
    pelvis.position.set(sway, hipY, hipZ);
    pelvis.rotation.set(0.16 * squat + 0.1 * drawer, 0.1 * stride, 0.03 * shift, "YXZ");
    chest.position.set(0, 0.1, 0).applyQuaternion(pelvis.quaternion).add(pelvis.position);
    const stroke = clamp(c - 17, 0, 3.2) % 0.8;
    const pull = ease(0, 0.52, stroke) - ease(0.52, 0.8, stroke);
    const angle = 1.17 + 0.81 * pull;
    const lean =
      0.05 +
      0.04 * walk +
      0.42 * open * lid +
      0.19 * lid +
      0.45 * drawer +
      0.28 * open * (1 - lid) * (1 - drawer) +
      0.59 * inspect +
      (0.79 + 0.025 * pull) * squat +
      0.045 * prep +
      0.008 * breath;
    chest.rotation.set(lean, -0.1 * stride - 0.13 * inspect, -0.02 * shift, "YXZ");
    head.position.set(0, 0.478, -0.004).applyQuaternion(chest.quaternion).add(chest.position);
    // Blink during changes of focus, keeping the still at t=4 open-eyed.
    let blink = 0;
    for (const start of [1.06, 4.68, 9.53, 13.71, 16.22, 20.73, 22.35, 26.43, 29.31])
      blink += during(start, start + 0.074, start + 0.092, start + 0.205);
    const focus = 0.28 * search + 0.29 * brace + 0.14 * drawer;
    expression(focus, blink);
    const glance = bodyYaw(Math.min(c + 0.23, 29.99)) - yaw;
    const lookDown = during(0.55, 1.39, 9.39, 9.85) + during(26.2, 26.9, 29.56, 30);
    head.rotation.set(
      0.08 +
        0.04 * breath +
        0.04 * pull * brace +
        0.64 * lookDown +
        0.82 * during(14.28, 15.3, 20.64, 21.45) +
        0.32 * inspect -
        0.32 * during(21.6, 22, 22.19, 22.56),
      glance - 0.24 * search + 0.13 * search * Math.sin(c * 6) + 0.91 * during(21.54, 22, 22.18, 22.69),
      -0.08 * search + 0.065 * brace - 0.055 * inspect,
      "YXZ",
    );

    for (let i = 0; i < 2; i++) {
      const turn = ((i === LEFT ? leftYaw : rightYaw) - yaw) * 0.5 + sides[i] * (0.08 + 0.32 * squat);
      joint
        .set(sides[i] * 0.09, -0.01, 0)
        .applyQuaternion(pelvis.quaternion)
        .add(pelvis.position);
      pole.set(Math.sin(turn), 0, Math.cos(turn));
      solveLimb(thighs[i], shins[i], joint, ankles[i], pole, THIGH, SHIN, 1, reached);
    }

    // World-space constraints are converted once per target. Keep the right
    // hand above the drawer lip until the tray has stopped, on both visits.
    const overTray = during(5.75, 6.14, 7.18, 7.59) + during(27.5, 27.89, 28.91, 29.32);
    const sort = during(2.42, 3.19, 4.81, 5.25);
    const ratchet = during(15.42, 16.78, 20.4, 21.46);
    toolRotation.setFromAxisAngle(toolAxis, angle).slerp(storage, 1 - ratchet);
    shaft.set(0, WRENCH_REACH, -0.053).applyQuaternion(toolRotation);
    for (let i = 0; i < 2; i++) {
      const s = sides[i];
      joint
        .set(s * 0.184, 0.392, 0)
        .applyQuaternion(chest.quaternion)
        .add(chest.position);
      const swing = s * stride * walk * (1 - 0.38 * (during(10, 10.4, 12, 12.55) + during(23.7, 24.1, 26, 26.5)));
      target.set(joint.x + s * 0.068, joint.y - 0.54 + 0.055 * Math.abs(swing), 0.14 + 0.16 * swing);
      target.y += 0.3 * squat;
      target.z += 0.11 * squat;
      if (i === LEFT) {
        // Withdraw past the front edge before descending to the handle.
        const clear = during(4.48, 4.92, 5.38, 5.42) + during(7.98, 8.02, 8.34, 8.65);
        station.toShop(goal.set(-2.16, 1.26, 1.49));
        target.lerp(local(goal), clear);
        local(station.handle);
        goal.z -= 0.17 * Math.sin(drawer * Math.PI);
        target.lerp(goal, drawer);
        local(station.clasp);
        goal.y += 0.12 * Math.sin(lid * Math.PI);
        target.lerp(goal, lid);
        target.lerp(local(goal.set(bayX - 0.824, 0.429, 2.244)), brace);
        goal.set(bayX - 0.73, 1.152 + 0.21 * Math.sin(inspect * Math.PI), 2.123);
        target.lerp(local(goal), inspect);
      } else {
        goal.set(
          -2.51 + 0.024 * Math.cos(6 * c),
          1.232 - 0.064 * search + 0.22 * Math.sin(Math.PI * sort),
          1.009 + 0.078 * Math.sin(5 * c),
        );
        target.lerp(local(station.toShop(goal)), sort);
        // Carry the tool clear of the closing drawer and the bent knee.
        target.z -= 0.08 * slide;
        target.y += 0.08 * slide;
        local(station.socket);
        goal.y += 0.154 * (1 - grasp);
        goal.z -= 0.058 * (1 - grasp) + 0.09 * Math.sin(overTray * Math.PI);
        target.lerp(goal, overTray);
        goal.copy(bolt).sub(shaft);
        target.lerp(local(goal), work);
      }
      pole.set(
        s * (0.38 + 0.41 * (squat + lid + drawer)),
        -0.65 + 0.96 * (i === RIGHT ? sort + overTray : 0),
        -0.8,
      );
      solveLimb(upperArms[i], forearms[i], joint, target, pole, UPPER_ARM, FOREARM, -1, fists[i]);
    }
    local(station.socket, wrench.position);
    if (c >= PICKUP && c <= RETURN) wrench.position.copy(fists[RIGHT]);
    wrench.quaternion.setFromAxisAngle(axis, -yaw).multiply(toolRotation);
    // Rotate away from the hip while carrying, keeping the socket level at pickup.
    wrench.rotateX(1.27 * carry * (1 - ratchet) * (1 - overTray));
  };

  update(0);
  return { root, station: station.root, contacts, update };
}
