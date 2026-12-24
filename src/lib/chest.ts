import model from "@/lib/chest-model.json";
import { services } from "@/lib/data";
import type { Service } from "@/types/content";

/**
 * The tool chest: which drawer holds which service, and what each tool in it is for.
 * Shapes and positions come from chest-model.json, written by scripts/chest/build.py.
 * The notes explain tools in general mechanical terms; they make no claim about the shop's own set.
 */
export type ChestTool = { key: string; name: string; note: string };
export type ChestDrawer = { id: string; name: string; services: Service[]; tools: ChestTool[] };

const DRAWERS: { id: string; name: string; services: string[]; tools: [key: string, name: string, note: string][] }[] = [
  {
    id: "maintenance", name: "保養、換機油", services: ["maintenance"],
    tools: [
      ["ratchet", "棘輪扳手", "回轉時不必離開螺絲，車殼縫隙裡也能一格一格地轉。"],
      ["sockets", "套筒組", "六面同時貼住螺絲頭，受力平均，稜角不易磨圓。"],
      ["extension", "延長桿", "把套筒送到手伸不進去的深處，力量仍然對準螺絲中心。"],
      ["filter", "濾芯套筒", "扣住機油濾芯外圈的稜角，拆裝時不壓傷外殼。"],
      ["wrenches", "梅開扳手", "梅花端負責出力，開口端負責快速帶緊。"],
      ["driver", "十字起子", "刀尖與槽口吻合才不會打滑，也不會傷到螺絲頭。"],
    ],
  },
  {
    id: "repair", name: "修車", services: ["repair"],
    tools: [
      ["torque", "扭力扳手", "鎖到設定的扭力就給出提示，鬆緊不靠手感猜。"],
      ["meter", "三用電表", "量電壓、電阻與導通，先找到問題在哪一段，再決定換什麼。"],
      ["pliers", "尖嘴鉗", "夾取油管束環和手指搆不到的小零件。"],
      ["driver", "一字起子", "刀寬要對準槽寬，調整化油器螺絲時才不會崩角。"],
      ["wrenches", "梅開扳手", "十二角的梅花端，擺動角度小也咬得到螺絲。"],
    ],
  },
  {
    id: "emission-test", name: "驗排氣", services: ["emission-test"],
    tools: [
      ["probe", "取樣探棒", "伸進排氣管採樣，由檢驗設備分析廢氣成分。"],
      ["pickup", "轉速感應夾", "夾在火星塞高壓線上讀取引擎轉速，確認量測時處在怠速。"],
      ["cone", "排氣管接套", "讓不同口徑的排氣管都能密合，避免外面的空氣混進來。"],
      ["record", "定檢紀錄", "檢驗完成後，提供這次的定檢紀錄。"],
    ],
  },
  {
    id: "roadside", name: "道路救援", services: ["roadside"],
    tools: [
      ["leads", "救車線", "電瓶沒電時，跨接另一顆電瓶協助發動。"],
      ["strap", "拖車帶", "扣環與織帶，協助車輛脫困。"],
      ["plug", "補胎工具", "一支清孔、一支送入膠條，處理胎面的釘孔。"],
      ["torch", "手電筒", "夜間先看清楚狀況，再決定現場處理或拖回。"],
    ],
  },
  {
    id: "vespa-specialist", name: "老偉士整修", services: ["vespa-specialist"],
    tools: [
      ["hammer", "鈑金鎚", "一點一點把凹陷敲回原來的弧度。"],
      ["dolly", "頂鐵", "墊在鐵板背面承受敲擊，讓弧度有所依據。"],
      ["block", "研磨塊", "讓砂紙平貼車殼，補土和底漆才磨得平。"],
      ["gun", "噴槍", "把漆料霧化，一層一層噴上去。"],
    ],
  },
  {
    id: "two-stroke-overhaul", name: "二行程整修", services: ["two-stroke-overhaul"],
    tools: [
      ["piston", "活塞", "二行程靠活塞開閉汽缸的氣口，磨耗會直接影響壓縮。"],
      ["rings", "活塞環", "貼住汽缸壁，封住燃燒的壓力。"],
      ["puller", "飛輪拉拔器", "對準中心平均施力，把飛輪從曲軸上退下來。"],
      ["jets", "化油器油嘴", "孔徑決定供油量，堵塞或磨耗都會改變混合比。"],
      ["feeler", "厚薄規", "一片片不同厚度的鋼片，用來量點火間隙。"],
      ["plug", "火星塞", "從電極的顏色，可以看出燃燒偏濃還是偏淡。"],
    ],
  },
  {
    id: "errands", name: "買賣、托運、保險", services: ["used-bike-trade", "transport", "insurance"],
    tools: [
      ["papers", "文件", "過戶、托運和保險，都從把資料寫清楚開始。"],
      ["keys", "車鑰匙", "收購、寄售或看車，請先來電約時間。"],
      ["tiedown", "棘輪綁帶", "運送時收緊、鎖住，讓車身在車斗上不晃動。"],
    ],
  },
];

export const chestDrawers: ChestDrawer[] = DRAWERS.map((d) => ({
  id: d.id,
  name: d.name,
  services: d.services.flatMap((id) => services.find((s) => s.id === id) ?? []),
  tools: d.tools.map(([key, name, note]) => ({ key, name, note })),
}));

/** wide: two cabinets under one bench. tall: the same two, stacked, for phones. */
export type ChestLayout = "wide" | "tall";

const { bankWidth: W, bankHeight: H, plinth } = model;
export const BENCH_TOP = 0.2;

/** Where each cabinet stands, by layout. Units of 10 cm; x right, y up, the drawer fronts at z = 0. */
export const BANKS: Record<ChestLayout, { x: number; y: number }[]> = {
  wide: [{ x: -(W / 2 + 0.1), y: 0 }, { x: W / 2 + 0.1, y: 0 }],
  tall: [{ x: 0, y: H }, { x: 0, y: 0 }],
};

/** height: what the stage shows from top to bottom at the drawer fronts. distance and rise place the eye. */
export const VIEW: Record<ChestLayout, { height: number; middle: number; distance: number; rise: number }> = {
  wide: { height: 13.6, middle: 6.5, distance: 36, rise: 2.5 },
  tall: { height: 15.8, middle: 7.25, distance: 36, rise: 5.3 },
};

/** The row of five cans on the bench: where the middle one stands, and how far the walk zooms in on it. */
export const ROW: Record<ChestLayout, { x: number; z: number; zoom: number }> = {
  wide: { x: -7.6, z: -1, zoom: 3.6 },
  tall: { x: -1.1, z: -1, zoom: 2.54 },
};
export const CAN_H = 2.4;

/** Position of every drawer front: centre x, bottom y, height. */
export function drawerPlaces(layout: ChestLayout) {
  const next = [plinth + stackHeight(0), plinth + stackHeight(1)];
  return model.drawers.map((d) => {
    next[d.bank] -= d.h;
    const bank = BANKS[layout][d.bank];
    return { id: d.id, x: bank.x, y: bank.y + next[d.bank], h: d.h };
  });
}

function stackHeight(bank: number) {
  return model.drawers.filter((d) => d.bank === bank).reduce((sum, d) => sum + d.h, 0);
}

/** Where a point of the scene lands on the stage: fractions of the stage height, from its centre. */
export function projector(layout: ChestLayout) {
  const { height, middle, distance, rise } = VIEW[layout];
  const length = Math.hypot(rise, distance);
  return (x: number, y: number, z = 0) => {
    const [dy, dz] = [y - middle - rise, z - distance];
    const depth = (-dy * rise - dz * distance) / length;
    const k = length / depth / height;
    return [x * k, (-(dy * distance - dz * rise) / length) * k] as const;
  };
}

/**
 * The same drawer fronts on screen, so plain CSS can lay the real buttons over the picture before any script runs.
 */
export function drawerRects(layout: ChestLayout) {
  const project = projector(layout);
  return drawerPlaces(layout).map(({ id, x, y, h }) => {
    const [left, top] = project(x - W / 2, y + h);
    const [right, bottom] = project(x + W / 2, y);
    return { id, left, top, width: right - left, height: bottom - top };
  });
}

/** The middle can on the stage: its foot, and its height. walk.css repeats these numbers; tests/unit/chest.test.ts compares them. */
export function rowPlace(layout: ChestLayout) {
  const { x, z, zoom } = ROW[layout];
  const bench = (layout === "wide" ? H : 2 * H) + BENCH_TOP;
  const project = projector(layout);
  const [left, foot] = project(x, bench, z);
  return { left, foot: foot + 0.5, can: foot - project(x, bench + CAN_H, z)[1], zoom };
}
