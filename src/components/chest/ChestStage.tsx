import { getImageProps } from "next/image";
import type { CSSProperties } from "react";
import { TrackedLink } from "@/components/marketing/TrackedLink";
import { chestDrawers, drawerRects, type ChestDrawer } from "@/lib/chest";
import { shopInfo } from "@/lib/data";
import { WalkShot } from "@/components/walk/BenchRow";
import { Art } from "./Art";
import { ChestLive } from "./ChestLive";
import { closed, opened } from "./pictures";
import "./chest.css";

const wide = new Map(drawerRects("wide").map((r) => [r.id, r]));
const tall = new Map(drawerRects("tall").map((r) => [r.id, r]));

/** One picture of the scene per layout, framed exactly like the live one that later replaces it. */
function Still({ of, first }: { of: typeof closed; first?: boolean }) {
  const common = { alt: "", loading: first ? ("eager" as const) : ("lazy" as const), quality: 75 };
  // closed: the whole wall. open: only the tray, beside the sheet.
  const { props: w } = getImageProps({ ...common, src: of.wide, sizes: first ? "max(100vw, 1400px)" : "max(64vw, 760px)" });
  const { props: t } = getImageProps({ ...common, src: of.tall, sizes: "(max-width: 480px) 100vw, 899px" });
  return (
    <picture className="chest-still">
      <source media="(min-width: 900px)" srcSet={w.srcSet} sizes={w.sizes} width={w.width} height={w.height} />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
      <img {...t} fetchPriority={first ? "high" : undefined} />
    </picture>
  );
}

function Drawer({ drawer, before, after }: { drawer: ChestDrawer; before: ChestDrawer; after: ChestDrawer }) {
  const [w, t] = [wide.get(drawer.id)!, tall.get(drawer.id)!];
  const single = drawer.services.length === 1;
  const place = {
    "--wl": w.left, "--wt": w.top, "--ww": w.width, "--wh": w.height,
    "--tl": t.left, "--tt": t.top, "--tw": t.width, "--th": t.height,
  } as CSSProperties;
  return (
    <details name="drawer" data-drawer={drawer.id} style={place}>
      <summary>
        <span className="when-shut">{drawer.name}</span>
        <span className="when-open">關上抽屜</span>
      </summary>
      <Still of={opened[drawer.id as keyof typeof opened]} />
      <div className="sheet enamel">
        <h2>{drawer.name}</h2>
        {drawer.services.map((s) => (
          <div className="sheet-service" key={s.id}>
            {!single && <h3>{s.plainName}</h3>}
            <p>{s.description}</p>
            <dl>
              <div><dt>時間</dt><dd>{s.duration}</dd></div>
              <div><dt>費用</dt><dd>{s.price}</dd></div>
            </dl>
            {!single && <TrackedLink className="text-link" event="booking_click" href={`/booking?service=${s.id}`}>預約{s.plainName}</TrackedLink>}
          </div>
        ))}
        <div className="sheet-actions">
          {single && <TrackedLink className="button" event="booking_click" href={`/booking?service=${drawer.id}`}>預約{drawer.name}</TrackedLink>}
          <TrackedLink className="button button-call" event="booking_click" href={shopInfo.telHref}>致電門市</TrackedLink>
        </div>
        <h3 className="sheet-tools-title">這一格裡的工具</h3>
        <ul className="sheet-tools">
          {drawer.tools.map((tool) => (
            <li key={tool.key}>
              <button type="button" data-tool={tool.key} aria-pressed="false"><strong>{tool.name}</strong> {tool.note}</button>
            </li>
          ))}
        </ul>
        <p className="sheet-note">工具為 3D 示意圖，說明一般用途，非本店實際工具的照片。</p>
        <div className="sheet-next">
          <button type="button" data-go={before.id}><span className="vh">打開上一格：</span>{before.name}</button>
          <button type="button" data-go={after.id}><span className="vh">打開下一格：</span>{after.name}</button>
        </div>
      </div>
    </details>
  );
}

/** The tool chest: seven drawers, seven kinds of work. Everything in it is ordinary HTML first. */
export function ChestStage() {
  const n = chestDrawers.length;
  return (
    <div className="walk-pin">
    <div className="walk-cam">
    <ChestLive>
      <Still of={closed} first />
      {/* what the light of the neon sign does to the wall, the bench and the cans */}
      <div className="chest-glow"><Art name="glow-tall" media={{ wide: "glow-wide" }} priority="low" /></div>
      <p className="chest-hint">拉開抽屜，看每項服務的時間、費用和用到的工具。</p>
      {chestDrawers.map((d, i) => (
        <Drawer key={d.id} drawer={d} before={chestDrawers[(i + n - 1) % n]} after={chestDrawers[(i + 1) % n]} />
      ))}
    </ChestLive>
    <WalkShot />
    </div>
    </div>
  );
}
