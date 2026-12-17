"use client";
import { useEffect, useRef, useState } from "react";
import type * as THREE from "three";

export function StudioModel({
  occupied,
  count,
}: {
  occupied: string;
  count: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    const root = ref.current!;
    let active = true;
    let cleanup: (() => void) | undefined;
    Promise.all([
      import("three"),
      import("three/addons/geometries/RoundedBoxGeometry.js"),
    ])
      .then(([T, { RoundedBoxGeometry }]) => {
        if (!active) return;
        const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = T.PCFShadowMap;
        root.appendChild(renderer.domElement);
        const scene = new T.Scene();
        const camera = new T.OrthographicCamera(-7, 7, 5, -5, 0.1, 100);
        const world = new T.Group();
        scene.add(world);
        const red = 0xf12930,
          ink = 0x242932,
          steel = 0x8392a5,
          white = 0xfffaf4,
          skin = 0xffbb88,
          yellow = 0xffbc2e;
        const mats = new Map<number, THREE.MeshStandardMaterial>();
        const shapes = new Set<THREE.BufferGeometry>();
        const ball = new T.SphereGeometry(1, 22, 14);
        const ring = new T.TorusGeometry(0.34, 0.105, 12, 32);
        function group(
          parent: THREE.Object3D,
          x: number,
          y: number,
          z: number,
        ) {
          const g = new T.Group();
          g.position.set(x, y, z);
          parent.add(g);
          return g;
        }
        function part(
          parent: THREE.Object3D,
          shape: THREE.BufferGeometry,
          color: number,
          x: number,
          y: number,
          z: number,
        ) {
          if (!mats.has(color))
            mats.set(
              color,
              new T.MeshStandardMaterial({ color, roughness: 0.65 }),
            );
          shapes.add(shape);
          const m = new T.Mesh(shape, mats.get(color));
          m.position.set(x, y, z);
          m.castShadow = m.receiveShadow = true;
          parent.add(m);
          return m;
        }
        function box(
          p: THREE.Object3D,
          c: number,
          x: number,
          y: number,
          z: number,
          w: number,
          h: number,
          d: number,
          r = 0.035,
        ) {
          return part(p, new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z);
        }
        function oval(
          p: THREE.Object3D,
          c: number,
          x: number,
          y: number,
          z: number,
          w: number,
          h: number,
          d: number,
        ) {
          const m = part(p, ball, c, x, y, z);
          m.scale.set(w, h, d);
          return m;
        }
        box(world, ink, 0, -0.26, 0, 11.5, 0.48, 6.4, 0.18);
        for (let i = 0; i < 8; i++)
          for (let j = 0; j < 5; j++)
            box(
              world,
              (i + j) % 2 ? 0xbac1c9 : 0xd0d4dd,
              (i - 3.5) * 1.4,
              0,
              (j - 2) * 1.23,
              1.39,
              0.07,
              1.22,
            );
        box(world, 0x343a45, 0, 1.55, -3, 11.45, 3.3, 0.26);
        box(world, red, 0, 2.7, -2.84, 11.38, 0.18, 0.12);
        for (const x of [-5.5, -1.85, 1.85, 5.5])
          box(world, ink, x, 1.7, -2.75, 0.21, 3.52, 0.4);
        const heads: THREE.Group[] = [],
          arms: THREE.Group[] = [];
        for (let i = 0; i < 3; i++) {
          const bay = group(world, (i - 1) * 3.68, 0, 0);
          box(bay, white, 0, 3.13, -2.76, 2.55, 0.12, 0.26);
          box(bay, red, -0.5, 0.7, -2.32, 2.09, 1.3, 0.86, 0.07);
          for (let j = 0; j < 4; j++)
            box(bay, ink, -0.5, 0.35 + j * 0.28, -1.88, 1.78, 0.065, 0.08);
          box(bay, ink, -0.5, 1.4, -2.32, 2.23, 0.14, 0.98);
          for (let j = 0; j < 4; j++) {
            box(
              bay,
              [white, yellow, red, steel][j],
              -1.11 + j * 0.37,
              1.72,
              -2.25,
              0.24,
              0.49,
              0.27,
            );
            box(bay, ink, -1.11 + j * 0.37, 2, -2.25, 0.12, 0.11, 0.17);
          }
          for (let k = 0; k < 3; k++)
            part(bay, ring, ink, 1.1, 0.2 + k * 0.24, -2.24).rotation.x =
              Math.PI / 2;
          box(bay, 0x4b5159, 0, 0.12, 0.38, 3.22, 0.16, 3.6, 0.12);
          for (const side of [-1, 1])
            box(bay, yellow, side * 1.5, 0.21, 0.38, 0.07, 0.025, 3.3);
          const busy = occupied[i] !== "0";
          const paused = occupied[i] === "2";
          box(
            bay,
            paused ? yellow : busy ? red : 0x1fd891,
            0,
            0.13,
            2.18,
            2.8,
            0.11,
            0.05,
          );
          if (!busy) continue;
          const bike = group(bay, -0.58, 0.23, 0.25);
          bike.rotation.y = -1.03;
          const paint = [red, 0x88cfef, yellow][i];
          for (const x of [-0.94, 0.94]) {
            part(bike, ring, ink, x, 0.45, 0);
            oval(bike, steel, x, 0.45, 0, 0.26, 0.26, 0.13);
            oval(bike, ink, x, 0.45, 0, 0.1, 0.1, 0.18);
          }
          box(bike, ink, 0, 0.58, 0, 1.9, 0.19, 0.63);
          oval(bike, paint, -0.68, 0.94, 0, 0.75, 0.52, 0.44);
          box(bike, ink, -0.56, 1.37, 0, 1.38, 0.25, 0.88, 0.12);
          box(bike, paint, 0.72, 1, 0, 0.33, 1.25, 0.7, 0.15).rotation.z = 0.35;
          oval(bike, paint, 0.93, 0.86, 0, 0.5, 0.15, 0.27);
          box(bike, ink, 0.46, 1.79, 0, 0.15, 0.12, 1.19);
          oval(bike, paint, 0.56, 1.77, 0, 0.35, 0.29, 0.37);
          oval(bike, 0xffefbb, 0.8, 1.8, 0, 0.13, 0.214, 0.23);
          for (const z of [-0.49, 0.49]) {
            box(bike, steel, 0.46, 1.99, z, 0.04, 0.39, 0.04);
            oval(bike, ink, 0.46, 2.19, z, 0.075, 0.14, 0.15);
          }
          const human = group(bay, 0.94, 0.23, 1.24);
          human.rotation.y = -0.14;
          for (const side of [-1, 1]) {
            oval(human, ink, side * 0.19, 0.13, 0.08, 0.19, 0.16, 0.27);
            box(human, ink, side * 0.19, 0.36, 0, 0.29, 0.45, 0.33, 0.1);
            const arm = group(human, 0.39 * side, 0.92, 0);
            if (!paused) arms.push(arm);
            oval(arm, red, 0, -0.14, 0, 0.16, 0.27, 0.17);
            oval(arm, ink, 0, -0.42, 0, 0.15, 0.17, 0.15);
          }
          box(human, red, 0, 0.79, 0, 0.76, 0.76, 0.54, 0.18);
          box(human, ink, 0, 0.71, 0.27, 0.52, 0.4, 0.07);
          for (const s of [-1, 1])
            box(human, ink, 0.18 * s, 0.98, 0.25, 0.095, 0.36, 0.07);
          const head = group(human, 0, 1.59, 0);
          head.rotation.x = -0.29;
          heads.push(head);
          oval(head, skin, 0, 0, 0, 0.57, 0.54, 0.53);
          for (const s of [-1, 1]) {
            oval(head, ink, s * 0.202, 0.01, 0.499, 0.054, 0.087, 0.044);
            oval(head, white, s * 0.202, 0.047, 0.535, 0.018, 0.021, 0.011);
            oval(head, 0xf68072, s * 0.314, -0.104, 0.437, 0.086, 0.043, 0.032);
            oval(head, skin, s * 0.56, -0.013, 0, 0.1, 0.14, 0.1);
          }
          oval(head, ink, 0, -0.137, 0.51, 0.066, 0.029, 0.015);
          oval(head, ink, 0, 0.1, -0.17, 0.592, 0.54, 0.48);
          oval(head, paused ? yellow : red, 0, 0.36, 0, 0.625, 0.38, 0.6);
          oval(head, paused ? yellow : red, 0, 0.282, 0.429, 0.63, 0.067, 0.41);
          for (const x of [-0.12, 0, 0.12])
            box(head, white, x, 0.467, 0.57, 0.058, 0.171, 0.042).rotation.z =
              -0.3;
        }
        scene.add(new T.HemisphereLight(0xfffaff, 0xb4b1c5, 2));
        const light = new T.DirectionalLight(0xfff4e2, 2.35);
        light.position.set(3, 9, 5);
        light.castShadow = true;
        light.shadow.mapSize.set(1024, 1024);
        Object.assign(light.shadow.camera, {
          left: -8,
          right: 8,
          top: 8,
          bottom: -8,
        });
        light.shadow.normalBias = 0.025;
        scene.add(light);
        let angle = 0.17;
        let dirty = true;
        function resize() {
          dirty = true;
          const w = root.clientWidth,
            h = root.clientHeight;
          const width = Math.max(13.5, (9 * w) / h);
          camera.left = -width / 2;
          camera.right = width / 2;
          camera.top = (width * h) / w / 2;
          camera.bottom = -camera.top;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
        const observer = new ResizeObserver(resize);
        observer.observe(root);
        resize();
        const reduce = matchMedia("(prefers-reduced-motion: reduce)");
        const move = (e: PointerEvent) => {
          if (e.buttons) {
            dirty = true;
            angle = Math.max(
              -0.68,
              Math.min(0.68, angle - e.movementX * 0.009),
            );
          }
        };
        root.addEventListener("pointermove", move);
        let last = -100;
        renderer.setAnimationLoop((t) => {
          if (t - last < 40 || (reduce.matches && !dirty)) return;
          dirty = false;
          last = t;
          const phase = reduce.matches ? 0 : t * 0.003;
          heads.forEach(
            (head, i) => (head.rotation.z = 0.08 * Math.sin(phase + i)),
          );
          arms.forEach(
            (arm, i) =>
              (arm.rotation.x =
                i % 2 ? -0.25 : -1.1 + 0.45 * Math.sin(phase * 2 + i)),
          );
          camera.position.set(Math.sin(angle) * 15, 8.6, Math.cos(angle) * 15);
          camera.lookAt(0, 1.35, 0);
          renderer.render(scene, camera);
        });
        cleanup = () => {
          renderer.setAnimationLoop(null);
          observer.disconnect();
          root.removeEventListener("pointermove", move);
          shapes.forEach((g) => g.dispose());
          mats.forEach((m) => m.dispose());
          light.shadow.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };
      })
      .catch(() => {
        if (active) setFallback(true);
      });
    return () => {
      active = false;
      cleanup?.();
    };
  }, [occupied]);
  return (
    <div
      className="diorama"
      ref={ref}
      role="img"
      aria-label={"3D 車行，" + count + " 個工位施工中"}
    >
      <b>HFD　/　STUDIO 03</b>
      {fallback ? (
        <p>此裝置無法顯示 3D，請參考工位清單。</p>
      ) : (
        <small>↔ 拖曳查看工位</small>
      )}
    </div>
  );
}
