import { makeMini } from "./Mini";
import { atmosphere } from "./Atmosphere";
import type { Conditions } from "./weather";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { makeMechanic } from "./Mechanic";
import { makeScooter } from "./Scooter";

export const miniBay = { x: 4.56, z: 0.22, yaw: -0.105 } as const;
// Layer zero contains the full street. Detail layers share the same models
// and lights so the embedded camera can show them without a wall behind them.
export const workshopLayers = { street: 0, mechanic: 1, mini: 2 } as const;
// Smallest embedded frame that holds the whole model through a full turn.
// The sign reaches higher than the pavement drops, hence the lift.
export const embeddedFrame = { width: 15, height: 15.8, lift: 0.57 } as const;
const iron = 0x263040,
  teal = 0x19716e,
  ivory = 0xeddabe,
  steel = 0x89919b,
  red = 0xbb182c,
  glass = 0x102435;
export function workshop(scene: T.Scene, logo: HTMLImageElement) {
  let seed = 99;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const unit = new T.BoxGeometry(),
    round = new RoundedBoxGeometry(1, 1, 1, 2, 0.055),
    cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 20);
  const stone = new T.MeshStandardMaterial({ roughness: 0.73 });
  const m = new T.Object3D();
  // Pack repeated miniature parts into one draw per geometry.
  const streetParts = new Map<
    T.BufferGeometry,
    { matrix: T.Matrix4; color: T.Color }[]
  >();
  const serviceParts: typeof streetParts = new Map();
  function part(
    batches: typeof streetParts,
    g: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    rx = 0,
    ry = 0,
  ) {
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(w, h, d);
    m.updateMatrix();
    if (!batches.has(g)) batches.set(g, []);
    batches.get(g)!.push({ matrix: m.matrix.clone(), color: new T.Color(c) });
  }
  const box = part.bind(null, streetParts, unit),
    soft = part.bind(null, streetParts, round),
    rod = part.bind(null, streetParts, cylinder);
  const workBox = part.bind(null, serviceParts, unit);
  const workTop = part.bind(null, serviceParts, round);
  function panel(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    bg: string,
    label: string,
    side = false,
    fg = "#fff4db",
  ) {
    const a = document.createElement("canvas");
    a.width = 1024;
    a.height = Math.round((1024 * h) / w);
    const ctx = a.getContext("2d")!;
    if (bg) {
      const wash = ctx.createLinearGradient(0, 0, 0, a.height);
      wash.addColorStop(0, label === " " ? "#654137" : "#171b244d");
      wash.addColorStop(0.72, "#341b1500");
      wash.addColorStop(1, label === " " ? "#71342b" : "#25142457");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, a.width, a.height);
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, a.width, a.height);
    }
    if (label) {
      ctx.fillStyle = fg;
      ctx.font =
        "900 " + Math.round(a.height * 0.76) + 'px "PingFang TC",sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "#ff9657";
      ctx.shadowBlur = a.height * 0.075;
      ctx.fillText(label, 512, a.height * 0.54, 964);
    } else ctx.drawImage(logo, 0, 0, a.width, a.height);
    const map = new T.CanvasTexture(a);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, toneMapped: false, transparent: !bg }),
    );
    mesh.position.set(x, y, z);
    if (side) mesh.rotation.y = Math.PI / 2;
    scene.add(mesh);
    return mesh;
  }
  const a = document.createElement("canvas");
  a.width = a.height = 128;
  const ctx = a.getContext("2d")!,
    gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "white");
  gradient.addColorStop(0.38, "#ffffff77");
  gradient.addColorStop(1, "#ffffff00");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const halo = new T.CanvasTexture(a);
  function shadow(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    opacity = 0.86,
  ) {
    const o = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({
        map: halo,
        color: 0x130d20,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
    o.position.set(x, y, z);
    o.rotation.x = -Math.PI / 2;
    scene.add(o);
    return o;
  }
  function glow(x: number, y: number, z: number, size: number, opacity = 0.48) {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color: 0xff9046,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        opacity,
      }),
    );
    s.scale.setScalar(size);
    s.position.set(x, y, z);
    scene.add(s);
  }
  function lamp(
    x: number,
    y: number,
    z: number,
    energy: number,
    color = 0xff994c,
  ) {
    const l = new T.PointLight(color, energy, 5, 1.7);
    l.position.set(x, y, z);
    scene.add(l);
  }
  // The lane, paving joints, storm grates and red curb.
  soft(0x232433, 0, -0.25, 0.55, 11.4, 0.3, 8.8);
  box(0x4b4952, 0, -0.095, 0.55, 11.34, 0.06, 8.74);
  for (let i = 0; i < 19; i++)
    for (let j = 0; j < 12; j++)
      box(
        rand() > 0.4 ? 0x8e8790 : 0x98919a,
        (i - 9) * 0.595,
        -0.04,
        j * 0.6 - 3.5,
        0.585,
        0.08,
        0.59,
      );
  for (let i = -9; i <= 9; i++)
    box(0xb62c39, i * 0.595, -0.025, 3.47, 0.588, 0.06, 0.14);
  for (const x of [-3.85, -1.7, 1.7, 3.85]) {
    box(ivory, x, -0.06, 4.18, 0.055, 0.01, 1.23);
    box(ivory, x, -0.06, 4.76, 0.36, 0.01, 0.05);
  }
  for (const x of [-2.9, 2.9]) {
    box(iron, x, -0.058, 3.75, 0.68, 0.02, 0.28);
    for (let i = -5; i <= 5; i++)
      box(steel, x + i * 0.055, -0.042, 3.75, 0.018, 0.01, 0.25);
  }
  shadow(0.4, -0.41, 0.3, 17, 14);
  shadow(0, -0.412, 0.55, 14, 13);
  shadow(0, 0.005, 0, 10, 9);
  // Garage shell and workbenches
  box(0x65595a, 0, 1.64, -2.59, 6.46, 3.28, 0.22);
  // A pair of continuous 135° glazed wings. Both return into the service core.
  const reflection = document.createElement("canvas");
  reflection.width = 512;
  reflection.height = 256;
  const glaze = reflection.getContext("2d")!;
  const polish = glaze.createLinearGradient(0, 0, 512, 137);
  for (const [t, color] of [
    [0, "#64849670"],
    [0.24, "#8ed1ea48"],
    [0.25, "#d7faff8a"],
    [0.31, "#caf8ff6a"],
    [0.32, "#8fc5df34"],
    [0.74, "#8bb3c03a"],
    [0.76, "#b4e2ef78"],
    [1, "#587f9245"],
  ] as const)
    polish.addColorStop(t, color);
  glaze.fillStyle = polish;
  glaze.fillRect(0, 0, 512, 256);
  const tint = new T.CanvasTexture(reflection);
  tint.colorSpace = T.SRGBColorSpace;
  const glazing = new T.MeshPhongMaterial({
    map: tint,
    color: 0xceefff,
    specular: 0xc4eeff,
    shininess: 52,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.73,
    depthWrite: false,
  });
  const trim = new T.MeshStandardMaterial({ color: iron });
  const sill = new T.MeshBasicMaterial({ color: 0xf6dfbd });
  for (const side of [-1, 1]) {
    function curve(
      cx: number,
      cz: number,
      r: number,
      start: number,
      end: number,
      bays: number,
    ) {
      const from = side > 0 ? start : -end;
      for (const [radius, y, h, material] of [
        [r, 1.61, 3.06, glazing],
        [r + 0.04, 0.086, 0.17, trim],
        [r + 0.048, 3.13, 0.17, trim],
        [r + 0.073, 3.25, 0.105, sill],
        [r + 0.06, 0.19, 0.035, sill],
      ] as const) {
        const arc = new T.Mesh(
          new T.CylinderGeometry(
            radius,
            radius,
            h,
            32,
            1,
            true,
            from,
            end - start,
          ),
          material,
        );
        arc.position.set(cx * side, y, cz);
        scene.add(arc);
      }
      for (let k = 0; k <= bays; k++) {
        const a = start + ((end - start) * k) / bays;
        box(
          iron,
          side * (cx + r * Math.sin(a)),
          1.6,
          cz + r * Math.cos(a),
          0.057,
          3.19,
          0.108,
          0,
          0,
          side * a,
        );
      }
    }
    curve(1.55, 0.91, 1.9, 0, Math.PI / 2, 4);
    curve(2.65, -1.94, 0.8, Math.PI / 2, Math.PI * 0.75, 1);
    const flat = new T.Mesh(new T.PlaneGeometry(2.85, 3.08), glazing);
    flat.rotation.y = (side * Math.PI) / 2;
    flat.position.set(side * 3.45, 1.61, -0.515);
    scene.add(flat);
    for (const z of [-0.99, -0.04])
      box(iron, 3.45 * side, 1.6, z, 0.11, 3.19, 0.058);
    for (const y of [0.086, 3.13])
      box(iron, 3.45 * side, y, -0.515, 0.105, 0.17, 2.85);
    for (const y of [0.19, 3.25])
      box(ivory, 3.45 * side, y, -0.515, 0.15, y < 1 ? 0.035 : 0.105, 2.85);
    rod(steel, 1.55 * side, 1.32, 2.939, 0.046, 0.62, 0.046);
    box(iron, side * 3.21, 1.62, -2.56, 0.15, 3.24, 0.19);
  }
  box(iron, 0, 3.13, 2.81, 3.14, 0.17, 0.1);
  // Concentric fascia follows the same tangent points as the glazed shell.
  function fascia(
    radius: number,
    bottom: number,
    depth: number,
    color: number,
    lit = false,
  ) {
    const outline = new T.Shape();
    const x = 1.55,
      z = -0.91;
    outline.moveTo(-x - radius, 2.66);
    outline.lineTo(-x - radius, z);
    outline.absarc(-x, z, radius, Math.PI, 1.5 * Math.PI, false);
    outline.lineTo(x, z - radius);
    outline.absarc(x, z, radius, -Math.PI / 2, 0, false);
    outline.lineTo(x + radius, 2.66);
    outline.closePath();
    const slab = new T.Mesh(
      new T.ExtrudeGeometry(outline, {
        depth,
        bevelEnabled: false,
        curveSegments: 24,
      }),
      lit
        ? new T.MeshBasicMaterial({ color, toneMapped: false })
        : new T.MeshStandardMaterial({ color }),
    );
    slab.rotation.x = -Math.PI / 2;
    slab.position.y = bottom;
    slab.castShadow = slab.receiveShadow = true;
    scene.add(slab);
  }
  fascia(2.07, 3.19, 0.09, 0xe5d1ae);
  fascia(2.1, 3.28, 0.77, 0x211f28);
  fascia(2.115, 3.3, 0.037, 0xff3545, true);
  fascia(2.11, 4.05, 0.067, 0xe4dcd2);

  for (const x of [-2.2, 0, 2.2]) {
    box(iron, x, 0.52, -1.99, 1.92, 1, 0.86);
    box(steel, x, 1.05, -1.99, 2, 0.08, 0.9);
    for (let j = 0; j < 5; j++)
      box(steel, x, 0.2 + j * 0.17, -1.55, 1.78, 0.023, 0.04);
    box(iron, x, 2.06, -2.4, 1.99, 1.43, 0.12);
    for (let j = -4; j <= 4; j++) {
      box(steel, x + j * 0.2, 2, -2.29, 0.05, 0.4 + rand() * 0.55, 0.07);
      box(j % 2 ? red : teal, x + j * 0.2, 1.83, -2.28, 0.085, 0.25, 0.09);
    }
  }
  for (let i = 0; i < 6; i++) {
    workBox(red, -2.72, 0.16 + i * 0.16, 1.12, 0.76, 0.15, 1.55);
    workBox(steel, -2.323, 0.2 + i * 0.16, 1.12, 0.04, 0.03, 1.45);
  }
  workBox(iron, -2.72, 1.09, 1.12, 0.82, 0.09, 1.64);
  for (let i = 0; i < 6; i++) {
    box(steel, 2.85, 0.23 + i * 0.48, -0.85, 0.68, 0.05, 1.23);
    for (let j = 0; j < 4; j++) {
      const c = [red, teal, 0xd1821a, iron][j];
      soft(c, 2.7, 0.42 + i * 0.48, -1.16 + j * 0.28, 0.2, 0.32, 0.2);
      rod(iron, 2.7, 0.61 + i * 0.48, -1.16 + j * 0.28, 0.1, 0.07, 0.1);
    }
  }
  for (const x of [-2, 0, 2]) {
    rod(iron, x, 3.07, 1.3, 0.43, 0.22, 0.43);
    rod(0xfff0c6, x, 2.94, 1.3, 0.35, 0.04, 0.35);
    glow(x, 2.87, 1.3, 1.25);
  }
  lamp(-1.4, 2.45, 1.95, 13);
  lamp(1.4, 2.15, 0.3, 12);
  lamp(0, 1.9, 3.48, 3, 0xffe7bd);
  for (const x of [-0.28, 1.28]) workBox(iron, x, 0.12, 2.05, 0.23, 0.24, 0.69);
  workTop(red, 0.5, 0.235, 2.05, 2.32, 0.1, 0.84);
  workBox(steel, 0.5, 0.287, 2.05, 2.23, 0.024, 0.78);
  function scooter(c: number, x: number, y: number, z: number, r: number) {
    const bike = makeScooter(c);
    bike.name = "scooter";
    bike.rotation.y = r;
    bike.position.set(x, y, z);
    scene.add(bike);
    const shade = shadow(x, y + 0.006, z, 2.6, 0.94);
    shade.rotation.set(-Math.PI / 2, r, 0, "YXZ");
    return { bike, shade };
  }
  const service = scooter(0xfdb339, 0.5, 0.3, 2.05, 0);
  scooter(0xd51c35, -2.55, 0, 2.92, 0.24);
  scooter(0x96e7dd, 2.34, 0, 3.22, 0.08);
  const actor = makeMechanic();
  scene.add(actor.root);
  const feet = shadow(0, 0.012, 1.3, 1.42, 0.82);
  box(steel, 0, 0.005, 3.15, 1.9, 0.06, 0.97, 0, 0.045);
  panel(1.55, 2.12, 2.91, 0.41, 0.29, "#00524e", "99");
  const mini = makeMini();
  mini.position.set(miniBay.x, 0, miniBay.z);
  mini.rotation.y = miniBay.yaw;
  scene.add(mini);
  const carShadows = [
    shadow(miniBay.x, 0.018, miniBay.z, 2.46, 4.6),
    shadow(miniBay.x, 0.021, miniBay.z, 1.87, 3.72),
  ];
  for (const part of [mini, ...carShadows])
    part.traverse((o) => o.layers.enable(workshopLayers.mini));
  for (const part of [actor.root, feet, service.bike, service.shade])
    part.traverse((o) => o.layers.enable(workshopLayers.mechanic));
  // Only the cutaway needs contact shadows in place of the workshop floor.
  shadow(-2.72, 0.006, 1.12, 1.6, 2.6, 0.6).layers.set(workshopLayers.mechanic);
  shadow(0.5, 0.006, 2.05, 3.4, 2.1, 0.6).layers.set(workshopLayers.mechanic);
  for (const x of [3.64, 5.49]) box(ivory, x, 0.007, 0.22, 0.037, 0.01, 3.63);
  rod(steel, -3.66, 2.09, 3.17, 0.17, 4.18, 0.17);
  rod(iron, -3.66, 1.52, 3.17, 0.19, 1.72, 0.19);
  for (let i = 0; i < 5; i++)
    rod(0xffae19, -3.66, 0.88 + i * 0.32, 3.17, 0.2, 0.14, 0.2, 0.6);
  box(iron, -3.66, 4.15, 3.38, 0.09, 0.09, 0.55);
  soft(iron, -3.66, 4.12, 3.7, 0.43, 0.18, 0.56);
  glow(-3.66, 3.99, 3.72, 1.1, 0.8);
  lamp(-3.66, 3.81, 3.68, 4);
  panel(0, 3.69, 3.019, 3.05, 0.61, "#211f28", "好 發 達 車 業");
  // Wrap lettering and the shop shield onto the curved marquee.
  for (const side of [-1, 1]) {
    const width = side < 0 ? 0.79 : 1.66;
    const sign =
      side < 0
        ? panel(0, 3.69, 0, width, 0.65, "", "")
        : panel(0, 3.69, 0, width, 0.44, "#ad1729", "機車維修");
    const sweep = width / 2.12;
    const geo = new T.CylinderGeometry(
      2.12,
      2.12,
      side < 0 ? 0.65 : 0.44,
      32,
      1,
      true,
      side * 0.68 - sweep / 2,
      sweep,
    );
    const face = new T.Mesh(geo, sign.material);
    face.position.set(side * 1.55, 3.69, 0.91);
    scene.remove(sign);
    sign.geometry.dispose();
    scene.add(face);
  }
  // Cobalt tiled corner, projected white window frames.
  const blue = 0x2f6baf;
  box(blue, 0, 5.55, -0.03, 6.72, 3.08, 5.22);
  for (let j = 0; j <= 9; j++) {
    box(0x275c99, 0, 4.19 + j * 0.31, 2.589, 6.74, 0.012, 0.018);
    box(0x275c99, 3.37, 4.19 + j * 0.31, -0.03, 0.016, 0.012, 5.22);
  }
  for (let i = -10; i <= 10; i++)
    box(0x275c99, i * 0.31, 5.58, 2.588, 0.013, 2.94, 0.017);
  for (const x of [-3.27, -0.54, 2.3, 3.27])
    box(blue, x, 5.56, 2.68, 0.16, 3, 0.25);
  for (const x of [-1.91, 0.89]) {
    box(iron, x, 5.69, 2.64, 1.78, 2.31, 0.12);
    for (const s of [-1, 1]) {
      box(ivory, x + s * 0.79, 5.69, 2.75, 0.075, 2.18, 0.13);
      box(ivory, x, 5.69 + s * 1.06, 2.75, 1.65, 0.076, 0.13);
      panel(
        x + s * 0.39,
        5.49,
        2.72,
        0.73,
        1.59,
        s === 1 ? "#ffbd79" : "#f68c44",
        " ",
      );
      for (let k = 0; k < 5; k++)
        box(teal, x + s * 0.39, 6.4 + k * 0.075, 2.76, 0.73, 0.035, 0.06);
    }
    box(ivory, x, 5.69, 2.76, 0.064, 2.13, 0.14);
    box(ivory, x, 6.33, 2.76, 1.6, 0.062, 0.14);
    box(steel, x, 4.55, 2.79, 1.85, 0.095, 0.39);
    glow(x, 5.53, 3.03, 3.4, 0.53);
  }
  function ac(x: number, y: number, z: number) {
    soft(0xdcd6c8, x, y, z, 0.52, 0.82, 1.25);
    rod(iron, x + 0.29, y, z + 0.16, 0.7, 0.06, 0.7, Math.PI / 2);
    for (let i = -4; i <= 4; i++)
      box(steel, x + 0.33, y + i * 0.072, z + 0.16, 0.035, 0.024, 0.71);
    for (let i = -1; i <= 1; i++)
      box(steel, x + 0.34, y, z + 0.16 + i * 0.2, 0.033, 0.65, 0.017);
    for (const s of [-1, 1])
      box(iron, x, y - 0.46, z + s * 0.44, 0.68, 0.084, 0.07);
  }
  ac(3.65, 5.71, -1.62);
  ac(3.65, 4.61, -1.62);
  rod(steel, 3.51, 5.03, -0.75, 0.103, 3.91, 0.103);
  panel(3.66, 3.7, -0.84, 3.12, 0.54, "#211f28", "MOTOR STUDIO", true);
  panel(-3.66, 3.7, -0.84, 3.12, 0.54, "#211f28", "HAOFADA").rotation.y =
    -Math.PI / 2;
  // Rear service door, ventilation and balcony facing the alley.
  for (const x of [-2, 0, 2]) {
    box(iron, x, 5.52, -2.71, 1.63, 2.28, 0.16);
    for (const k of [-1, 1]) {
      panel(x + k * 0.355, 5.5, -2.81, 0.65, 1.93, "#ec9958", " ").rotation.y =
        Math.PI;
    }
    box(steel, x, 4.43, -2.92, 1.84, 0.12, 0.66);
    for (let j = -3; j <= 3; j++)
      box(teal, x + j * 0.28, 4.84, -3.19, 0.045, 0.79, 0.04);
    box(iron, x, 5.24, -3.19, 1.8, 0.07, 0.07);
  }
  box(teal, -1.66, 1.36, -2.75, 1.52, 2.72, 0.16);
  for (let i = 0; i < 12; i++)
    box(iron, -1.66, 1.44 + i * 0.085, -2.86, 1.35, 0.045, 0.08);
  panel(1.39, 1.73, -2.73, 1.98, 1.66, "", "").rotation.y = Math.PI;
  for (const x of [-3.05, 3.05]) rod(steel, x, 3.48, -2.85, 0.136, 6.96, 0.136);
  for (let i = -12; i <= 12; i++)
    box(teal, -0.64 + i * 0.175, 8.92, -2.55, 0.084, 3.25, 0.19);
  for (let i = -9; i <= 9; i++)
    box(teal, -2.94, 8.92, -0.42 + i * 0.2, 0.16, 3.24, 0.078);
  for (const z of [-1.36, 0.88]) {
    box(iron, -3.39, 5.62, z, 0.11, 2.21, 1.76);
    panel(-3.46, 5.62, z, 1.59, 2.05, "#ffbc76", " ").rotation.y = -Math.PI / 2;
    for (let i = -2; i <= 2; i++)
      box(teal, -3.49, 5.62, z + i * 0.35, 0.11, 2.09, 0.054);
  }
  panel(-0.64, 11.58, -1.6, 3.58, 1.1, "#bb2231", "HAOFADA").rotation.y =
    Math.PI;
  panel(-2.49, 11.58, -0.28, 2.47, 1.1, "#bb2231", "好發達").rotation.y =
    -Math.PI / 2;
  for (const x of [-2.52, -0.91, 0.91, 2.52]) {
    const z = Math.abs(x) > 2 ? 2.73 : 2.94;
    box(iron, x, 3.08, z, 0.08, 0.29, 0.08);
    rod(iron, x, 2.94, z, 0.23, 0.18, 0.23);
    panel(x, 2.86, z + 0.127, 0.175, 0.053, "#ffe6aa", " ");
    glow(x, 2.84, z + 0.17, 1.12, 0.96);
  }
  for (const x of [-2.39, 0, 2.39]) {
    panel(x, 2.63, -2.29, 1.82, 0.05, "#ffdf96", " ");
    glow(x, 2.57, -2.04, 2.6, 0.6);
    shadow(x, 0.012, -1.54, 3, 1.4);
  }
  lamp(0.05, 2.3, -1.4, 9);
  lamp(3.99, 4.09, 1.12, 3);
  glow(4.01, 4.3, 0.8, 2, 0.48);
  glow(-0.52, 3.47, 3.01, 4.5, 0.17);
  shadow(3.49, 0.011, -0.36, 2.63, 7.6);
  shadow(-2.64, 0.011, 1.17, 2.6, 3);
  shadow(0.52, 0.013, 2.13, 3.6, 1.66);
  shadow(2.33, 7.32, 0.68, 3.65, 5.46);
  // Upper gallery, service balcony and rooftop marquee
  box(iron, 0, 7.06, 0, 6.94, 0.13, 5.52);
  soft(ivory, 0, 7.2, 0, 7.08, 0.22, 5.66);
  for (const x of [-3.42, 3.42]) box(steel, x, 7.71, 0, 0.045, 0.05, 5.51);
  for (const z of [-2.71, 2.71]) {
    box(iron, 0, 7.74, z, 6.88, 0.048, 0.05);
    for (let i = -4; i <= 4; i++)
      box(iron, i * 0.85, 7.51, z, 0.044, 0.46, 0.044);
  }
  box(glass, -0.64, 8.96, -0.41, 4.41, 3.29, 4.08);
  rod(iron, -0.64, 8.97, 1.67, 2.26, 0.21, 2.26, 0, Math.PI / 2);
  for (let i = -8; i <= 8; i++)
    box(
      0x35455b,
      -0.64,
      8.97 + i * 0.118,
      1.81,
      Math.sqrt(1.16 - (i * 0.118) ** 2) * 2,
      0.032,
      0.08,
    );
  for (let i = -13; i <= 13; i++) {
    const x = i * 0.164,
      gap = Math.sqrt(Math.max(0, 1.32 - x * x)),
      h = 1.63 - gap;
    for (const sign of [-1, 1])
      box(teal, x - 0.64, 8.97 + sign * (gap + h / 2), 1.8, 0.087, h, 0.425);
  }
  for (let i = -8; i <= 8; i++)
    box(teal, 1.62, 8.94, -0.41 + i * 0.236, 0.17, 3.28, 0.069);
  for (let i = -4; i <= 4; i++)
    box(0x33515c, 1.69, 8.94 + i * 0.312, -0.41, 0.08, 0.043, 4.03);
  for (const y of [7.55, 10.33]) box(teal, 1.78, y, -0.41, 0.16, 0.11, 4.12);
  box(ivory, -0.64, 10.69, -0.28, 4.86, 0.25, 4.64);
  for (let i = 0; i < 20; i++)
    box(0xf6e5d2, -2.95 + i * 0.243, 10.71, 2.06, 0.231, 0.26, 0.085);
  for (const s of [-1, 1]) {
    box(red, -0.64, 11.59, -0.28 + s * 1.24, 3.65, 1.14, 0.13);
    box(red, -0.64 + s * 1.77, 11.59, -0.28, 0.13, 1.14, 2.53);
    for (const k of [-1, 1])
      box(iron, -0.64 + s * 1.84, 11.54, -0.28 + k * 1.32, 0.074, 1.48, 0.074);
    for (const y of [11, 12.18]) {
      box(iron, -0.64, y, -0.28 + s * 1.32, 3.68, 0.07, 0.07);
      box(iron, -0.64 + s * 1.84, y, -0.28, 0.07, 0.07, 2.64);
    }
  }
  panel(-0.64, 11.58, 1.035, 3.58, 1.1, "#bb2231", "HAOFADA");
  panel(1.205, 11.58, -0.28, 2.47, 1.1, "#bb2231", "好發達", true);
  shadow(-0.62, 10.82, -0.4, 5.2, 4.2);
  glow(-0.55, 11.6, 1.18, 3, 0.22);
  for (const x of [-2.91, 2.86]) {
    for (let i = 0; i < 8; i++)
      box(steel, x, 4.47 + i * 0.308, 2.685, 0.042, 0.304, 0.04);
  }
  for (const z of [-1.34, 0.67]) {
    box(steel, 3.43, 6.58, z, 0.15, 0.75, 1.72);
    box(glass, 3.52, 6.58, z, 0.1, 0.66, 1.6);
    for (let i = -2; i <= 2; i++)
      box(teal, 3.6, 6.58, z + i * 0.36, 0.05, 0.66, 0.048);
  }
  // Clusters of small facets with warm tips and shaded undersides
  function cherry(x: number, y: number, z: number, s: number) {
    const bark = 0x573540;
    soft(iron, x, y + 0.18 * s, z, 1.18 * s, 0.36 * s, 1.18 * s);
    rod(bark, x, y + 1.42 * s, z, 0.22 * s, 2.7 * s, 0.22 * s);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        r = i < 8 ? 0.8 : 0.28,
        h = i < 8 ? 2.63 + rand() * 0.45 : 3.44;
      const dx = Math.cos(a) * r,
        dz = Math.sin(a) * r;
      rod(
        bark,
        x + 0.5 * s * dx,
        y + (h - 0.64) * s,
        z + 0.5 * s * dz,
        0.107 * s,
        1.53 * s,
        0.107 * s,
        -dx * 0.7,
        dz * 0.7,
      );
      for (let j = 0; j < 68; j++) {
        const b = rand() * 6.28,
          f = rand() * 2 - 1,
          l = 0.69 * Math.cbrt(rand()),
          u = l * Math.sqrt(1 - f * f);
        const width = s * (0.12 + rand() * 0.19);
        const tone = [0x93234e, 0xd14b72, 0xef749a, 0xff97b0, 0xffc4ce][
          Math.max(0, Math.min(4, Math.floor(1 + f * 1.9 + rand() * 2.3)))
        ];
        box(
          tone,
          x + s * (dx + u * Math.sin(b)),
          y + s * (h + f * l * 0.87),
          z + s * (dz + u * Math.cos(b)),
          width,
          width * 0.92,
          width,
          rand() * 0.58,
          rand() * 0.63,
          rand() * 3,
        );
      }
    }
  }
  cherry(-4.27, 0, 1.6, 1.28);
  cherry(2.49, 7.29, 1.58, 0.71);
  cherry(4.61, 0, -2.99, 0.9);
  for (let i = 0; i < 80; i++)
    box(
      0xee88a5,
      (rand() - 0.5) * 9.8,
      0.014,
      2.92 + rand() * 0.5,
      0.07,
      0.01,
      0.045,
      0,
      0,
      rand() * 3,
    );
  for (const group of [streetParts, serviceParts]) {
    for (const [geometry, parts] of group) {
      const batch = new T.InstancedMesh(geometry, stone, parts.length);
      parts.forEach((p, i) => {
        batch.setMatrixAt(i, p.matrix);
        batch.setColorAt(i, p.color);
      });
      batch.castShadow = batch.receiveShadow = true;
      if (group === serviceParts) batch.layers.enable(workshopLayers.mechanic);
      scene.add(batch);
    }
  }
  const sun = new T.DirectionalLight(0xffe5ca, 2.18);
  sun.position.set(-7, 16, 8);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -10,
    right: 10,
    bottom: -10,
    top: 10,
    near: 0.2,
    far: 40,
  });
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.00019;
  sun.shadow.radius = 4;
  const rim = new T.DirectionalLight(0x92b8ff, 1.51);
  rim.position.set(4, 7, -6);
  const sky = new T.HemisphereLight(0xdbe1ff, 0x9185a0, 0.62);
  scene.add(sun, rim, sky);
  for (const object of scene.children) {
    if (object instanceof T.Light) {
      object.layers.enable(workshopLayers.mechanic);
      object.layers.enable(workshopLayers.mini);
    }
  }
  const updateSky = atmosphere(scene, sun, rim, sky);
  const petals = new T.InstancedMesh(
    new T.SphereGeometry(0.045, 6, 4),
    new T.MeshBasicMaterial({ color: 0xffadbd }),
    38,
  );
  scene.add(petals);
  return (time: number, weather: Conditions) => {
    updateSky(time, weather);
    mini.userData.sky.value =
      0.35 + weather.daylight * (0.65 - weather.clouds * 0.22);
    petals.visible = !weather.rain;
    actor.update(time);
    feet.position.x = actor.root.position.x;
    for (let i = 0; i < petals.count; i++) {
      const f = ((time / 12) * ((i % 2) + 1) + i * 0.618) % 1,
        b = i * 92 + f * 6.283;
      m.position.set(
        (i % 3 ? 2.75 : -4.12) +
          Math.sin(i * 75) +
          (0.32 + Math.min(weather.wind, 10) * 0.08) * Math.sin(b),
        (1 - f) * (i % 3 ? 9.34 : 3.45),
        2.98 + 0.56 * Math.cos(i * 9) + 0.42 * Math.sin(2 * b),
      );
      m.scale.set(1.16, 0.23, 0.75);
      m.rotation.set(b * 4, b, b * 2);
      m.updateMatrix();
      petals.setMatrixAt(i, m.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
  };
}
