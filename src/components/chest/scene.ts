import * as THREE from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BANKS, BENCH_TOP, ROW, VIEW, drawerPlaces, type ChestLayout } from "@/lib/chest";
import model from "@/lib/chest-model.json";

/**
 * The live tool chest. Loaded on demand by ChestStage and drawn only when something moves.
 * The model comes from scripts/chest/build.py; the light and the materials are set here.
 */
export type ChestScene = {
  /** Slides one drawer open and brings the eye over it, or closes everything. */
  open(id: string | null): void;
  /** Pulls a drawer part of the way, 0 to 1, while it is being dragged. */
  pull(id: string, amount: number): void;
  /** Lets a drawer stand out slightly under the pointer or keyboard focus. */
  hint(id: string | null): void;
  /** Lifts a tool out of the open drawer. */
  lift(tool: string | null): void;
  /** Light position, -1 to 1 both ways. */
  light(x: number, y: number): void;
  /** What is under a point of the canvas (in CSS pixels): a tool, or the open drawer around it. */
  pick(x: number, y: number): { tool?: string; tray?: boolean };
  resize(): void;
  setVisible(on: boolean): void;
  /** Resolves once the drawer's tools are loaded. */
  prepare(id: string): Promise<void>;
  dispose(): void;
};

type Spring = { x: number; v: number; to: number };
const spring = (x = 0): Spring => ({ x, v: 0, to: x });
/** Heavy and overdamped: a loaded drawer that slows into a soft stop. */
function step(s: Spring, k: number, c: number, dt: number) {
  s.v += (k * (s.to - s.x) - c * s.v) * dt;
  s.x += s.v * dt;
  if (Math.abs(s.to - s.x) < 0.0004 && Math.abs(s.v) < 0.002) {
    s.x = s.to;
    s.v = 0;
    return false;
  }
  return true;
}

const TRAVEL = 3.85;
const PAINT: Record<string, THREE.MeshPhysicalMaterialParameters> = {
  lacquer: { color: 0x0b0c0e, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1 },
  chrome: { color: 0xe4e6e8, metalness: 1, roughness: 0.1 },
  steel: { color: 0xa9adb2, metalness: 1, roughness: 0.32 },
  "dark-steel": { color: 0x50545a, metalness: 1, roughness: 0.36 },
  aluminium: { color: 0xdfe1e4, metalness: 1, roughness: 0.24 },
  bench: { color: 0xb9bcc0, metalness: 1, roughness: 0.3 },
  red: { color: 0xb30f24, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 },
  "red-grip": { color: 0xb01126, roughness: 0.42 },
  rubber: { color: 0x1b1c1e, roughness: 0.66 },
  brass: { color: 0xd6a656, metalness: 1, roughness: 0.25 },
  ceramic: { color: 0xeeece4, roughness: 0.18, clearcoat: 1 },
  wood: { color: 0xa9713a, roughness: 0.45, clearcoat: 0.4 },
  paper: { color: 0xe9e6db, roughness: 0.85 },
  foam: { color: 0x2d2d2e, roughness: 0.96, envMapIntensity: 0.55 },
  "foam-red": { color: 0xc0142c, roughness: 0.92, envMapIntensity: 0.8 },
  paint: { color: 0xf3f3ef, roughness: 0.5 },
  inside: { color: 0x101113, roughness: 0.8, envMapIntensity: 0.4 },
  glass: { color: 0x0d1f1b, roughness: 0.05, clearcoat: 1 },
  webbing: { color: 0xa81024, roughness: 0.85 },
  "soft-grip": { color: 0x18191b, roughness: 0.52 },
  satin: { color: 0xc6c8cb, metalness: 1, roughness: 0.36 },
  etch: { color: 0x54585d, metalness: 1, roughness: 0.5 },
};
/** The maker's wordmark in one colour, printed or engraved on a tool. */
const LOGO: Record<string, THREE.MeshPhysicalMaterialParameters> = {
  "logo-red": { color: 0xd8142c, roughness: 0.5 },
  "logo-white": { color: 0xf2f2ee, roughness: 0.5 },
  "logo-etch": { color: 0x3c4045, metalness: 0.6, roughness: 0.6 },
};

/** What stands on the bench: part, x, distance behind the drawer fronts, height above the bench. scripts/chest/photo.py repeats it. */
const BOXES: Record<ChestLayout, [string, number, number, number][]> = {
  wide: [["redbox", 6.95, 2.5, 0], ["setcase", 6.6, 2.4, 1.36], ["topchest", 11.9, 2.9, 0]],
  tall: [["redbox", 3.45, 2.6, 0]],
};
const SIGN = { x: 7, y: 9, scale: 1 };

/** The room the metal reflects: street daylight on the left, tubes over the bench, warm track spots. */
function room(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const add = (geometry: THREE.BufferGeometry, colour: THREE.Color, at: [number, number, number], shaded = false) => {
    const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide, vertexColors: shaded, transparent: shaded, blending: shaded ? THREE.AdditiveBlending : THREE.NormalBlending }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  const panel = (w: number, h: number, colour: number, power: number, at: [number, number, number]) =>
    add(new THREE.PlaneGeometry(w, h), new THREE.Color(colour).multiplyScalar(power), at);
  /** A panel that fades out to both sides, so its reflection on lacquer is a streak and not a box. */
  const streak = (w: number, h: number, colour: number, power: number, at: [number, number, number]) => {
    const g = new THREE.PlaneGeometry(w, h, 24, 1);
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill(Math.cos((p.getX(i) / w) * Math.PI) ** 2, i * 3, i * 3 + 3);
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    add(g, new THREE.Color(colour).multiplyScalar(power), at, true);
  };
  const shell = new THREE.SphereGeometry(30, 32, 24);
  const p = shell.attributes.position;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const up = p.getY(i) / 30;
    const v = 0.1 + 0.2 * Math.max(0, up) ** 2 + 0.1 * Math.max(0, -up);
    c.set([v * 0.98, v, v * 1.02], i * 3);
  }
  shell.setAttribute("color", new THREE.BufferAttribute(c, 3));
  scene.add(new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  panel(9, 11, 0xe6efff, 6, [-17, 5, 8]);
  panel(16, 0.7, 0xfffaf0, 14, [0, 13, 5]);
  streak(22, 9, 0xfff3e2, 0.7, [3, 12, -9]);
  // far in front and very tall: the streaks that travel over every drawer as the light moves
  streak(5, 44, 0xf3f6ff, 1.5, [-5.2, -4, 21]);
  streak(0.9, 44, 0xffffff, 3.6, [-3.4, -4, 21]);
  streak(6, 44, 0xffe6c8, 0.7, [6.4, -4, 20]);
  for (const x of [-6, 1, 8]) panel(1, 1, 0xffdcb4, 22, [x, 12, 9]);
  panel(8, 6, 0xffe2c4, 1.6, [17, 3, 5]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(scene, 0.008).texture;
  pmrem.dispose();
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return map;
}

/** Fine grey noise, tiled: foam cells and the tooth of the wall paint. */
function noise(size = 128) {
  const data = new Uint8Array(size * size * 4);
  let seed = 7;
  for (let i = 0; i < size * size; i++) {
    seed = (seed * 16807) % 2147483647;
    const v = 90 + (seed % 140);
    data.set([v, v, v, 255], i * 4);
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Texture coordinates from where a point is, for parts that come without any. */
function layUV(o: THREE.Mesh, at: (v: THREE.Vector3) => [number, number]) {
  o.updateWorldMatrix(true, false);
  const p = o.geometry.attributes.position;
  const v = new THREE.Vector3();
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set(at(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)), i * 2);
  o.geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/** A soft round falloff for the light around the sign. */
function halo(size = 128) {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const d = Math.hypot((i % size) / size - 0.5, Math.floor(i / size) / size - 0.5) * 2;
    const v = 255 * Math.max(0, 1 - d) ** 2.2;
    data.set([v, v, v, 255], i * 4);
  }
  const t = new THREE.DataTexture(data, size, size);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export async function createChest(canvas: HTMLCanvasElement, layout: ChestLayout, onFrame?: () => void): Promise<ChestScene> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
  let ratio = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const env = room(renderer);
  scene.environment = env;
  const grain = noise();
  const trash: { dispose(): void }[] = [env, grain];

  const paint = new Map<string, THREE.MeshPhysicalMaterial>();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const textures = new THREE.TextureLoader();
  const picture = async (url: string) => {
    const t = await textures.loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.flipY = false;
    trash.push(t);
    return t;
  };
  const [chest, cans, signMap, badgeMap, logoMap] = await Promise.all([
    loader.loadAsync("/chest/chest.glb"), loader.loadAsync("/wurth/can.glb"), picture("/chest/sign.webp"), picture("/chest/badge.webp"), picture("/chest/logo.webp"),
  ]);

  const material = (name: string) => {
    let m = paint.get(name);
    if (!m) {
      const onTop = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 };
      m = name === "logo-badge" ? new THREE.MeshPhysicalMaterial({ map: badgeMap, roughness: 0.5, metalness: 0, emissive: 0xffffff, emissiveMap: badgeMap, emissiveIntensity: 0.28, ...onTop })
        : LOGO[name] ? new THREE.MeshPhysicalMaterial({ ...LOGO[name], map: logoMap, ...onTop })
        : new THREE.MeshPhysicalMaterial(PAINT[name] ?? PAINT.steel);
      m.name = name;
      paint.set(name, m);
      trash.push(m);
    }
    return m;
  };
  const dress = (root: THREE.Object3D) => {
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const old = o.material as THREE.Material;
      o.material = material(old.name);
      old.dispose();
      o.castShadow = old.name !== "paint" && !old.name.startsWith("logo-");
      o.receiveShadow = true;
      trash.push(o.geometry);
    });
    return root;
  };

  const parts = new Map<string, THREE.Object3D>();
  // compression keeps each part's offset on its own node, so parts are moved by a group around them
  for (const child of [...chest.scene.children]) parts.set(child.name, new THREE.Group().add(dress(child)));

  // the room
  const wallPaint = new THREE.MeshStandardMaterial({ color: 0x5d6267, roughness: 0.94, bumpMap: grain, bumpScale: 0.35, envMapIntensity: 0.5, dithering: true });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(90, 40), wallPaint);
  grain.repeat.set(30, 14);
  wall.position.set(0, 14, -4.9);
  wall.receiveShadow = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 30), new THREE.MeshStandardMaterial({ color: 0x4b4c4d, roughness: 0.62, envMapIntensity: 0.6, dithering: true }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, 9);
  ground.receiveShadow = true;
  scene.add(wall, ground);
  trash.push(wall.geometry, wallPaint, ground.geometry, ground.material);

  const top = (layout === "wide" ? 1 : 2) * model.bankHeight;
  for (const [i, at] of BANKS[layout].entries()) {
    const bank = i ? parts.get("bank")!.clone() : parts.get("bank")!;
    bank.position.set(at.x, at.y, 0);
    // the dark inside of the cabinet, so no light shows through the gaps between drawers
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(model.bankWidth - 0.16, model.bankHeight - 0.1), new THREE.MeshBasicMaterial({ color: 0x030303 }));
    dark.position.set(at.x, at.y + model.bankHeight / 2, -0.15);
    scene.add(bank, dark);
    trash.push(dark.geometry, dark.material);
  }
  const bench = parts.get("bench")!;
  const brushed = grain.clone();
  brushed.repeat.set(0.1, 11);
  brushed.needsUpdate = true;
  trash.push(brushed);
  bench.traverse((o) => {
    if (o instanceof THREE.Mesh) layUV(o, (v) => [v.x / 6, (v.z + v.y) / 6]);
  });
  Object.assign(material("bench"), { roughnessMap: brushed, roughness: 0.5, bumpMap: brushed, bumpScale: 0.03 });
  bench.position.y = top;
  scene.add(bench);
  for (const [name, x, back, up] of BOXES[layout]) {
    const box = parts.get(name)!;
    box.position.set(x, top + BENCH_TOP + up, -back);
    scene.add(box);
  }
  // the row of cans; the walk down the page ends right in front of it
  const row = cans.scene;
  row.position.set(ROW[layout].x, top + BENCH_TOP, ROW[layout].z);
  row.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    trash.push(o.geometry, o.material as THREE.Material);
    const { map } = o.material as THREE.MeshStandardMaterial;
    if (map) {
      map.anisotropy = 8;
      trash.push(map);
    }
  });
  scene.add(row);
  if (layout === "wide") {
    const sign = new THREE.Group();
    const face = parts.get("signface")!.children[0];
    if (!(face instanceof THREE.Mesh)) throw new Error("sign face missing");
    face.material = new THREE.MeshBasicMaterial({ map: signMap, toneMapped: false }); // lit from inside: its own colours
    face.castShadow = false;
    trash.push(face.material);
    sign.add(parts.get("sign")!, parts.get("signface")!);
    sign.position.set(SIGN.x, SIGN.y, -4.82);
    sign.scale.setScalar(SIGN.scale);
    scene.add(sign);
    // the glow of the lit sign on the wall behind it
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(11, 10), new THREE.MeshBasicMaterial({ map: halo(), color: 0xffe9d2, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.set(SIGN.x, SIGN.y, -4.86);
    scene.add(glow);
    trash.push(glow.geometry, glow.material, glow.material.map!);
  }

  // light: one shadow-casting key that follows the pointer a little, and three pools on the wall
  const key = new THREE.DirectionalLight(0xfafcff, 2.4);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(layout === "wide" ? 2048 : 1536);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.018;
  Object.assign(key.shadow.camera, { left: -15, right: 17, top: 12, bottom: -11, near: 1, far: 60 });
  scene.add(key, key.target);
  key.target.position.set(0, VIEW[layout].middle, 0);
  for (const [x, power] of layout === "wide" ? ([[-6.5, 80], [1.4, 70], [SIGN.x, 250]] as const) : ([[-1, 190]] as const)) {
    const spot = new THREE.SpotLight(0xfff3e6, power, 0, 0.72, 1, 1.7);
    spot.position.set(x, top + 9.5, 4);
    spot.target.position.set(x, top + 2.4, -4.9);
    scene.add(spot, spot.target);
  }
  scene.add(new THREE.HemisphereLight(0xf0f4f8, 0x4d4d4e, 0.75));

  // drawers
  type Tool = { key: string; ob: THREE.Object3D; s: Spring; y: number };
  type Drawer = { id: string; group: THREE.Group; s: Spring; tools: Tool[]; loading?: Promise<void>; y: number; x: number; h: number; lift: number };
  const drawers = new Map<string, Drawer>();
  for (const place of drawerPlaces(layout)) {
    const group = new THREE.Group();
    group.add(parts.get(`drawer-${place.id}`)!);
    group.position.set(place.x, place.y, 0);
    scene.add(group);
    drawers.set(place.id, { ...place, group, s: spring(), tools: [], lift: model.drawers.find((d) => d.id === place.id)!.lift });
  }

  let gone = false;
  function prepare(id: string) {
    const d = drawers.get(id)!;
    d.loading ??= Promise.all([loader.loadAsync(`/chest/tray-${id}.glb`), textures.loadAsync(`/chest/shade-${id}.webp`)]).then(([tray, shade]) => {
      if (gone) return shade.dispose();
      shade.flipY = false;
      shade.channel = 0;
      trash.push(shade);
      const holder = new THREE.Group();
      holder.position.y = d.lift;
      for (const child of [...tray.scene.children]) {
        dress(child);
        const flat = child.name.startsWith("foam") || child.name.startsWith("floor") || child.name.startsWith("plate");
        if (flat) {
          child.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return;
            // one shade picture, taken from straight above, laid over the foam by position
            layUV(o, (v) => [v.x / 6.96 + 0.5, (2.1 + v.z) / 4.2 + 0.5]);
            const m = (o.material as THREE.MeshPhysicalMaterial).clone();
            m.map = shade;
            m.color.multiplyScalar(1.95);
            m.bumpMap = foamGrain;
            m.bumpScale = 0.7;
            if (m.name === "foam-red") {
              m.map = null;
              m.aoMap = shade;
              m.aoMapIntensity = 0.85;
              m.color.set(PAINT["foam-red"].color as number);
            }
            o.material = m;
            trash.push(m);
          });
        } else {
          d.tools.push({ key: child.name.replace(/^tool-/, "").replace(/\d+$/, ""), ob: child, s: spring(d.s.x > 0.05 ? 0.5 : 0), y: child.position.y });
        }
        holder.add(child);
      }
      d.group.add(holder);
      dirty();
    });
    return d.loading;
  }
  const foamGrain = grain.clone();
  foamGrain.repeat.set(9, 5.4);
  foamGrain.needsUpdate = true;
  trash.push(foamGrain);

  // the eye
  const view = VIEW[layout];
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 90);
  const closed = { at: new THREE.Vector3(0, view.middle + view.rise, view.distance), to: new THREE.Vector3(0, view.middle, 0) };
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(view.height / 2 / Math.hypot(view.rise, view.distance)));
  const focus = spring();
  const sway = { x: spring(), y: spring() };
  const at = new THREE.Vector3();
  const to = new THREE.Vector3();
  const over = { at: closed.at.clone(), to: closed.to.clone(), from: null as null | { at: THREE.Vector3; to: THREE.Vector3 }, slide: spring(1) };
  let width = 1;
  let height = 1;
  let active: string | null = null;
  let hinted: string | null = null;
  let dragged: { id: string; amount: number } | null = null;
  let lifted: string | null = null;

  /** Eye position above one open drawer, so its tray fills the part of the stage beside the text. */
  function above(d: Drawer) {
    const share = layout === "wide" ? 0.6 : 0.97;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const across = 7.7 / share / (2 * tan * (width / height));
    const down = 5.3 / (layout === "wide" ? 0.86 : 0.5) / (2 * tan);
    const far = Math.max(across, down);
    const target = new THREE.Vector3(d.x, d.y + d.h - 0.35, TRAVEL - 1.95);
    const dir = new THREE.Vector3(0, 0.885, 0.465).normalize();
    return { at: target.clone().addScaledVector(dir, far), to: target };
  }

  function place() {
    const t = focus.x;
    const goal = { at: over.at, to: over.to };
    at.lerpVectors(closed.at, goal.at, t);
    to.lerpVectors(closed.to, goal.to, t);
    at.x += sway.x.x * (0.75 - 0.35 * t);
    at.y += sway.y.x * -(0.45 - 0.2 * t);
    camera.position.copy(at);
    camera.lookAt(to);
    // move the picture aside for the text panel instead of turning the eye
    const dx = layout === "wide" ? 0.185 * t : 0;
    const dy = layout === "tall" ? 0.255 * t : 0;
    if (t > 0) camera.setViewOffset(width, height, dx * width, dy * height, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    key.position.set(-7 + sway.x.x * 6, view.middle + 11 - sway.y.x * 3, 12);
    scene.environmentRotation.set(sway.y.x * 0.1, sway.x.x * 0.34, 0);
  }

  let frame = 0;
  let last = 0;
  let visible = true;
  let slow = 0;
  function tick(now: number) {
    frame = 0;
    if (gone || !visible) return;
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016);
    if (last && now - last > 40 && now - last < 200) slow++;
    last = now;
    if (slow > 24 && ratio > 1.25) {
      // a slow device: fewer pixels rather than a stutter
      ratio = Math.max(1.25, ratio * 0.75);
      slow = 0;
      resize();
    }
    let moving = false;
    for (let i = 0; i < 3; i++) {
      const h = dt / 3;
      moving = step(focus, 30, 11.6, h) || moving;
      moving = step(sway.x, 40, 13, h) || moving;
      moving = step(sway.y, 40, 13, h) || moving;
      for (const d of drawers.values()) {
        const drag = dragged?.id === d.id ? dragged.amount : null;
        d.s.to = drag ?? (d.id === active ? 1 : d.id === hinted && !active ? 0.045 : 0);
        moving = step(d.s, drag === null ? 44 : 150, drag === null ? 14 : 24, h) || moving;
        for (const tool of d.tools) {
          tool.s.to = d.id === active && tool.key === lifted ? 1 : 0;
          moving = step(tool.s, 90, 13, h) || moving;
        }
      }
    }
    for (const d of drawers.values()) {
      d.group.position.z = d.s.x * TRAVEL;
      for (const t of d.tools) {
        const s = t.s.x;
        t.ob.position.y = t.y + s * 0.85;
        t.ob.rotation.x = s * 0.42;
        t.ob.visible = d.s.x > 0.001;
      }
    }
    place();
    renderer.render(scene, camera);
    onFrame?.();
    if (moving) dirty();
    else last = 0;
  }
  function dirty() {
    if (!frame && !gone && visible) frame = requestAnimationFrame(tick);
  }
  function resize() {
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    if (active) Object.assign(over, above(drawers.get(active)!));
    dirty();
  }

  const ray = new THREE.Raycaster();
  resize();
  place();
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);

  return {
    open(id) {
      active = id;
      dragged = null;
      lifted = null;
      if (id) {
        const d = drawers.get(id)!;
        void prepare(id);
        Object.assign(over, above(d));
      }
      focus.to = id ? 1 : 0;
      dirty();
    },
    pull(id, amount) {
      dragged = { id, amount: Math.max(0, Math.min(1, amount)) };
      void prepare(id);
      if (!active) {
        Object.assign(over, above(drawers.get(id)!));
        focus.to = dragged.amount * 0.55;
      }
      dirty();
    },
    hint(id) {
      hinted = id;
      dirty();
    },
    lift(tool) {
      if (lifted === tool) return;
      lifted = tool;
      dirty();
    },
    light(x, y) {
      sway.x.to = x;
      sway.y.to = y;
      dirty();
    },
    pick(x, y) {
      const d = active && drawers.get(active);
      if (!d) return {};
      ray.setFromCamera(new THREE.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
      const hit = ray.intersectObject(d.group, true)[0]?.object;
      for (let o: THREE.Object3D | null = hit ?? null; o; o = o.parent) {
        const tool = d.tools.find((t) => t.ob === o);
        if (tool) return { tool: tool.key, tray: true };
      }
      return { tray: !!hit && !hit.parent?.name.startsWith("drawer-") && !hit.name.startsWith("drawer-") };
    },
    resize,
    setVisible(on) {
      visible = on;
      if (on) dirty();
    },
    prepare,
    dispose() {
      gone = true;
      cancelAnimationFrame(frame);
      trash.forEach((t) => t.dispose());
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}
