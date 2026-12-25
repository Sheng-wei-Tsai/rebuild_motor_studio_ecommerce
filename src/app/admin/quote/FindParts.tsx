"use client";

import { memo, startTransition, useMemo, useState } from "react";
import { marks, search, withNumber, type Catalog } from "@/lib/parts-search/search";
import { FIRST_ROWS, hitKeys, Marked, More, MORE_ROWS, SearchBox, useSteady } from "@/lib/parts-search/SearchBox";
import { useHabits } from "@/lib/parts-search/useHabits";
import { bikeKey, PART_GROUPS, partFor, partKey, sourceLine, type PartLine, type QuoteBike, type QuotePart } from "@/lib/quote";
import { listed, useShopOrder } from "./FindBike";
import { Star, toListStart } from "./shared";

const START = { typed: "", rows: FIRST_ROWS, open: -1 };

/** The part numbers of the chosen bike, searched here without asking the server. */
export function FindParts({ catalog, bike, picked, toggle, add }: {
  catalog: Catalog; bike: QuoteBike; picked: Record<string, PartLine & { on: boolean }>;
  toggle: (p: QuotePart, typed: string) => void; add: (p: QuotePart, typed: string) => void;
}) {
  const [look, setLook] = useState(START);
  const [group, setGroup] = useState("");
  const { typed } = look;
  const { pins } = useHabits();
  const type = (text: string) => {
    toListStart("qx-parts-top");
    setLook({ ...START, typed: text });
  };
  const order = useShopOrder(catalog);
  const isOn = (id: number) => Boolean(picked[partKey(catalog.parts[id])]?.on);
  const all = useMemo(() => search(catalog, "", { places: bike.places }).ids, [catalog, bike]);
  const groups = useMemo(() => PART_GROUPS.filter((g) => all.some((id) => g.pattern.test(catalog.parts[id].item))), [catalog, all]);
  const chosen = all.filter(isOn);
  const pattern = groups.find((g) => g.name === group)?.pattern;
  const keep = useMemo(() => (pattern ? Uint8Array.from(catalog.parts, (p) => Number(pattern.test(p.item))) : undefined), [catalog, pattern]);
  const { result, elsewhere } = useMemo(() => {
    const own = search(catalog, typed, { places: bike.places, order, keep });
    if (own.ids.length || !typed.trim() || keep) return { result: own, elsewhere: [] };
    // Nothing: perhaps the bike was typed as well, 活力 火星塞. What other bikes have is only named, never offered.
    const wide = search(catalog, typed, { order, partWord: true });
    const mine = wide.ids.filter((id) => partFor(catalog, id, bike));
    return mine.length ? { result: { ...wide, ids: mine }, elsewhere: [] } : { result: own, elsewhere: wide.ids };
  }, [catalog, typed, bike, order, keep]);
  const found = group === "已選" ? result.ids.filter(isOn) : result.ids;
  const words = useMemo(() => marks(result.terms), [result]);
  const also = result.terms.flatMap((t) => t.also);

  const tick = useSteady((id: number) => toggle(partFor(catalog, id, bike)!, typed));
  const show = useSteady((id: number) => setLook((l) => ({ ...l, open: l.open === id ? -1 : id })));

  return (
    <>
      <div id="qx-parts-top" />
      <SearchBox id="qx-p" label="品名或料號" placeholder="品名或料號" hits="qx-ticks" value={typed} onText={type} onEnter={(text) => {
        const number = withNumber(catalog, text).find((id) => partFor(catalog, id, bike));
        const part = number === undefined ? null : partFor(catalog, number, bike);
        if (part) add(part, text);
        return Boolean(part);
      }} />
      {groups.length > 1 || chosen.length ? (
        <div className="qx-groups" role="group" aria-label="常用零件">
          {/* 已選 is always there, so the list does not move at the first tick. */}
          {[...groups.map((g) => g.name), "已選"].map((name) => (
            <button key={name} type="button" aria-pressed={group === name} disabled={name === "已選" && !chosen.length && group !== name} onClick={() => {
              setGroup(group === name ? "" : name);
              setLook({ ...START, typed });
            }}>{name}{name === "已選" ? ` ${chosen.length}` : ""}</button>
          ))}
        </div>
      ) : null}
      <p className="qx-count" role="status">
        {found.length ? `${found.length} 個原廠料號` : group ? `「${group}」裡沒有這個零件` : "這台車的原廠資料沒有這個零件，請用車身號碼問原廠。"}
        {found.length && also.length ? `。也找了「${also.join("」「")}」` : ""}
      </p>
      <ul id="qx-ticks" className="qx-list qx-ticks" onKeyDown={hitKeys("qx-p")}>
        {found.slice(0, look.rows).map((id, i) => (
          <TickRow key={i} id={id} catalog={catalog} bike={bike} words={words} on={isOn(id)} pinned={pins.includes(catalog.parts[id].key)} open={look.open === id} tick={tick} show={show} />
        ))}
        {found.length > look.rows ? <More key={look.rows} onNear={() => startTransition(() => setLook((l) => ({ ...l, rows: l.rows + MORE_ROWS })))} /> : null}
      </ul>
      {elsewhere.length ? (
        <div className="qx-elsewhere">
          <h3 className="qx-sub">別的車款有列</h3>
          <p>原廠沒有把這些列給這台車，請不要直接拿來用。</p>
          <ul>
            {elsewhere.slice(0, 5).map((id) => (
              <li key={id}><b>{catalog.parts[id].item}</b> <em>{catalog.parts[id].partNo}</em><span>{listed([...new Map(catalog.listings(id).map((l) => [bikeKey(l.place), l.place])).values()])}</span></li>
            ))}
          </ul>
          {elsewhere.length > 5 ? <p>還有 {elsewhere.length - 5} 個。要看全部請回「車款」再找。</p> : null}
        </div>
      ) : null}
    </>
  );
}

type TickProps = {
  id: number; catalog: Catalog; bike: QuoteBike; words: string[]; on: boolean; pinned: boolean; open: boolean;
  tick: (id: number) => void; show: (id: number) => void;
};
const TickRow = memo(function TickRow({ id, catalog, bike, words, on, pinned, open, tick, show }: TickProps) {
  const p = partFor(catalog, id, bike)!;
  const bikes = [...new Map(catalog.listings(id).map((l) => [bikeKey(l.place), l.place])).values()];
  return (
    <li>
      <div className="qx-hit">
        <label>
          <input type="checkbox" data-hit="" checked={on} onChange={() => tick(id)} />
          <span><b><Marked text={p.item} words={words} /></b><em><Marked text={p.partNo} words={words} /></em><small>{sourceLine(p)}</small></span>
        </label>
        <Star id={catalog.parts[id].key} name={`${p.item} ${p.partNo}`} on={pinned} />
      </div>
      {bikes.length > 1 ? (
        <button type="button" className="qx-others" aria-expanded={open} onClick={() => show(id)}>原廠共列在 {bikes.length} 款車</button>
      ) : <p className="qx-others">原廠只列在這一款</p>}
      {open ? <p className="qx-names">{bikes.map((b) => b.model).join("、")}</p> : null}
    </li>
  );
});
