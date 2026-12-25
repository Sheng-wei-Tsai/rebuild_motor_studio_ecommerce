"use client";

import { memo, startTransition, useCallback, useMemo, useState, type ReactNode } from "react";
import { countWord, orderBy, shopUse, topUses } from "@/lib/parts-search/habits";
import { listingsFor, marks, search, withNumber, type Catalog, type Term } from "@/lib/parts-search/search";
import { FIRST_ROWS, hitKeys, Marked, More, MORE_ROWS, SearchBox, useSteady } from "@/lib/parts-search/SearchBox";
import { changeHabits, habitsNow, useHabits } from "@/lib/parts-search/useHabits";
import { bikeKey, bikeName, BRANDS, findBikes, GENERATION, groupRanks, namedBikes, PART_GROUPS, withoutGeneration, type QuoteBike, type QuoteBrand } from "@/lib/quote";
import { Star, toListStart } from "./shared";

const COMMON = { words: 8, parts: 8 };
type Look = { typed: string; brand: QuoteBrand | null; bikes: number; parts: number; open: number };
const START: Look = { typed: "", brand: null, bikes: FIRST_ROWS, parts: FIRST_ROWS, open: -1 };

/** The shop's own use first, as it was when the page opened: the list must not move under a thumb. */
export const useShopOrder = (catalog: Catalog) => {
  const [use] = useState(() => shopUse(habitsNow(), Date.now()));
  return useMemo(() => {
    const ranks = groupRanks(catalog);
    return orderBy(catalog.parts, use, (id) => ranks[id]);
  }, [catalog, use]);
};

/** One field for a bike, a part, or both: 勁戰, 4C6-E7641-00, 迪爵 火星塞. */
export function FindBike({ catalog, bikes, chosen, choose, choosePart, labourOnly }: {
  catalog: Catalog; bikes: QuoteBike[]; chosen: string;
  choose: (b: QuoteBike) => void; choosePart: (id: number, b: QuoteBike, typed: string) => void; labourOnly: () => void;
}) {
  const [look, setLook] = useState(START);
  const { typed, brand, open } = look;
  const type = (text: string) => {
    toListStart("qx-bikes-top");
    setLook((l) => ({ ...START, typed: text, brand: l.brand }));
  };
  const order = useShopOrder(catalog);
  const bikeAt = useMemo(() => new Map(bikes.flatMap((b) => b.places.map((p) => [p, b] as const))), [bikes]);
  const ofBrand = useMemo(() => (brand ? Uint8Array.from(catalog.parts, (p) => Number(p.brand === brand)) : undefined), [catalog, brand]);

  const typing = Boolean(typed.trim());
  const parts = useMemo(() => (typing ? search(catalog, withoutGeneration(typed), { order, keep: ofBrand, partWord: true }) : null), [catalog, typed, typing, order, ofBrand]);
  const words = useMemo(() => marks(parts?.terms ?? []), [parts]);
  const nParts = parts?.ids.length ?? 0;
  // 活力 火星塞 names a part, so the guess that it is only a bike's name is left out.
  const found = useMemo(() => (!typing && !brand ? [] : (nParts ? namedBikes : findBikes)(bikes, typed, brand)), [bikes, typed, brand, typing, nParts]);

  /** The bikes a part is listed for: the chosen one first, then those that were typed. */
  const bikesFor = useCallback((id: number, terms: Term[]) => {
    const all = [...new Set(listingsFor(catalog, id, terms).rows.map((l) => bikeAt.get(l.place.id)!))];
    const mine = all.find((b) => bikeKey(b) === chosen);
    return mine ? [mine, ...all.filter((b) => b !== mine)] : all;
  }, [catalog, bikeAt, chosen]);
  const pick = useSteady((id: number, list: QuoteBike[]) => {
    if (list.length === 1) choosePart(id, list[0], typed);
    else setLook((l) => ({ ...l, open: l.open === id ? -1 : id }));
  });
  const take = useSteady((id: number, bike: QuoteBike) => choosePart(id, bike, typed));
  const { pins } = useHabits();
  // Rows keep their place in the list as key: a new search changes their text instead of building new ones.
  const row = (id: number, terms: Term[], i: number) => (
    <PartHit key={i} id={id} catalog={catalog} terms={terms} words={terms.length ? words : NONE} open={open === id} pinned={pins.includes(catalog.parts[id].key)}
      bikesFor={bikesFor} chosen={chosen} pick={pick} take={take} />
  );
  const also = parts?.terms.flatMap((t) => t.also) ?? [];

  return (
    <>
      <div id="qx-bikes-top" />
      <SearchBox id="qx-q" label="車款、零件或料號" placeholder="勁戰、火星塞、LR7D" hits="qx-found" value={typed} onText={type} onEnter={(text) => {
        const [number] = withNumber(catalog, text);
        if (number !== undefined) {
          const list = bikesFor(number, []);
          if (list.length === 1) choosePart(number, list[0], text);
          else setLook((l) => ({ ...l, open: number }));
          return true;
        }
        if (found.length === 1 && !nParts) choose(found[0]);
        return found.length === 1 && !nParts;
      }} />
      <div className="qx-brands" role="group" aria-label="品牌">
        {(Object.keys(BRANDS) as QuoteBrand[]).map((b) => <button key={b} type="button" aria-pressed={brand === b} onClick={() => setLook({ ...START, typed, brand: brand === b ? null : b })}>{BRANDS[b]}</button>)}
      </div>
      <p className="qx-count" role="status">
        {!typing && !brand ? "打車款、品名或料號。同名車有不同型式，請先對行照或車身上的型式。"
          : found.length || nParts ? `${[found.length ? `${found.length} 個車款` : "", nParts ? `${nParts} 個料號` : ""].filter(Boolean).join("、")}。先對行照或車身上的型式。` : "目錄沒有這台車或這個零件"}
        {also.length && nParts ? `也找了「${also.join("」「")}」。` : ""}
      </p>
      {typed.match(GENERATION) && found.some((b) => b.series === "勁戰") ? <p className="qx-warn">山葉的零件目錄沒有標示第幾代，所以列出全部勁戰型式。</p> : null}

      <div id="qx-found" onKeyDown={hitKeys("qx-q")}>
        {found.length ? (
          <ul className="qx-list" aria-label="車款">
            {found.slice(0, look.bikes).map((b, i) => (
              <li key={i}>
                <button type="button" data-hit="" aria-current={chosen === bikeKey(b) ? "true" : undefined} onClick={() => {
                  if (typing) changeHabits((h) => countWord(h, typed, Date.now()));
                  choose(b);
                }}>
                  <b><Marked text={b.model} words={words} /></b>
                  <span>{BRANDS[b.brand]}{b.series ? `　${b.series}` : ""}　{b.count} 個原廠料號</span>
                </button>
              </li>
            ))}
            {found.length > look.bikes ? <More key={look.bikes} onNear={() => startTransition(() => setLook((l) => ({ ...l, bikes: l.bikes + MORE_ROWS })))} /> : null}
          </ul>
        ) : null}
        {parts && nParts ? (
          <>
            <h3 className="qx-sub">零件</h3>
            <ul className="qx-list" aria-label="找到的零件">
              {parts.ids.slice(0, look.parts).map((id, i) => row(id, parts.terms, i))}
              {nParts > look.parts ? <More key={look.parts} onNear={() => startTransition(() => setLook((l) => ({ ...l, parts: l.parts + MORE_ROWS })))} /> : null}
            </ul>
          </>
        ) : null}
        {typing || brand ? null : <Common catalog={catalog} say={type} row={(id, i) => row(id, NO_TERMS, i)} />}
      </div>
      {(typing || brand) && !found.length && !nParts ? (
        <div className="qx-none">
          <strong>請用車身號碼問原廠</strong>
          <p>這裡只有四家原廠在台灣公開的料號。不要拿相近車款的料號代替。工資可以先估。</p>
          <button type="button" onClick={labourOnly}>只估工資</button>
        </div>
      ) : null}
    </>
  );
}

const NONE: string[] = [];
const NO_TERMS: Term[] = [];

/** Before anything is typed: the words and parts this shop uses most, from this device. */
function Common({ catalog, say, row }: { catalog: Catalog; say: (word: string) => void; row: (id: number, i: number) => ReactNode }) {
  const habits = useHabits();
  const byKey = useMemo(() => new Map([...catalog.parts].reverse().map((p) => [p.key, p.id])), [catalog]);
  const { words, parts } = useMemo(() => {
    const used = [...habits.pins, ...topUses(habits.parts).filter((k) => !habits.pins.includes(k))];
    return {
      words: [...new Set([...topUses(habits.words), ...PART_GROUPS.map((g) => g.name)])].slice(0, COMMON.words),
      parts: used.map((k) => byKey.get(k)).filter((id) => id !== undefined).slice(0, Math.max(COMMON.parts, habits.pins.length)),
    };
  }, [habits, byKey]);
  return (
    <>
      <div className="qx-groups" role="group" aria-label="常用字">
        {words.map((w) => <button key={w} type="button" data-hit="" onClick={() => {
          changeHabits((h) => countWord(h, w, Date.now()));
          say(w);
        }}>{w}</button>)}
      </div>
      {parts.length ? (
        <>
          <h3 className="qx-sub">常用零件</h3>
          <ul className="qx-list" aria-label="常用零件">{parts.map((id, i) => row(id, i))}</ul>
        </>
      ) : null}
      {parts.length || Object.keys(habits.words).length ? (
        <p className="qx-device">常用只記在這台裝置，只有料號和搜尋字。<button type="button" onClick={() => changeHabits(null)}>清除常用</button></p>
      ) : null}
    </>
  );
}

type HitProps = {
  id: number; catalog: Catalog; terms: Term[]; words: string[]; open: boolean; pinned: boolean; chosen: string;
  bikesFor: (id: number, terms: Term[]) => QuoteBike[];
  pick: (id: number, bikes: QuoteBike[]) => void; take: (id: number, bike: QuoteBike) => void;
};
const PartHit = memo(function PartHit({ id, catalog, terms, words, open, pinned, bikesFor, chosen, pick, take }: HitProps) {
  const part = catalog.parts[id];
  const bikes = bikesFor(id, terms);
  return (
    <li>
      <div className="qx-hit">
        <button type="button" data-hit="" aria-expanded={bikes.length > 1 ? open : undefined} onClick={() => pick(id, bikes)}>
          <b><Marked text={part.item} words={words} /></b>
          <em><Marked text={part.partNo} words={words} /></em>
          <span>{listed(bikes)}</span>
        </button>
        <Star id={part.key} name={`${part.item} ${part.partNo}`} on={pinned} />
      </div>
      {open ? (
        <div className="qx-which">
          <p>哪一台？只有這 {bikes.length} 款的原廠資料列了這個料號。</p>
          <ul>
            {bikes.map((b) => (
              <li key={bikeKey(b)}><button type="button" data-hit="" onClick={() => take(id, b)}>{bikeName(b)}{bikeKey(b) === chosen ? "（目前這台）" : ""}</button></li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
});

/** Which bikes the factory lists a part for, short enough for one row. */
export function listed(bikes: { brand: string; model: string; series: string }[]) {
  const names = bikes.slice(0, 2).map((b, i) => (i ? bikeName(b).slice(bikeName(b).indexOf(" ") + 1) : bikeName(b))).join("、");
  return `列在 ${names}${bikes.length > 2 ? ` 等 ${bikes.length} 款` : ""}`;
}
