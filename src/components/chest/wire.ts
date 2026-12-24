import type { ChestLayout } from "@/lib/chest";
import type { ChestScene } from "./scene";

const WIDE = "(min-width: 900px)";

/** False without WebGL, or with only a slow software version of it: then the pictures stay. */
function canDraw() {
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return !!gl;
}

/**
 * Makes the drawers behave: mouse pull, Escape, neighbours, tools that lift out of the foam.
 * The <details> elements own the state, so every bit of this also works without the scene.
 * data-mode is "still" (pictures) until the scene has drawn its first frame, then "live".
 */
export function wireChest(stage: HTMLElement, canvas: HTMLCanvasElement) {
  const off = new AbortController();
  const { signal } = off;
  const drawers = [...stage.querySelectorAll<HTMLDetailsElement>("details[data-drawer]")];
  const current = () => drawers.find((d) => d.open);
  const wide = matchMedia(WIDE);
  let scene: ChestScene | undefined;
  stage.dataset.mode = "still";

  const height = () => canvas.clientHeight || 1;
  const open = (d: HTMLDetailsElement) => {
    d.open = true;
    d.querySelector("summary")!.focus({ preventScroll: true });
  };
  const shut = () => {
    const d = current();
    if (!d) return;
    d.open = false;
    d.querySelector("summary")!.focus({ preventScroll: true });
  };

  const show = (tool: string | null) => {
    scene?.lift(tool);
    current()?.querySelectorAll<HTMLElement>("[data-tool]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tool === tool)));
  };

  // "toggle" does not bubble, so listen on the way down
  stage.addEventListener("toggle", () => {
    const d = current();
    show(null);
    scene?.open(d?.dataset.drawer ?? null);
    if (d && stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: "start" });
  }, { capture: true, signal });

  stage.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && current()) shut();
  }, { signal });

  stage.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-go],[data-tool]");
    if (b?.dataset.go) open(drawers.find((d) => d.dataset.drawer === b.dataset.go)!);
    else if (b) show(b.getAttribute("aria-pressed") === "true" ? null : b.dataset.tool!);
  }, { signal });
  stage.addEventListener("pointerover", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-tool]");
    if (b && e.pointerType === "mouse") show(b.dataset.tool!);
  }, { signal });
  stage.addEventListener("focusin", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-tool]");
    if (b?.matches(":focus-visible")) show(b.dataset.tool!);
  }, { signal });

  for (const d of drawers) {
    const front = d.querySelector("summary")!;
    const id = d.dataset.drawer!;
    let from: number | null = null;
    let pulled = 0;
    let suppress = false;
    front.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "touch" || d.open) return;
      scene?.hint(id);
      void scene?.prepare(id);
    }, { signal });
    front.addEventListener("pointerleave", () => scene?.hint(null), { signal });
    front.addEventListener("focus", () => !d.open && front.matches(":focus-visible") && scene?.hint(id), { signal });
    front.addEventListener("blur", () => scene?.hint(null), { signal });
    // A finger scrolls the page and taps drawers open; only a mouse or a pen pulls.
    front.addEventListener("pointerdown", (e) => {
      void scene?.prepare(id);
      suppress = false;
      if (e.pointerType === "touch" || e.button || d.open) return;
      front.setPointerCapture(e.pointerId); // now: a quick pull has left this thin front before its first move arrives
      from = e.clientY;
      pulled = 0;
    }, { signal });
    front.addEventListener("pointermove", (e) => {
      if (from === null) return;
      const by = e.clientY - from;
      if (!suppress && Math.abs(by) < 6) return;
      suppress = true;
      pulled = Math.max(0, by) / (height() * 0.32);
      scene?.pull(id, pulled);
    }, { signal });
    const release = () => {
      if (from === null) return;
      from = null;
      if (!suppress) return;
      if (pulled > 0.28) d.open = true;
      else scene?.open(null);
    };
    front.addEventListener("pointerup", release, { signal });
    front.addEventListener("pointercancel", release, { signal });
    front.addEventListener("click", (e) => suppress && (e.preventDefault(), (suppress = false)), { signal });
  }

  // the picture itself: tools under the pointer, and a press beside the tray closes the drawer
  const spot = (e: MouseEvent) => {
    const box = canvas.getBoundingClientRect();
    return scene?.pick(e.clientX - box.left, e.clientY - box.top) ?? {};
  };
  canvas.addEventListener("pointermove", (e) => {
    if (!current() || e.pointerType === "touch") return;
    const { tool } = spot(e);
    canvas.style.cursor = tool ? "help" : "pointer";
    show(tool ?? null);
  }, { signal });
  canvas.addEventListener("click", (e) => {
    if (!current()) return;
    const { tool, tray } = spot(e);
    if (tool) show(tool);
    else if (!tray) shut();
  }, { signal });

  // while the page zooms in on the bench the picture must not change under the sharper one laid over it
  const cam = stage.closest(".walk-cam");
  const walked = () => {
    const t = cam && getComputedStyle(cam).transform;
    return !!t && t !== "none" && new DOMMatrixReadOnly(t).a > 1.002;
  };
  const walk = stage.closest<HTMLElement>(".walk-from");
  walk?.addEventListener("focusin", (e) => {
    if ((e.target as Element).matches(":focus-visible") && walk.getBoundingClientRect().top < -innerHeight * 0.3) walk.scrollIntoView({ behavior: "instant", block: "start" });
  }, { signal });

  // light: the pointer on a desk, scrolling and tilting on a phone
  const light = (x: number, y: number) => walked() ? scene?.light(0, 0) : scene?.light(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
  stage.closest("section")?.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch") light((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  }, { signal, passive: true });
  addEventListener("scroll", () => walked() && scene?.light(0, 0), { signal, passive: true });
  if (matchMedia("(hover: none)").matches) {
    addEventListener("scroll", () => {
      const at = stage.getBoundingClientRect().top / innerHeight;
      light(at * 1.6 - 0.4, 0);
    }, { signal, passive: true });
    let rest: { b: number; g: number } | undefined;
    addEventListener("deviceorientation", (e) => {
      if (e.beta === null || e.gamma === null) return;
      rest ??= { b: e.beta, g: e.gamma };
      light((e.gamma - rest.g) / 22, (e.beta - rest.b) / 26);
    }, { signal, passive: true });
  }

  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let wanted = false;
  let turn = 0;
  const watch = new IntersectionObserver(([entry]) => {
    scene?.setVisible(entry.isIntersecting);
    if (entry.isIntersecting && !wanted && !saveData && !still.matches) {
      wanted = true;
      // after first paint and hydration have had their turn
      if ("requestIdleCallback" in window) requestIdleCallback(() => void start(), { timeout: 1500 });
      else setTimeout(() => void start(), 400);
    }
  });
  watch.observe(stage);

  const settle = () => {
    stage.dataset.mode = "still";
    scene?.dispose();
    scene = undefined;
  };
  async function start() {
    if (signal.aborted || !canDraw()) return;
    const mine = ++turn;
    const layout: ChestLayout = wide.matches ? "wide" : "tall";
    try {
      const { createChest } = await import("./scene");
      if (signal.aborted || mine !== turn) return;
      const made = await createChest(canvas, layout);
      if (signal.aborted || mine !== turn) return made.dispose();
      scene = made;
    } catch {
      return; // a model that did not arrive, or a driver that refused: the pictures stay
    }
    const d = current();
    if (d) {
      await scene.prepare(d.dataset.drawer!);
      scene.open(d.dataset.drawer!);
    }
    stage.dataset.mode = "live";
    if (!d && layout === "wide") {
      // once: the first drawer gives a little, to show that it can
      scene.hint(drawers[0].dataset.drawer!);
      setTimeout(() => scene?.hint(null), 900);
    }
  }
  canvas.addEventListener("webglcontextlost", settle, { signal });
  still.addEventListener("change", () => still.matches && settle(), { signal });
  wide.addEventListener("change", () => {
    if (!wanted) return;
    settle();
    void start();
  }, { signal });
  const size = new ResizeObserver(() => scene?.resize());
  size.observe(canvas);

  return () => {
    off.abort();
    turn++;
    watch.disconnect();
    size.disconnect();
    settle();
  };
}
