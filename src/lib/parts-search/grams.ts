// The inverted index: which texts hold a piece of 1, 2 or 3 characters.
//
// A word of 1 or 2 characters is a piece itself, so its list is the answer. A longer word is
// looked up by its rarest piece, and only the texts on that short list are read to see whether
// they hold the whole word. Every result is therefore a true match.
//
// Lists are number ranges in one typed array: no objects, small enough for a phone.

export type Grams = {
  texts: string[];
  /** Piece to list number. */
  ids: Map<number, number>;
  /** List n is `list` from start[n] to start[n + 1], in ascending order. */
  start: Uint32Array;
  list: Uint16Array | Uint32Array;
};

/** Parts of one text that must not be read as one word are put on separate lines. */
export const LINE = "\n";
const NL = 10;

// Pieces as numbers: 16 bits for one character, 32 for two, and above that three ASCII ones.
const one = (a: number) => a;
const two = (a: number, b: number) => (a + 1) * 65536 + b;
const three = (a: number, b: number, c: number) => 2 ** 33 + (a << 14) + (b << 7) + c;

export function buildGrams(texts: string[]): Grams {
  const ids = new Map<number, number>();
  const last: number[] = []; // the last text that has this piece, so each is counted once
  const count: number[] = [];
  const found: number[] = []; // piece after piece, text after text
  const until = new Uint32Array(texts.length);
  const add = (key: number, text: number) => {
    let id = ids.get(key);
    if (id === undefined) {
      id = ids.size;
      ids.set(key, id);
      last.push(-1);
      count.push(0);
    }
    if (last[id] === text) return;
    last[id] = text;
    count[id]++;
    found.push(id);
  };
  texts.forEach((text, t) => {
    let b = NL, a = NL; // the two characters before this one
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c !== NL) {
        add(one(c), t);
        if (b !== NL) {
          add(two(b, c), t);
          if (a !== NL && (a | b | c) < 128) add(three(a, b, c), t);
        }
      }
      a = b;
      b = c;
    }
    until[t] = found.length;
  });
  const start = new Uint32Array(ids.size + 1);
  count.forEach((n, id) => { start[id + 1] = start[id] + n; });
  const next = start.slice();
  const list = texts.length > 65535 ? new Uint32Array(found.length) : new Uint16Array(found.length);
  for (let t = 0, i = 0; t < texts.length; t++) for (; i < until[t]; i++) list[next[found[i]]++] = t;
  return { texts, ids, start, list };
}

/** Calls `hit` for every text that holds `word`, in ascending order. `word` must be folded already. */
export function eachText({ texts, ids, start, list }: Grams, word: string, hit: (text: number) => void): void {
  const n = word.length;
  if (!n) return;
  let from = 0, to = -1;
  const rarer = (key: number) => {
    const id = ids.get(key);
    if (id === undefined) return false;
    if (to < 0 || start[id + 1] - start[id] < to - from) [from, to] = [start[id], start[id + 1]];
    return true;
  };
  const code = (i: number) => word.charCodeAt(i);
  if (n === 1) {
    if (!rarer(one(code(0)))) return;
  } else {
    for (let i = 1; i < n; i++) {
      const wide = i > 1 && (code(i - 2) | code(i - 1) | code(i)) < 128;
      if (!rarer(wide ? three(code(i - 2), code(i - 1), code(i)) : two(code(i - 1), code(i)))) return;
    }
  }
  if (n <= 2) for (let i = from; i < to; i++) hit(list[i]);
  else for (let i = from; i < to; i++) if (texts[list[i]].includes(word)) hit(list[i]);
}
