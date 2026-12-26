"use client";
import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { workshop } from "./Workshop";

const views = ["全景", "正面", "看店長"];
const angles = [0.58, 0, -0.145];
export default function Island() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, select] = useState(0),
    [paused, pause] = useState(false),
    [state, set] = useState("loading");
  const control = useRef({
    view: 0,
    angle: angles[0],
    paused: false,
    reduced: false,
  });
  useEffect(() => {
    const canvas = ref.current!,
      cmd = control.current;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    function preference() {
      cmd.reduced = media.matches;
      cmd.paused = media.matches;
      pause(cmd.paused);
    }
    preference();
    const logo = new Image();
    logo.src = "/assets/sign.svg";
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    let renderer: T.WebGLRenderer | undefined,
      frame = 0,
      disposed = false;
    const lost = () => {
      cancelAnimationFrame(frame);
      set("fallback");
    };
    async function start() {
      await logo.decode();
      if (disposed) return;
      renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.shadowMap.type = T.PCFShadowMap;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      const animate = workshop(scene, logo);
      let angle = angles[0],
        zoom = 0,
        t = 4,
        previous = 0,
        w = 0,
        h = 0;
      function loop(now: number) {
        if (!renderer || disposed) return;
        frame = requestAnimationFrame(loop);
        if (now - previous < 31) return;
        const dt = Math.min(0.1, (now - previous) / 1000);
        previous = now;
        const target = cmd.view === 2 ? 1 : 0;
        const resize = w !== canvas.clientWidth || h !== canvas.clientHeight;
        if (resize) {
          w = canvas.clientWidth;
          h = canvas.clientHeight;
          renderer.setPixelRatio(Math.min(2, devicePixelRatio));
          renderer.setSize(w, h, false);
        }
        if (!w || !h) return;
        const still =
          Math.abs(target - zoom) + Math.abs(cmd.angle - angle) < 0.0002;
        if (cmd.paused && still && !resize) return;
        const blend = cmd.reduced || still ? 1 : 1 - Math.exp(-dt * 6);
        angle += (cmd.angle - angle) * blend;
        zoom += (target - zoom) * blend;
        if (!cmd.paused) t += dt;
        animate(t);
        const ratio = w / h;
        const span = T.MathUtils.lerp(
          Math.max(17.68, 14.25 / ratio),
          Math.max(4.18, 5.32 / ratio),
          zoom,
        );
        const y = 4.72 - 3.42 * zoom,
          z = 0.5 + 1.53 * zoom;
        camera.left = (-span * ratio) / 2;
        camera.right = -camera.left;
        camera.top = span / 2;
        camera.bottom = -camera.top;
        camera.position.set(
          Math.sin(angle) * 22,
          y + 7.46 - 1.24 * zoom,
          z + Math.cos(angle) * 22,
        );
        camera.lookAt(0, y, z);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
      }
      loop(performance.now() + 32);
      set("ready");
    }
    canvas.addEventListener("webglcontextlost", lost);
    media.addEventListener("change", preference);
    start().catch(() => {
      if (!disposed) lost();
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      media.removeEventListener("change", preference);
      canvas.removeEventListener("webglcontextlost", lost);
      scene.traverse((o) => {
        if (o instanceof T.Light) o.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
        if (o instanceof T.Mesh || o instanceof T.Sprite) {
          o.geometry.dispose();
          for (const mat of [o.material].flat()) {
            mat.map?.dispose();
            mat.dispose();
          }
        }
      });
      renderer?.dispose();
    };
  }, []);
  return (
    <section className="miniature" data-state={state}>
      <h1>
        好發達車業 <small>天母東路 8 巷 99 號</small>
      </h1>
      <canvas
        ref={ref}
        aria-label="好發達微縮機車行，可左右拖曳轉動"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const c = control.current,
            limit = c.view === 2 ? 0.46 : 1.19;
          c.angle = T.MathUtils.clamp(
            c.angle - e.movementX * 0.007,
            -limit,
            limit,
          );
        }}
      />
      {state === "ready" ? (
        <div className="mini-controls">
          {views.map((label, i) => (
            <button
              key={label}
              aria-pressed={view === i}
              onClick={() => {
                select(i);
                control.current.view = i;
                control.current.angle = angles[i];
              }}
            >
              {label}
            </button>
          ))}
          <button
            aria-label={paused ? "播放" : "暫停"}
            onClick={() => {
              control.current.paused = !paused;
              pause(!paused);
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden
            >
              <path
                d={paused ? "M3 1L15 8L3 15Z" : "M3 2H6V14H3ZM10 2H13V14H10Z"}
              />
            </svg>
          </button>
        </div>
      ) : (
        <span role="status">
          {state === "loading" ? "準備開店中…" : "靜態預覽"}
        </span>
      )}
    </section>
  );
}
