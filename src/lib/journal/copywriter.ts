// Workshop copywriter: turns the owner's one-line note into SEO-friendly
// Traditional Chinese copy for /journal and an IG-ready caption.
//
// Rules:
//  * Never invent prices, parts or work that the owner did not mention.
//  * Plate numbers and phone numbers in notes are redacted from public copy.
//  * Gemini is an optional enhancement; any failure falls back to the
//    deterministic writer below so keyless environments and tests always work.

import type { JournalCopy } from "@/lib/journal/types";

type Entry = { label: string; slug: string; pattern: RegExp; hashtag: string };

const latin = (word: string) => new RegExp(`(?<![A-Za-z0-9])${word}(?![A-Za-z])`, "i");

// Longest/most specific first so 六代勁戰 wins over 勁戰.
export const BIKE_MODELS: Entry[] = [
  { label: "六代勁戰", slug: "cygnus-gryphus", pattern: /六代勁戰|勁戰六代|勁6|勁戰6代/, hashtag: "#六代勁戰" },
  { label: "勁戰", slug: "cygnus", pattern: /勁戰/, hashtag: "#勁戰" },
  { label: "全新迪爵", slug: "new-duke", pattern: /全新迪爵/, hashtag: "#全新迪爵" },
  { label: "迪爵", slug: "duke", pattern: /迪爵/, hashtag: "#迪爵" },
  { label: "JET SL", slug: "jet-sl", pattern: /(?<![A-Za-z])JET\s*SL(?![A-Za-z])/i, hashtag: "#JETSL" },
  { label: "DRG", slug: "drg", pattern: latin("DRG"), hashtag: "#DRG" },
  { label: "MMBCU", slug: "mmbcu", pattern: latin("MMBCU"), hashtag: "#MMBCU" },
  { label: "Many", slug: "many", pattern: latin("Many"), hashtag: "#Many" },
  { label: "GP125", slug: "gp125", pattern: /(?<![A-Za-z0-9])GP\s?125(?![0-9])/i, hashtag: "#GP125" },
  { label: "偉士牌", slug: "vespa", pattern: /偉士牌|(?<![A-Za-z])Vespa(?![A-Za-z])/i, hashtag: "#偉士牌" },
  { label: "SUI", slug: "sui", pattern: latin("SUI"), hashtag: "#SUI" },
  { label: "Saluto", slug: "saluto", pattern: latin("Saluto"), hashtag: "#Saluto" },
  { label: "VJR", slug: "vjr", pattern: latin("VJR"), hashtag: "#VJR" },
  { label: "雷霆", slug: "racing", pattern: /雷霆/, hashtag: "#雷霆" },
  { label: "活力", slug: "vivo", pattern: /活力/, hashtag: "#活力" },
  { label: "JOG", slug: "jog", pattern: latin("JOG"), hashtag: "#JOG" },
];

export const SERVICE_TAGS: Entry[] = [
  { label: "大保養", slug: "major-service", pattern: /大保養/, hashtag: "#大保養" },
  { label: "換機油", slug: "oil-change", pattern: /換機油|換.{0,3}機油|機油(更換|保養|濾)/, hashtag: "#換機油" },
  { label: "傳動清潔", slug: "cvt-cleaning", pattern: /傳動/, hashtag: "#傳動清潔" },
  { label: "皮帶", slug: "belt", pattern: /皮帶/, hashtag: "#皮帶更換" },
  { label: "火星塞", slug: "spark-plug", pattern: /火星塞/, hashtag: "#火星塞" },
  { label: "煞車", slug: "brake", pattern: /煞車|剎車|刹車/, hashtag: "#煞車保養" },
  { label: "來令片", slug: "brake-pads", pattern: /來令/, hashtag: "#來令片" },
  { label: "化油器", slug: "carburetor", pattern: /化油器/, hashtag: "#化油器" },
  { label: "輪胎", slug: "tire", pattern: /輪胎|換胎/, hashtag: "#換輪胎" },
  { label: "電瓶", slug: "battery", pattern: /電瓶/, hashtag: "#電瓶" },
  { label: "汽門", slug: "valve", pattern: /汽門|氣門/, hashtag: "#汽門" },
];

const BASE_HASHTAGS = ["#天母機車行", "#士林機車行", "#好發達車業", "#台北機車保養", "#機車保養"];

const PRICE_PATTERN = /NT\s?\$|\$\s?\d|\d[\d,]*\s*(元|塊)|價格|售價|費用/;

export type CopyInput = {
  rawNotes: string;
  photoCount: number;
  batchDate: string;
  bikeModel?: string;
  variant?: number;
};

export function detectBikeModel(text: string): string {
  return BIKE_MODELS.find((m) => m.pattern.test(text))?.label ?? "";
}

export function detectServiceTags(text: string): string[] {
  return SERVICE_TAGS.filter((t) => t.pattern.test(text)).map((t) => t.label);
}

/** Remove plate numbers and phone numbers before anything goes public. */
export function redactSensitive(text: string): string {
  return text
    .replace(/(?<![A-Za-z0-9])[A-Za-z]{2,3}-\d{3,4}(?![0-9])/g, "［車牌已隱藏］")
    .replace(/(?<![0-9])\d{3,4}-[A-Za-z]{2,3}(?![A-Za-z])/g, "［車牌已隱藏］")
    .replace(/(?<!\d)09\d{2}[-\s]?\d{3}[-\s]?\d{3}(?!\d)/g, "［電話已隱藏］")
    .replace(/(?<!\d)\(?0\d{1,2}\)?[-\s]?\d{3,4}-\d{4}(?!\d)/g, "［電話已隱藏］");
}

function cleanNotes(raw: string): string[] {
  return redactSensitive(raw)
    .split(/\r?\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function slugFor(batchDate: string, model: string, tags: string[]): string {
  const parts = [batchDate];
  const m = BIKE_MODELS.find((x) => x.label === model);
  if (m) parts.push(m.slug);
  for (const t of tags.slice(0, 3)) {
    const e = SERVICE_TAGS.find((x) => x.label === t);
    if (e) parts.push(e.slug);
  }
  if (parts.length === 1) parts.push("workshop-log");
  return parts.join("-").toLowerCase();
}

function formatDate(batchDate: string): string {
  const [y, m, d] = batchDate.split("-").map(Number);
  return `${y} 年 ${m} 月 ${d} 日`;
}

// ---------------------------------------------------------------------------
// Google Business Profile + Threads
//
// Both are pure functions of fields every draft already has, so old posts get
// them too and no database column is needed. They stay rule-based even when
// Gemini is configured: a rewrite could not be stored and would change on
// every view.
// ---------------------------------------------------------------------------

export const GBP_MAX = 220;
export const THREADS_MAX = 480;

export type SocialSource = Pick<JournalCopy, "bikeModel" | "serviceTags"> & { rawNotes: string };

const THREADS_TIPS: Record<string, string> = {
  大保養: "大保養不是全部換新，拆開看過、量過，還能用的就留著。",
  換機油: "機油別只看里程，常跑短程、走走停停的車，時間到了也該檢查。",
  傳動清潔: "起步會抖不一定要換零件，先開傳動蓋清粉塵、看磨耗再說。",
  皮帶: "皮帶要看裂痕和寬度，也要對手冊的里程，不要等斷在路上。",
  火星塞: "火星塞拆下來看顏色，就能看出不少燃燒狀況。",
  煞車: "煞車手感變軟或有異音，就先檢查，不要等。",
  來令片: "來令片磨到見底會傷碟盤，換機油時順便看一下厚度。",
  化油器: "化油車久停之前先處理汽油，之後會好發很多。",
  輪胎: "胎壓不足很傷胎，建議定期量，不要只用腳踢。",
  電瓶: "換電瓶之前，記得連充電系統一起檢查。",
  汽門: "引擎聲音變大或變得沒力，早點檢查會比拖著好。",
};

/** Redacted note without any clause that mentions money. */
function socialNote(rawNotes: string, max: number): string {
  const text = cleanNotes(rawNotes)
    .map((line) => (/[。！？!?]$/.test(line) ? line : `${line}。`))
    .join("")
    .split(/(?<=[。！？；，、!?;]|,(?!\d))/)
    .filter((clause) => !PRICE_PATTERN.test(clause))
    .join("")
    .replace(/[，、；,;]+$/, "。");
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
}

const socialModel = (bikeModel: string) => redactSensitive(bikeModel.trim()).slice(0, 30);

/** Google 商家最新動態 (at most GBP_MAX characters, link included). */
export function buildGbpPost(source: SocialSource, options: { bookingUrl?: string } = {}): string {
  const model = socialModel(source.bikeModel);
  const work = source.serviceTags.slice(0, 3).join("、") || "進廠整理";
  const head = `【天母機車行施工紀錄】${model || "機車"}｜${work}`;
  const tail =
    "好發達車業在天母東路，實際狀況依現場檢查說明。" +
    (options.bookingUrl ? `\n預約進廠：${options.bookingUrl}` : "歡迎預約進廠。");
  const note = socialNote(source.rawNotes, GBP_MAX - head.length - tail.length - 2);
  return [head, note, tail].filter(Boolean).join("\n");
}

/** Threads 師傅筆記 (at most THREADS_MAX characters). */
export function buildThreadsPost(source: SocialSource): string {
  const model = socialModel(source.bikeModel);
  const tip = source.serviceTags.map((t) => THREADS_TIPS[t]).find(Boolean) ?? "車子有異狀先拍照、錄音，師傅比較好判斷。";
  const head = `在天母修車的日常筆記。這次進來的是${model ? ` ${model}` : "一台機車"}。`;
  const tail = `我的習慣：${tip}\n\n台北騎士有遇過類似狀況嗎？留言聊聊，我看到會回。`;
  const note = socialNote(source.rawNotes, THREADS_MAX - head.length - tail.length - 4);
  return [head, note, tail].filter(Boolean).join("\n\n");
}

export function buildDeterministicCopy(input: CopyInput): JournalCopy {
  const notes = cleanNotes(input.rawNotes);
  const joined = notes.join(" ");
  const bikeModel = (input.bikeModel?.trim() || detectBikeModel(input.rawNotes)).slice(0, 40);
  const serviceTags = detectServiceTags(input.rawNotes);
  const work = serviceTags.length ? serviceTags.join("＋") : "進廠整理";
  const what = bikeModel ? `${bikeModel} ${work}` : `機車${work}`;
  const titles = [
    `${what}｜天母機車行 好發達車業`,
    `天母好發達車業｜${what}施工紀錄`,
    `士林天母 ${what}：好發達車業維修日誌`,
  ];
  const variant = Math.abs(input.variant ?? 0) % titles.length;
  const title = titles[variant];
  const photoText = input.photoCount > 0 ? `，附 ${input.photoCount} 張施工照片` : "";
  const firstNote = joined ? `${joined.slice(0, 80)}${joined.length > 80 ? "…" : ""}` : "";
  const summary =
    `${formatDate(input.batchDate)}，好發達車業（台北士林・天母）為${bikeModel ? ` ${bikeModel} ` : "車主的機車"}` +
    `進行${serviceTags.length ? serviceTags.join("、") : "進廠整理"}作業${photoText}。` +
    (firstNote ? `師傅筆記：${firstNote}` : "");

  const lines: string[] = [];
  lines.push("## 施工紀錄");
  lines.push("");
  if (notes.length) for (const n of notes) lines.push(n, "");
  else lines.push("本次進廠以照片紀錄施工過程。", "");
  lines.push("## 本次紀錄");
  lines.push("");
  lines.push(`- 日期：${formatDate(input.batchDate)}`);
  if (bikeModel) lines.push(`- 車款：${bikeModel}`);
  if (serviceTags.length) lines.push(`- 項目：${serviceTags.join("、")}`);
  lines.push(`- 照片：${input.photoCount} 張（已移除 GPS 與拍攝資訊）`);
  lines.push("");
  lines.push("## 在天母、士林找機車行？");
  lines.push("");
  lines.push(
    "好發達車業位於台北市士林區天母東路，是在地的天母機車行。實際狀況與報價依車況現場說明，歡迎先透過官網預約或 LINE 詢問。",
  );
  const bodyMarkdown = lines.join("\n").trim();

  const hashtags = [...BASE_HASHTAGS];
  const modelTag = BIKE_MODELS.find((m) => m.label === bikeModel)?.hashtag;
  if (modelTag) hashtags.push(modelTag);
  for (const t of serviceTags) {
    const tag = SERVICE_TAGS.find((x) => x.label === t)?.hashtag;
    if (tag) hashtags.push(tag);
  }
  const igHashtags = [...new Set(hashtags)].slice(0, 15);
  const igNote = joined ? `${joined.slice(0, 180)}${joined.length > 180 ? "…" : ""}` : "";
  const igCaption = [
    `🔧 ${what}`,
    igNote,
    "📍 好發達車業｜台北士林・天母",
    "預約進廠請加 LINE 或私訊",
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    title,
    slug: slugFor(input.batchDate, bikeModel, serviceTags),
    summary,
    bodyMarkdown,
    bikeModel,
    serviceTags,
    igCaption,
    igHashtags,
    gbpPost: buildGbpPost({ rawNotes: input.rawNotes, bikeModel, serviceTags }),
    threadsPost: buildThreadsPost({ rawNotes: input.rawNotes, bikeModel, serviceTags }),
  };
}

type LlmFields = Pick<JournalCopy, "title" | "summary" | "bodyMarkdown" | "igCaption">;

export type CopyOptions = {
  fetchImpl?: typeof fetch;
  apiKey?: string;
  timeoutMs?: number;
};

async function enhanceWithGemini(
  input: CopyInput,
  base: JournalCopy,
  options: CopyOptions,
): Promise<LlmFields | null> {
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const fetchImpl = options.fetchImpl ?? fetch;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);
  const prompt = [
    "你是台北天母「好發達車業」機車行的文案助理。請用繁體中文（台灣用語）改寫下列維修日誌。",
    "嚴格規則：不可加入價格、金額、未提到的零件或工項、客人姓名、車牌或電話；只能使用師傅筆記中的事實。",
    "自然帶入「天母機車行」「士林」「好發達車業」。bodyMarkdown 僅使用 ## 標題、段落與 - 清單。",
    '只回傳 JSON：{"title":string(<=40字),"summary":string(<=120字),"bodyMarkdown":string,"igCaption":string(<=400字，不含 hashtag)}',
    `車款：${base.bikeModel || "未提供"}；工項：${base.serviceTags.join("、") || "未提供"}；日期：${input.batchDate}；照片數：${input.photoCount}`,
    `師傅筆記：${redactSensitive(input.rawNotes).slice(0, 1500)}`,
  ].join("\n");
  try {
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
        }),
        signal: controller.signal,
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text) as Partial<LlmFields>;
    const fields: (keyof LlmFields)[] = ["title", "summary", "bodyMarkdown", "igCaption"];
    for (const f of fields) if (typeof parsed[f] !== "string" || !parsed[f]!.trim()) return null;
    const out = parsed as LlmFields;
    // Reject hallucinated prices the owner never wrote.
    const notesHavePrice = PRICE_PATTERN.test(input.rawNotes);
    if (!notesHavePrice && fields.some((f) => PRICE_PATTERN.test(out[f]))) return null;
    return {
      title: redactSensitive(out.title).slice(0, 80),
      summary: redactSensitive(out.summary).slice(0, 240),
      bodyMarkdown: redactSensitive(out.bodyMarkdown).slice(0, 6000),
      igCaption: redactSensitive(out.igCaption).slice(0, 1800),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateJournalCopy(
  input: CopyInput,
  options: CopyOptions = {},
): Promise<JournalCopy> {
  const base = buildDeterministicCopy(input);
  const enhanced = await enhanceWithGemini(input, base, options);
  return enhanced ? { ...base, ...enhanced } : base;
}
