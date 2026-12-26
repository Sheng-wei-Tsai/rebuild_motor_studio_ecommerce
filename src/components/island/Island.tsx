"use client";
import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { clockText, conditions, type Observation } from "./weather";
import { buildingCenter, extension } from "./Footprint";
import { interiorView } from "./Interior";
import { embeddedFrame, miniBay, streetCenterZ, workshop, workshopLayers } from "./Workshop";

const views = ["全景", "正面", "看店長", "Mini"];
const englishViews = ["360°", "Front", "Mechanic", "Mini"];
// Along +Z with a slight yaw into the lane, matching the parked car.
const carYaw = miniBay.yaw;
const angles = [0.58, 0, interiorView.yaw, carYaw + 0.94];
export default function Island({ embedded = false }: { embedded?: boolean }) {
  const [status, report] = useState("");
  const ref = useRef<HTMLCanvasElement>(null);
  const [front, setFront] = useState(false);
  const [view, select] = useState(0),
    [paused, pause] = useState(false),
    [state, set] = useState("loading");
  const control = useRef({
    view: 0,
    front: false,
    pointer: 0,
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
    let record: Observation | null = null;
    let weather = conditions(Date.now(), null);
    const controller = new AbortController();
    function refresh() {
      const now = Date.now();
      weather = conditions(now, record);
      if (embedded) return;
      const { live, daylight, clouds, rain } = weather;
      report(
        live
          ? [
              live.description,
              live.temperature === null ? null : live.temperature + "°C",
              clockText(live.time) + " 觀測",
            ]
              .filter(Boolean)
              .join(" · ")
          : "依當地時間顯示",
      );
      const sky = canvas.parentElement!.style;
      const middle = new T.Color(0x263254).lerp(
        new T.Color(rain ? 0x536575 : clouds > 0.6 ? 0x838b91 : 0x92b6c7),
        daylight,
      );
      const edge = new T.Color(0x0c1021).lerp(
        new T.Color(rain ? 0x1f2c3b : clouds > 0.6 ? 0x343e4a : 0x365268),
        daylight,
      );
      const sunset =
        (1 - Math.min(1, Math.max(0, weather.height * 4))) *
        daylight *
        (1 - clouds);
      middle.lerp(new T.Color(0xfc9c75), sunset);
      edge.lerp(new T.Color(0x443454), sunset);
      sky.setProperty("--sky", "#" + middle.getHexString());
      sky.setProperty("--edge", "#" + edge.getHexString());
    }
    async function load() {
      try {
        const response = await fetch("/api/tianmu", {
          signal: controller.signal,
        });
        if (response.ok) record = await response.json();
      } catch {
        /* Keep the previous observation only until it expires. */
      }
      if (!controller.signal.aborted) refresh();
    }
    refresh();
    void load();
    const timer = setInterval(refresh, 60000),
      poll = setInterval(load, 600000);
    const logo = new Image();
    logo.src = "/assets/sign.svg";
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    let renderer: T.WebGLRenderer | undefined,
      frame = 0,
      disposed = false;
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    observer.observe(canvas);
    const lost = () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      clearInterval(poll);
      controller.abort();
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
      let previousWeather: typeof weather | undefined;
      let mini = 0,
        nose = 0,
        angle = angles[0],
        zoom = 0,
        // The first still shows the mechanic facing the street with the wrench.
        t = 11.3,
        previous = 0,
        w = 0,
        h = 0;
      function loop(now: number) {
        if (!renderer || disposed) return;
        frame = requestAnimationFrame(loop);
        if (!visible || now - previous < 31) return;
        const dt = Math.min(0.1, (now - previous) / 1000);
        previous = now;
        const target = cmd.view === 2 ? 1 : 0,
          car = cmd.view === 3 ? 1 : 0,
          detail = cmd.front ? 1 : 0;
        const resize = w !== canvas.clientWidth || h !== canvas.clientHeight;
        if (resize) {
          w = canvas.clientWidth;
          h = canvas.clientHeight;
          renderer.setPixelRatio(Math.min(2, devicePixelRatio));
          renderer.setSize(w, h, false);
        }
        if (!w || !h) return;
        const still =
          Math.abs(detail - nose) +
            Math.abs(car - mini) +
            Math.abs(target - zoom) +
            Math.abs(cmd.angle - angle) <
          0.0002;
        const changed = previousWeather !== weather;
        if (cmd.paused && still && !resize && !changed) return;
        if (changed) {
          renderer.shadowMap.needsUpdate = true;
          previousWeather = weather;
        }

        // Cut between isolated subjects. Keep the smooth orbit within a subject.
        const layer =
          car
            ? workshopLayers.mini
            : target
              ? workshopLayers.mechanic
              : workshopLayers.street;
        const switchLayer = !camera.layers.isEnabled(layer);
        if (switchLayer) {
          camera.layers.set(layer);
          renderer.shadowMap.needsUpdate = true;
        }
        const blend =
          cmd.reduced || still || switchLayer ? 1 : 1 - Math.exp(-dt * 6);
        angle += (cmd.angle - angle) * blend;
        zoom += (target - zoom) * blend;
        if (!cmd.paused) t += dt;
        mini += (car - mini) * blend;
        nose += (detail - nose) * blend;
        animate(t, weather);
        const ratio = w / h;
        // At broadside, look level across the wheel centres to avoid foreshortening.
        const profile =
          (mini - nose) *
          T.MathUtils.smoothstep(Math.sin(angle - carYaw), 0.82, 1);
        const span =
          Math.max(
            embedded ? embeddedFrame.height : 17.9,
            (embedded ? embeddedFrame.width : 15.4 + extension) / ratio,
          ) *
            (1 - zoom - mini) +
          Math.max(embedded ? 6.18 : 6.45, (8.65 + extension) / ratio) *
            zoom +
          Math.max(3.08, 3.98 / ratio) * (mini - nose) +
          Math.max(embedded ? 2.2 : 2.12, 2.04 / ratio) * nose;
        const y =
            4.72 -
            3.22 * zoom -
            (embedded ? 3.81 : 3.9) * mini -
            0.16 * nose -
            0.13 * profile,
          z =
            streetCenterZ * (1 - zoom - mini) +
            miniBay.z * mini +
            1.19 * Math.cos(carYaw) * nose,
          x =
            buildingCenter * (1 - mini) +
            miniBay.x * mini +
            1.19 * Math.sin(carYaw) * nose +
            0.18 * zoom;
        camera.left = (-span * ratio) / 2;
        camera.right = -camera.left;
        const lift = embedded ? embeddedFrame.lift * (1 - zoom - mini) : 0;
        camera.top = span / 2 + lift;
        camera.bottom = lift - span / 2;
        camera.position.set(
          x + Math.sin(angle) * 22,
          y + 7.46 - (7.46 - interiorView.rise) * zoom - 3.95 * mini - 1.84 * nose - 3.51 * profile,
          z + Math.cos(angle) * 22,
        );
        camera.lookAt(x, y, z);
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
      observer.disconnect();
      controller.abort();
      clearInterval(timer);
      clearInterval(poll);
      cancelAnimationFrame(frame);
      media.removeEventListener("change", preference);
      canvas.removeEventListener("webglcontextlost", lost);
      scene.traverse((o) => {
        if (o instanceof T.Light) o.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
        if (
          o instanceof T.LineSegments ||
          o instanceof T.Mesh ||
          o instanceof T.Sprite
        ) {
          o.geometry.dispose();
          for (const mat of [o.material].flat()) {
            mat.map?.dispose();
            mat.dispose();
          }
        }
      });
      renderer?.dispose();
    };
  }, [embedded]);
  function focusView(index: number, close = false, side = false) {
    const c = control.current;
    select(index);
    setFront(close);
    c.view = index;
    c.front = close;
    const angle = angles[index];
    const delta =
      (close ? carYaw : side ? carYaw + Math.PI / 2 : angle) - c.angle;
    c.angle += Math.atan2(Math.sin(delta), Math.cos(delta));
  }
  function rotate(delta: number) {
    const c = control.current;
    if (c.view === 3) {
      // Stay on the street side so the garage never occludes the close-up.
      const local = c.angle - carYaw;
      const yaw = Math.atan2(Math.sin(local), Math.cos(local));
      c.angle +=
        T.MathUtils.clamp(yaw + delta * 0.48, -0.09, c.front ? 0.38 : 1.7) -
        yaw;
      return;
    }
    c.angle += delta;
    if (c.view !== 0) {
      c.view = 0;
      select(0);
    }
  }
  const canvasLabel = embedded
    ? state === "fallback"
      ? "Miniature of Haofada’s Tianmu workshop"
      : "Drag or use the left and right arrow keys to rotate the view. Press Home to reset."
    : view === 3
      ? "Austin Mini，可拖曳或按左右方向鍵調整角度"
      : "好發達微縮機車行，左右拖曳或按左右方向鍵可 360° 環視";
  return (
    <section
      className={embedded ? "miniature mini-embed" : "miniature mini-full"}
      data-state={state}
      aria-label={embedded ? "Explore Haofada Motor Studio in 3D" : undefined}
    >
      {!embedded && (
        <h1>
          好發達車業 <small>天母東路 8 巷 99 號</small>
        </h1>
      )}
      {!embedded && state === "ready" && (
        <a
          className="station"
          href="https://www.cwa.gov.tw/V8/C/W/OBS_Station.html?ID=C0A9C"
          target="_blank"
          rel="noreferrer"
        >
          氣象署 · 天母 ↗<small>{status}</small>
        </a>
      )}
      {view === 3 && state === "ready" && (
        <div className="mini-detail">
          <strong lang="en">Austin Mini</strong>
          <button
            className="mini-side"
            onClick={() => focusView(3, false, true)}
          >
            {embedded ? "Side view" : "正側面"}
          </button>
          <button onClick={() => focusView(3, !front)}>
            {embedded
              ? front
                ? "Full car"
                : "Close-up"
              : front
                ? "看整車"
                : "車頭特寫"}
          </button>
        </div>
      )}
      <canvas
        ref={ref}
        aria-label={canvasLabel}
        tabIndex={state === "ready" ? 0 : -1}
        onKeyDown={(e) => {
          if (embedded && e.key === "Home") {
            e.preventDefault();
            focusView(0);
          }
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            rotate(e.key === "ArrowLeft" ? -0.3 : 0.3);
          }
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary) return;
          control.current.pointer = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const dx = control.current.pointer - e.clientX;
          control.current.pointer = e.clientX;
          if (dx)
            rotate(
              (dx * 2 * Math.PI) /
                Math.min(960, e.currentTarget.clientWidth * 1.4),
            );
        }}
      />
      {state === "ready" ? (
        <div className="mini-controls" role="group" aria-label={embedded ? "Workshop views" : "車行視角"}>
          {!embedded && (
            <small className="orbit-hint">
              {view === 3 ? "左右拖曳 · 查看細節" : "左右拖曳 · 360° 環視"}
            </small>
          )}
          {(embedded ? englishViews : views).map((label, i) => (
            <button
              key={label}
              title={embedded ? ["Reset view · drag to rotate", "Street entrance", "Watch the mechanic", "Explore the Austin Mini"][i] : undefined}
              aria-pressed={view === i}
              onClick={() => focusView(i)}
            >
              {label}
            </button>
          ))}
          <button
            aria-label={
              embedded
                ? paused
                  ? "Play animation"
                  : "Pause animation"
                : paused
                  ? "播放"
                  : "暫停"
            }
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
      ) : embedded ? (
        <div className="mini-status" role="status">
          {state === "loading" ? "Loading 3D view…" : "Workshop preview"}
        </div>
      ) : (
        <span role="status">
          {state === "loading" ? "準備開店中…" : "靜態預覽"}
        </span>
      )}
    </section>
  );
}
