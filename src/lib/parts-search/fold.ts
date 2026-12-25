// One spelling for searching. The catalogue and what is typed go through the same function,
// so "ＧＰ-125", "gp 125" and "GP125" are the same text.
//
//  * NFKC (full width to half width) and upper case.
//  * Spaces, dashes, brackets and invisible characters are dropped.
//  * Characters that are written two ways become one: 剎 for 煞, 台 for 臺, and the
//    simplified forms of characters the catalogue prints. Different words are in words.ts.

/** The first of each pair is the one kept. The catalogue prints every one of them (tested). */
const PAIRS =
  "剎煞 剎刹 台臺 錶表 電电 機机 氣气 齒齿 輪轮 濾滤 燈灯 絲丝 險险 蓋盖 離离 壓压 鏈链 鎖锁 鋼钢 線线 墊垫 彈弹 軸轴 閥阀 門门 " +
  "馬马 達达 動动 後后 總总 體体 點点 頭头 滾滚 潤润 襯衬 環环 開开 關关 號号 組组 緩缓 衝冲 調调 節节 導导 驅驱 圓圆 鏡镜 視视 " +
  "標标 護护 繼继 鑰钥 擋挡 檔档 溫温 鈴铃 葉叶 陽阳 勁劲 戰战 邁迈 騰腾 雙双 進进 過过 連连 軟软 轉转 鉗钳 鉤钩 廠厂 車车 帶带 " +
  "塊块 圖图 噴喷 張张 從从 應应 條条 樂乐 樞枢 殼壳 盤盘 級级 結结 統统 網网 緣缘 縱纵 續续 腳脚 裝装 複复 規规 計计 誌志 轂毂 " +
  "遙遥 釘钉 鈕钮 鉚铆 銷销 錐锥 鍵键 鑄铸 頂顶 風风 養养 優优 傳传 側侧 內内 單单 夾夹 專专 灣湾 冊册 桿杆 起啟 起启";
export const SAME = new Map(PAIRS.split(" ").map(([keep, other]) => [other, keep]));

const seen = new Map<string, string>();
function foldChar(char: string): string {
  let out = seen.get(char);
  if (out === undefined) {
    out = [...char.normalize("NFKC").toUpperCase().replace(/[\s\p{Pd}\p{Cc}\p{Cf}−()]/gu, "")].map((c) => SAME.get(c) ?? c).join("");
    if (seen.size < 5000) seen.set(char, out);
  }
  return out;
}

export function fold(text: string): string {
  let out = "";
  for (const char of text) out += foldChar(char);
  return out;
}

export type Piece = { text: string; hit: boolean };

/** The text as printed, cut where one of the folded words was found. */
export function highlight(text: string, words: string[]): Piece[] {
  let folded = "";
  const at: number[] = []; // for each folded character, where it came from
  const end: number[] = [];
  let from = 0;
  for (const char of text) {
    const out = foldChar(char);
    for (let i = 0; i < out.length; i++) {
      at.push(from);
      end.push(from + char.length);
    }
    folded += out;
    from += char.length;
  }
  const spans: [number, number][] = [];
  for (const word of words) {
    const i = word ? folded.indexOf(word) : -1;
    if (i >= 0) spans.push([at[i], end[i + word.length - 1]]);
  }
  if (!spans.length) return [{ text, hit: false }];
  spans.sort((a, b) => a[0] - b[0]);
  const pieces: Piece[] = [];
  let done = 0;
  for (const [a, b] of spans) {
    if (b <= done) continue;
    const start = Math.max(a, done);
    if (start > done) pieces.push({ text: text.slice(done, start), hit: false });
    const last = pieces.at(-1);
    if (last?.hit) last.text += text.slice(start, b);
    else pieces.push({ text: text.slice(start, b), hit: true });
    done = b;
  }
  if (done < text.length) pieces.push({ text: text.slice(done), hit: false });
  return pieces;
}
