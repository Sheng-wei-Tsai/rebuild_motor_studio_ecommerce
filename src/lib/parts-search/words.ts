import { fold } from "./fold";

// Shop words, reviewed by hand. The catalogues print one word and the shop says another.
//
//  * Words only. A line here never says that a part fits a bike.
//  * `say` is typed as a whole word. `print` is text the catalogue really prints (tested).
//  * `confirm` marks a pair the owner has not confirmed and no source was found for. It still
//    works: the page shows the printed name and says which words it also looked for.

export type ShopWord = { say: string[]; print: string[]; why: string; confirm?: true };

export const SHOP_WORDS: ShopWord[] = [
  { say: ["來令片", "來令", "煞車皮", "煞車來令片", "煞車來令"], print: ["剎車片組", "剎車塊組"], why: "來令即 lining。碟煞、鼓煞的叫法在店裡混用" },
  { say: ["電瓶"], print: ["蓄電池"], why: "山葉目錄印蓄電池" },
  { say: ["蓄電池"], print: ["電瓶"], why: "三陽、光陽、台鈴印電瓶" },
  { say: ["空濾"], print: ["空氣濾清"], why: "空氣濾清器的簡稱" },
  { say: ["機油"], print: ["專用油", "MOTOR OIL", "MOTOR ENGINE OIL"], why: "光陽油品頁的品名" },
  { say: ["傳動皮帶", "驅動皮帶"], print: ["皮帶"], why: "原廠手冊用傳動皮帶、驅動皮帶，山葉零件目錄只印皮帶" },
  { say: ["CYGNUS"], print: ["勁戰"], why: "hfd-series.csv：NXC125 為 CYGNUS-X，台灣稱勁戰" },
  { say: ["普拉古"], print: ["火星塞"], why: "日語 プラグ 的音譯", confirm: true },
  { say: ["普利珠", "配重滾子"], print: ["滾珠組"], why: "賣場以配重滾子稱普利珠；山葉目錄印滾珠組", confirm: true },
  { say: ["碗公"], print: ["離合器殼"], why: "店內俗稱離合器外殼", confirm: true },
  { say: ["避震器", "避震"], print: ["緩衝器"], why: "山葉目錄印緩衝器", confirm: true },
  { say: ["大燈", "頭燈"], print: ["前燈"], why: "山葉目錄印前燈", confirm: true },
  { say: ["培林"], print: ["軸承"], why: "bearing 的音譯", confirm: true },
  { say: ["汽門"], print: ["閥門", "進氣閥", "排氣閥", "氣門桿"], why: "引擎氣門。不含輪胎的氣門嘴", confirm: true },
  { say: ["碟盤", "煞車碟盤"], print: ["剎車圓盤"], why: "山葉目錄印剎車圓盤", confirm: true },
  { say: ["後照鏡", "後視鏡"], print: ["後視鏡", "後鏡視", "後反射鏡"], why: "山葉目錄有三種寫法，後鏡視是原文", confirm: true },
  { say: ["手把"], print: ["把手"], why: "山葉目錄印把手", confirm: true },
  { say: ["噴油嘴"], print: ["噴射器"], why: "山葉目錄印噴射器", confirm: true },
  { say: ["汽油幫浦"], print: ["汽油泵浦"], why: "幫浦、泵浦都是 pump 的音譯", confirm: true },
  { say: ["機油幫浦"], print: ["潤滑油泵"], why: "山葉目錄印潤滑油泵", confirm: true },
];

/** Folded word to the folded words to look for as well. */
export const ALSO = new Map<string, { text: string; shown: string }[]>();
for (const { say, print } of SHOP_WORDS)
  for (const word of say) ALSO.set(fold(word), print.map((shown) => ({ text: fold(shown), shown })).filter((p) => p.text !== fold(word)));
